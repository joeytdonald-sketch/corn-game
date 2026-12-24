"""Balance, bugs, speed and UI report (24 Dec 2026, morning). Needs reportlab:
    tools/.venv/bin/python tools/balance_report_pdf.py . docs/balance_report_2026-12-24.pdf
Reads docs/balance_sim_v0.186.10.json (the first 120 sim games) and docs/balance_sim_v0.186.13.json (the second
batch), and plays them together: every game the Planner bot (Normal, sim budget 0.25) on both seats, 30-turn cap,
points result for capped games (less damage to your Leader, then a >10% stronger board), draws count half."""
import collections
import json
import math
import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether

REPO = Path(sys.argv[1])
OUT = sys.argv[2]

INK = colors.HexColor("#2b2116")
SOFT = colors.HexColor("#6b5a44")
GOLD = colors.HexColor("#9a6b12")
CARD = colors.HexColor("#f3ead6")
LINE = colors.HexColor("#dccba6")
GOOD = colors.HexColor("#d9ecd0")
BAD = colors.HexColor("#f3d2c8")
PAPER = colors.HexColor("#fbf7ee")

W, H = A4
MARGIN = 16 * mm
h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=19, leading=23, textColor=INK)
h2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=13, leading=16, textColor=GOLD, spaceBefore=8, spaceAfter=3)
h3 = ParagraphStyle("h3", fontName="Helvetica-Bold", fontSize=10.3, leading=13, textColor=INK, spaceBefore=5, spaceAfter=2)
body = ParagraphStyle("body", fontName="Helvetica", fontSize=9.2, leading=12.2, textColor=INK)
bullet = ParagraphStyle("bullet", parent=body, leftIndent=11, bulletIndent=1, spaceAfter=1.5)
small = ParagraphStyle("small", parent=body, fontSize=8, leading=10.2, textColor=SOFT)
cell = ParagraphStyle("cell", parent=body, fontSize=8.5, leading=10.6)


def P(t, st=body):
    return Paragraph(t, st)


def bullets(items):
    return [Paragraph(t, bullet, bulletText="•") for t in items]


def table(rows, widths, head=True, style=()):
    t = Table(rows, colWidths=widths)
    st = [("FONT", (0, 0), (-1, -1), "Helvetica", 8.5), ("TEXTCOLOR", (0, 0), (-1, -1), INK),
          ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
          ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]
    if head:
        st += [("BACKGROUND", (0, 0), (-1, 0), CARD), ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8.3)]
    t.setStyle(TableStyle(st + list(style)))
    return t


# ---- data ----------------------------------------------------------------------------------------
first = json.load(open(REPO / "docs" / "balance_sim_v0.186.10.json"))
second = json.load(open(REPO / "docs" / "balance_sim_v0.186.13.json"))
F = ["Humanum", "Elphin", "Daemons", "Sylphs", "Duneborn", "Nereids"]
LN = {"humanum_darius": "Emperor Darius", "humanum_seraphine": "Seraphine", "elphin_nyxa": "Nyxa",
      "elphin_oakheart": "Oakheart", "daemon_malgrith": "Malgrith", "daemon_karzul": "Karzul",
      "sylph_zephyra": "Zephyra", "sylph_voltaris": "Voltaris", "dune_sehkara": "Sehkara", "dune_yusef": "Yusef",
      "nereid_leader": "Thalassa", "nereid_ondine": "Ondine"}


def tally(games):
    t = {"fac": collections.defaultdict(lambda: [0.0, 0]), "lead": collections.defaultdict(lambda: [0.0, 0]),
         "mu": collections.defaultdict(lambda: [0.0, 0]), "pre": collections.defaultdict(lambda: [0.0, 0]),
         "seat": [0.0, 0], "kills": collections.Counter(), "deaths": collections.Counter(), "capped": 0,
         "turns": [], "errors": 0, "stalled": 0}
    for x in games:
        w = x["winner"] or x["pw"]
        if x["winner"]:
            t["kills"][x["p1"] if x["winner"] == "P1" else x["p2"]] += 1
            t["deaths"][x["p2"] if x["winner"] == "P1" else x["p1"]] += 1
        else:
            t["capped"] += 1
        t["turns"].append(x["turns"])
        t["errors"] += x.get("errors") or 0
        t["stalled"] += 1 if x.get("ending") == "stalled" else 0
        for s, f, o in (("P1", x["p1"], x["p2"]), ("P2", x["p2"], x["p1"])):
            sc = 0.5 if not w else (1.0 if w == s else 0.0)
            t["fac"][f][0] += sc; t["fac"][f][1] += 1
            t["lead"][x["leaders"][s]][0] += sc; t["lead"][x["leaders"][s]][1] += 1
            t["mu"][(f, o)][0] += sc; t["mu"][(f, o)][1] += 1
        p1 = 0.5 if not w else (1.0 if w == "P1" else 0.0)
        t["seat"][0] += p1; t["seat"][1] += 1
        t["pre"][x["preset"]][0] += p1; t["pre"][x["preset"]][1] += 1
    return t


A, B, ALL = tally(first), tally(second), tally(first + second)
N1, N2, N = len(first), len(second), len(first) + len(second)
pct = lambda a, b: 100 * a / b if b else 0
ci = lambda a, b: 196 * math.sqrt(max(a / b * (1 - a / b), 0.0625) / b) if b else 0  # +-, floor at p(1-p)=.0625
fr = lambda t, f: pct(*t["fac"][f])


order = sorted(F, key=lambda f: -fr(ALL, f))


def destroyed(games):
    return sum(x["destroyed"]["P1"] + x["destroyed"]["P2"] for x in games) / len(games)


KILL1, KILL2 = N1 - A["capped"], N2 - B["capped"]
SUMMARY_LINE = (f"Humanum come out on top in both batches ({fr(A, 'Humanum'):.0f}% and {fr(B, 'Humanum'):.0f}%); Nereids and "
                f"Duneborn are below 45% in both. Elphin and Sylphs swap places between the batches, because the second "
                f"batch's bots were weaker (see below), so treat those two as unsettled.")
CHANGED = [
    f"<b>The second batch's bots played weaker.</b> The Planner thinks for a fixed time per move, and these games ran "
    f"five at once on one browser process, so each bot got about a quarter of the computer. They fought far less: "
    f"{destroyed(second):.0f} Units destroyed per game against {destroyed(first):.0f}, and {KILL2} Leader kills in {N2} games "
    f"against {KILL1} in {N1}. Most results were settled by the points rule (less Leader damage, then a stronger board).",
    f"<b>What holds in both batches</b>: Humanum on top; Nereids ({fr(A, 'Nereids'):.0f}% then {fr(B, 'Nereids'):.0f}%) and "
    f"Duneborn ({fr(A, 'Duneborn'):.0f}%, {fr(B, 'Duneborn'):.0f}%) low; Daemons near even. Humanum against Nereids is "
    f"{pct(*ALL['mu'][('Humanum', 'Nereids')]):.0f}% over both batches, and Duneborn and Elphin each score about "
    f"{pct(*ALL['mu'][('Duneborn', 'Humanum')]):.0f}% against Humanum.",
    f"<b>What depends on the bots</b>: Elphin fell from {fr(A, 'Elphin'):.0f}% to {fr(B, 'Elphin'):.0f}% and Sylphs rose from "
    f"{fr(A, 'Sylphs'):.0f}% to {fr(B, 'Sylphs'):.0f}%. Elphin make the most Leader kills ({ALL['kills']['Elphin']} of "
    f"{N - ALL['capped']}): they win by attacking, which a shallow bot does badly, and lose on points when it does not.",
    f"<b>Seat</b>: the first player scored {pct(*A['seat']):.0f}% in the first batch and {pct(*B['seat']):.0f}% in the second, "
    f"{pct(*ALL['seat']):.0f}% overall: close to even. The watery map still leans to the second player "
    f"({pct(*ALL['pre']['watery']):.0f}% for the first player).",
    "<b>For the next sim run</b>: give the bot a fixed amount of search instead of a fixed time, so a busy computer cannot change "
    "how well it plays and two runs can be compared. A small change to the sim settings only; real games keep the time limit.",
]
POINTS = [
    "<b>Humanum's lead may be partly the points rule.</b> An unfinished game goes to the side whose Leader took less damage, "
    "then to the stronger board, and Shield and a steady line are built for exactly that. Worth checking how capped games "
    "are scored, or trying a longer cap in the sim, before touching any Humanum card.",
    "<b>Nereids are low in every set of games so far</b> (both batches, all four maps, both Leaders; Ondine lowest of all 12). "
    "That is the most consistent result and the best candidate for a closer look.",
    "<b>Duneborn against Humanum</b> (about 16%) is the harshest matchup, in both batches.",
    "<b>No changes were made to any card.</b> These are flags from bot games, for you to judge.",
]
COMPARE_FACTIONS = (f"{order[0]} {fr(ALL, order[0]):.0f}% to {order[-1]} {fr(ALL, order[-1]):.0f}% over all {N} games. "
                    f"Only {sum(1 for f in F if 45 <= fr(ALL, f) <= 55)} of 6 factions sits inside 45–55% (Daemons); in 40k most "
                    "armies do. The spread is about twice what Games Workshop would leave alone.")
COMPARE_SEAT = (f"The first player scores {pct(*ALL['seat']):.0f}%: as even as Magic and Hearthstone, or more so, with no Coin "
                "needed. The first batch's 44% did not repeat, so there is no first-player problem to fix.")
worst = sorted(((pct(*ALL['mu'][(f, o)]), f, o) for f in F for o in F if f != o))[:3]
COMPARE_MATCHUPS = ("Three matchups are worse than 30/70: " + "; ".join(f"{f} against {o} {v:.0f}%" for v, f, o in worst) +
                    ". In a card game these would be called hard counters.")
COMPARE_ENDINGS = (f"{ALL['capped']} of {N} sim games reached the 30-turn cap. The bots do not close games out, so the "
                   "numbers lean on the points rule more than real games would.")

# ---- story ---------------------------------------------------------------------------------------
story = [P("The Corn Game: balance, bugs, speed and UI", h1),
         P(f"24 December 2026 · v0.186.13 (pushed, not deployed) · {N} sim games in all", small), Spacer(1, 6)]

story += [Paragraph("At a glance", h2)]
glance = [
    f"<b>{N2} more sim games</b> ({N} in all with the first {N1}). {SUMMARY_LINE}",
    "<b>Bugs fixed (v0.186.13)</b>: an ability's targeting banner that never went away once shown (live today), the Teams "
    "choice showing in 2-player setup, Harvest Run damage stats counting damage asked for instead of Health lost, the "
    "Harvest Mother's turn able to wait forever on its announcement, and the camp's Rest text at full Health.",
    "<b>Faster redraws</b>: about 1,100 fewer elements rebuilt per redraw (the stone tablet, its sunken edge and the "
    "Action Feed are kept; hidden layers are not built). Layout per redraw went from 12.3 ms to 7.5 ms in a test match.",
    "<b>Compared with other games</b>: the faction spread is about twice what tabletop wargames accept; going first "
    "is as even as in Magic or Hearthstone (page 2).",
    "<b>UI</b>: phone fixes done; four larger suggestions need your call (page 3).",
]
story += bullets(glance)

# ---- balance ------------------------------------------------------------------------------------
story += [Paragraph(f"Balance: {N} sim games", h2)]
story += [P(f"Same set-up as the first {N1}: the Planner bot (Normal) on both seats, every faction against every other faction "
            "from both seats, all 12 Leaders, the four maps, a 30-turn cap, and a points result for capped games. "
            f"The second batch used new seeds (and weaker bots, below). <b>{ALL['capped']} of {N} games</b> hit the cap; "
            f"{N - ALL['capped']} ended in a Leader kill. Errors in play: {ALL['errors']}. Stalled games: {ALL['stalled']}.")]
rows = [["Faction", f"First {N1}", f"New {N2}", f"All {N}", "± (95%)", "Leader kills", "Own Leader lost"]]
sty = []
for i, f in enumerate(order, 1):
    a, b, c = fr(A, f), fr(B, f), fr(ALL, f)
    rows.append([f, f"{a:.0f}%", f"{b:.0f}%", f"{c:.0f}%", f"{ci(*ALL['fac'][f]):.0f}", str(ALL["kills"][f]), str(ALL["deaths"][f])])
    if c >= 55: sty.append(("BACKGROUND", (3, i), (3, i), GOOD))
    if c <= 45: sty.append(("BACKGROUND", (3, i), (3, i), BAD))
story += [table(rows, [28 * mm, 22 * mm, 22 * mm, 22 * mm, 18 * mm, 24 * mm, 30 * mm], style=sty), Spacer(1, 3)]
story += [P(f"Green: 55% or more; red: 45% or less (the band tabletop wargames aim for, page 2). "
            "The ± column is the 95% margin for the combined number.", small)]

lrows = [["Leader", "Faction", "Games", "Win rate", "First batch", "New batch"]]
lsty = []
lead_order = sorted(ALL["lead"], key=lambda k: -pct(*ALL["lead"][k]))
fac_of = {}
for x in first + second:
    fac_of[x["leaders"]["P1"]] = x["p1"]; fac_of[x["leaders"]["P2"]] = x["p2"]
for i, k in enumerate(lead_order, 1):
    c = pct(*ALL["lead"][k])
    lrows.append([LN.get(k, k), fac_of.get(k, ""), str(ALL["lead"][k][1]), f"{c:.0f}%", f"{pct(*A['lead'][k]):.0f}%", f"{pct(*B['lead'][k]):.0f}%"])
    if c >= 58: lsty.append(("BACKGROUND", (3, i), (3, i), GOOD))
    if c <= 42: lsty.append(("BACKGROUND", (3, i), (3, i), BAD))
grid = [[""] + [f[:4] for f in order]]
gsty = []
for i, f in enumerate(order, 1):
    row = [f]
    for j, o in enumerate(order, 1):
        if f == o:
            row.append("–"); continue
        s, n = ALL["mu"][(f, o)]
        v = pct(s, n)
        row.append(f"{v:.0f}")
        if v >= 70: gsty.append(("BACKGROUND", (j, i), (j, i), GOOD))
        if v <= 30: gsty.append(("BACKGROUND", (j, i), (j, i), BAD))
    grid.append(row)
story += [Spacer(1, 4), Table([[table(lrows, [27 * mm, 20 * mm, 13 * mm, 15 * mm, 17 * mm, 16 * mm], style=lsty),
                               table(grid, [18 * mm] + [11 * mm] * 6, style=gsty)]],
                             colWidths=[110 * mm, 76 * mm], style=[("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)])]
mu_n = ALL["mu"][(order[0], order[1])][1]
story += [P(f"Right: matchups, the row's score against the column (about {mu_n} games each, so ± about {ci(mu_n / 2, mu_n):.0f} points). "
            f"Seat: the first player scored <b>{pct(*ALL['seat']):.0f}%</b> "
            f"({', '.join(f'{k} {pct(*v):.0f}%' for k, v in sorted(ALL['pre'].items()))}). "
            f"Average game: {sum(ALL['turns']) / N:.0f} turns.", small)]
story += [Paragraph("What changed with more games", h3)]
story += bullets(CHANGED)
story += [Paragraph("Points worth a look (not changes)", h3)]
story += bullets(POINTS)

# ---- comparison ----------------------------------------------------------------------------------
story += [Paragraph("Compared with other games", h2)]
story += [P("How other faction and card games judge balance, and where the Corn Game's sim numbers sit. Their figures come "
            "from human tournament or ladder games, ours from bots, so this is a yardstick, not a verdict.")]
crow = [["Measure", "Other games", "The Corn Game (bots)"],
        [P("Faction win rates", cell), P("Warhammer 40,000: Games Workshop balances its armies on tournament win rates and treats about "
                                       "45–55% as healthy; armies outside it get points or rules changes in the next balance update.", cell),
         P(COMPARE_FACTIONS, cell)],
        [P("Going first", cell), P("Magic: about 51% on the play against 49% on the draw (58,000 draft games). Hearthstone: about "
                                 "52% against 48% in ranked play (200,000 games) and about 54% against 46% in Arena; "
                                 "the second player gets the Coin to even it out.", cell),
         P(COMPARE_SEAT, cell)],
        [P("Worst matchups", cell), P("In card games with fixed classes, a 70/30 matchup is already called a hard counter. "
                                    "Designers accept some, but a faction that is a coin flip at best against most others "
                                    "drops out of play.", cell),
         P(COMPARE_MATCHUPS, cell)],
        [P("How games end", cell), P("Most card and tactics games end by a decisive win well before any limit; turn or round "
                                   "limits are a backstop.", cell),
         P(COMPARE_ENDINGS, cell)],
        [P("How much data", cell), P("40k win rates come from thousands of tournament games a quarter; ladders such as "
                                   "Hearthstone's from hundreds of thousands.", cell),
         P(f"{N} games, about {ALL['fac'][order[0]][1]} per faction: enough to spot a faction 10 or more points out "
           "of line, not to judge single cards.", cell)]]
story += [table(crow, [27 * mm, 82 * mm, 73 * mm])]
story += [P("Sources: Warhammer Community Metawatch articles and Goonhammer's dataslate analyses (the 45–55% band); "
            "MTGGoldfish, Magic Origins draft analysis (play/draw); Vicious Syndicate and Kripparrian's Arena data via mein-mmo.de "
            "(Hearthstone first player).", small)]

# ---- bugs, speed, UI ------------------------------------------------------------------------------
story += [Paragraph("Bugs found and fixed (v0.186.13)", h2)]
story += bullets([
    "<b>Ability banner that never went away</b> (in the live game): once Call Tide, Stoke, Absorb or an Expend was aimed, "
    "by you or by the bot, its banner stayed over the top of the board for the rest of the match with stale text "
    "(\"No legal target. Cancel to go back.\"). Its style overrode the hidden attribute.",
    "<b>\"Teams\" in 2-player setup</b>: the 2 v 2 choice showed outside 4-player games, for the same reason. "
    "I checked the screens I walked through (menus, setup, a match, a whole Harvest Run and its end screen) for others: none left.",
    "<b>Harvest Run end-screen numbers</b>: Damage dealt, Biggest hit, Damage taken and the Heavy Hitter achievement used the "
    "damage asked for, so a fully Shielded hit could be the Biggest hit. They now count Health actually lost.",
    "<b>The Harvest Mother's turn could wait forever</b> if her Mask announcement never finished (a stuck close-up, or a "
    "page whose animation is paused). It now waits 12 seconds at most.",
    "<b>Camp Rest at full Health</b> said \"Heal 31 (to 102/102)\"; now \"Already at full Health\" (and the real amount otherwise).",
    f"<b>Sims</b>: {ALL['errors']} errors in {N} games. Rules tests 124/124 after the fixes.",
])
story += [Paragraph("Speed", h2)]
story += [P("A redraw throws away the board and builds it again (about 1,450 elements each time in a mid-game match), and "
            "the browser then restyles and lays all of it out. Three parts were rebuilt for nothing:")]
story += bullets([
    "<b>The stone tablet and its sunken edge</b> (about 735 elements) were built once but taken off and put back on every "
    "redraw: v0.178 keeps the painted ground in place, and the tablet (added in v0.181) was never put on that list.",
    "<b>The Action Feed</b> was written twice per redraw (old and new feed code), and the new one then measured it, forcing a "
    "full page layout in the middle of every redraw. Now one writer, and only when a line changes.",
    "<b>Hidden layers</b>: tile bevels and rims (hidden by the tile layer), terrain symbols and coordinates (hidden unless "
    "switched on) were built on every hex every time: about 400 elements.",
])
story += [P("Result in the same test match: layout per redraw 12.3 ms to 7.5 ms, a whole redraw about 39 ms to 31.5 ms, board elements "
            "5,817 to 5,405 (measured with the sims running, so the times are rough; the element counts are exact).", small)]
story += [P("<b>Next step, if you want it</b>: draw the hexes once and only update what changes (classes, units), instead of "
            "rebuilding the board. That is where the rest of the time goes; it is a bigger change across about 15 files that "
            "add to the board, so it needs its own careful pass and testing.")]

story += [Paragraph("UI: fixed, and suggestions", h2)]
story += [P("Fixed: on phones the Mana line ran off the screen (\"5 wasted\" was cut off) and a greyed-out Card Ability "
            "button squeezed in as \"CARD AB...\"; long names in the Leader banners (\"The Harvest Mother\", \"The Scarecrow "
            "King\") were cut off.")]
story += [P("Suggestions, for you to decide:", h3)]
story += bullets([
    "<b>Show the hand on a laptop screen.</b> At 1280x800 the hand sits completely below the screen; you see only the "
    "\"Keep hand up\" bar until you hover. Card games usually keep the top of each card in view so you can plan while "
    "looking at the board. Suggest: show the top third of the cards, and raise them on hover.",
    "<b>Hide \"3D board (test)\"</b> from players, or rename it \"3D view (beta)\". It is the only test label on the play screen.",
    "<b>Bigger tap targets.</b> The overlay buttons (Auto, Danger, Unit, Both, Off, Layers) are 17 px tall, the tile panel's "
    "close button 17x15 px, full screen 22x20 px; 24 px is the usual minimum, 44 px on phones.",
    "<b>Plainer overlay controls.</b> \"Overlay Auto Danger Unit Both Off Layers\" is hard to read at a glance. One button "
    "\"Show ranges\" with a small menu would say the same in fewer words.",
])
story += [P("The menus, match setup, a match, and every Harvest Run screen (fights, rewards, events, camp, shop, Oaths, "
            "the Harvest Mother and the won screen) had no other cut-off text.", small)]


def on_page(c, d):
    c.saveState()
    c.setFillColor(PAPER); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFont("Helvetica", 7.5); c.setFillColor(SOFT)
    c.drawString(MARGIN, 9 * mm, "v0.186.13 pushed to art/leader-portraits and codex/multiplayer-mvp · live site still v0.186.4")
    c.drawRightString(W - MARGIN, 9 * mm, str(d.page))
    c.restoreState()


SimpleDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=15 * mm, bottomMargin=15 * mm,
                  title="The Corn Game: balance, bugs, speed and UI", author="The Corn Game").build(story, onFirstPage=on_page, onLaterPages=on_page)
print("wrote", OUT)
