"""Overnight report PDF (24 Dec 2026): what was built, the balance sim, the Harvest Run soak, speed, and the
decisions waiting. Needs reportlab and Pillow:
    tools/.venv/bin/python tools/overnight_report_pdf.py . docs/overnight_report_2026-12-24.pdf
Reads docs/balance_sim_v0.186.10.json (the 120 sim games) and docs/harvest_soak_v0.186.12.json."""
import collections
import io
import json
import math
import sys
from pathlib import Path

from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (BaseDocTemplate, Frame, Image as RLImage, KeepTogether, PageTemplate,
                                Paragraph, Spacer, Table, TableStyle, PageBreak)

REPO = Path(sys.argv[1])
OUT = sys.argv[2]
ART = REPO / "assets" / "art"

INK = colors.HexColor("#2b2116")
SOFT = colors.HexColor("#6b5a44")
GOLD = colors.HexColor("#9a6b12")
GOLD_LIGHT = colors.HexColor("#f2c14e")
NIGHT = colors.HexColor("#14100a")
PAPER = colors.HexColor("#fbf7ee")
CARD = colors.HexColor("#f3ead6")
LINE = colors.HexColor("#dccba6")
GOOD = colors.HexColor("#d9ecd0")
BAD = colors.HexColor("#f3d2c8")

W, H = A4
MARGIN = 16 * mm
BAND = 70 * mm

h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=22, leading=26, textColor=colors.white)
sub = ParagraphStyle("sub", fontName="Helvetica", fontSize=10.5, leading=14, textColor=colors.HexColor("#f3e7c9"))
h2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=13.5, leading=16, textColor=GOLD, spaceBefore=8, spaceAfter=3)
h3 = ParagraphStyle("h3", fontName="Helvetica-Bold", fontSize=10.5, leading=13, textColor=INK, spaceBefore=4, spaceAfter=2)
body = ParagraphStyle("body", fontName="Helvetica", fontSize=9.3, leading=12.4, textColor=INK)
bullet = ParagraphStyle("bullet", parent=body, leftIndent=11, bulletIndent=1, spaceAfter=1.6)
small = ParagraphStyle("small", parent=body, fontSize=8.2, leading=10.4, textColor=SOFT)
cell = ParagraphStyle("cell", parent=body, fontSize=8.6, leading=10.8)
cell_b = ParagraphStyle("cellb", parent=cell, fontName="Helvetica-Bold")
cap = ParagraphStyle("cap", parent=body, fontSize=7.4, leading=8.8, alignment=1, textColor=SOFT)


def P(t, st=body):
    return Paragraph(t, st)


def bullets(items):
    return [Paragraph(t, bullet, bulletText="•") for t in items]


def jpeg(im, q=82):
    buf = io.BytesIO()
    im.convert("RGB").save(buf, "JPEG", quality=q, optimize=True)
    buf.seek(0)
    return buf


def crop_to(im, w_px, h_px, y_bias=0.35):
    target = w_px / h_px
    sw, sh = im.size
    if sw / sh > target:
        nw = int(sh * target)
        x = (sw - nw) // 2
        im = im.crop((x, 0, x + nw, sh))
    else:
        nh = int(sw / target)
        y = int((sh - nh) * y_bias)
        im = im.crop((0, y, sw, y + nh))
    return im.resize((w_px, h_px), Image.LANCZOS)


def table(rows, widths, head=True, style=()):
    t = Table(rows, colWidths=widths)
    st = [("FONT", (0, 0), (-1, -1), "Helvetica", 8.6), ("TEXTCOLOR", (0, 0), (-1, -1), INK),
          ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
          ("TOPPADDING", (0, 0), (-1, -1), 2.2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2)]
    if head:
        st += [("BACKGROUND", (0, 0), (-1, 0), CARD), ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8.4)]
    t.setStyle(TableStyle(st + list(style)))
    return t


# ---- data ----------------------------------------------------------------------------------------
games = json.load(open(REPO / "docs" / "balance_sim_v0.186.10.json"))
soak = json.load(open(REPO / "docs" / "harvest_soak_v0.186.12.json"))
F = ["Humanum", "Elphin", "Daemons", "Sylphs", "Duneborn", "Nereids"]
LEADER_NAMES = {"humanum_darius": "Emperor Darius", "humanum_seraphine": "Seraphine", "elphin_nyxa": "Nyxa",
                "elphin_oakheart": "Oakheart", "daemon_malgrith": "Malgrith", "daemon_karzul": "Karzul",
                "sylph_zephyra": "Zephyra", "sylph_voltaris": "Voltaris", "dune_sehkara": "Sehkara", "dune_yusef": "Yusef",
                "nereid_leader": "Nereid Queen", "nereid_ondine": "Ondine"}
fac = collections.defaultdict(lambda: [0.0, 0]); lead = collections.defaultdict(lambda: [0.0, 0])
mu = collections.defaultdict(lambda: [0.0, 0]); pre = collections.defaultdict(lambda: [0.0, 0])
seat = [0.0, 0]; kills_by = collections.Counter(); deaths = collections.Counter(); capped = 0
for x in games:
    w = x["winner"] or x["pw"]
    if x["winner"]:
        kills_by[x["p1"] if x["winner"] == "P1" else x["p2"]] += 1
        deaths[x["p2"] if x["winner"] == "P1" else x["p1"]] += 1
    else:
        capped += 1
    for s, f, o in (("P1", x["p1"], x["p2"]), ("P2", x["p2"], x["p1"])):
        sc = 0.5 if not w else (1.0 if w == s else 0.0)
        fac[f][0] += sc; fac[f][1] += 1
        lead[x["leaders"][s]][0] += sc; lead[x["leaders"][s]][1] += 1
        mu[(f, o)][0] += sc; mu[(f, o)][1] += 1
    p1 = 0.5 if not w else (1.0 if w == "P1" else 0.0)
    seat[0] += p1; seat[1] += 1
    pre[x["preset"]][0] += p1; pre[x["preset"]][1] += 1
N = len(games)
pct = lambda a, b: 100 * a / b if b else 0
ci = lambda a, b: 196 * math.sqrt((a / b) * (1 - a / b) / b) if b else 0

# ---- story ---------------------------------------------------------------------------------------
story = []
story += [Spacer(1, BAND - 8 * mm)]

story += [P("Good morning. Everything on the night's list is done and pushed to both branches (up to v0.186.12). "
            "<b>Nothing was deployed</b>: corngame.dev is still on v0.186.4. The rest of this report is what changed, "
            "what the sims found, and the calls that are yours to make.")]
story += [Paragraph("At a glance", h2)]
story += bullets([
    "<b>Harvest Mother's defeat is a Midjourney video now</b> (crack, light, the shard bursts away); the two paintings stay as a fallback. Compare A/B on <i>tests/defeat.html</i> (how to open the test pages: page 4).",
    "<b>Big spells have board effects</b>: Conflagration, Wrath of the Wildwood, Judgement of Dawn, Great Sandstorm and Storm Front. One click each on <i>tests/spells.html</i>.",
    "<b>Animated rare cards, row D</b>: three Legendary cards whose paintings really move (one low-motion looping video each). See <i>tests/rare-cards.html</i>.",
    "<b>Speed</b>: a Harvest Run board redraw is about 44% faster (25.7 ms to 14.5 ms with a busy board). The main cause was the Run's own info box forcing a full page layout on every redraw.",
    "<b>Balance sim</b>: 120 bot games, all 15 faction pairings, all 12 Leaders, 4 maps. Nereids (26%) and Duneborn (39%) come out weakest. Details and caveats on page 2.",
    "<b>Harvest Run soak</b>: 18 runs over all 12 Leaders, no errors and no stuck screens. Bots can't play objectives, so I added a flow mode that lets a run reach the boss and the ending.",
    "<b>Darius losing his animations</b>: not reproduced. His strike close-up played with every Humanum Artifact, including an enchanted one. I need a little more detail from you (page 3).",
    "<b>Patch notes</b> (v0.158.7 to v0.186.9) are in <i>docs/patch_notes_v0.186.9.pdf</i>.",
])

# images row: defeat video still + three rare cards
row_imgs = []
crack = Image.open(ART / "harvest/crack_video/f30.webp")
row_imgs.append(RLImage(jpeg(crop_to(crack, 832, 464)), width=60 * mm, height=60 * mm * 464 / 832))
for name in ["sylph_thunderbird_matriarch", "daemon_elder_of_the_pyre", "nereid_ancient_kraken"]:
    sheet = Image.open(ART / f"cards_anim/{name}.webp")
    fr = sheet.crop((210 * 2, 315 * 2, 210 * 3, 315 * 3))  # still 12 of 25
    row_imgs.append(RLImage(jpeg(fr), width=22.5 * mm, height=22.5 * mm * 315 / 210))
caps = [P("Defeat video, mid-burst", cap), P("Thunderbird Matriarch", cap), P("Elder of the Pyre", cap), P("Ancient Kraken", cap)]
it = Table([row_imgs, caps], colWidths=[64 * mm, 26 * mm, 26 * mm, 26 * mm])
it.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "BOTTOM")]))
story += [Spacer(1, 3), it]

story += [Paragraph("Decisions for you", h2)]
story += bullets([
    "<b>Deploy?</b> v0.186.5 to v0.186.12 are pushed but not live (list on page 4). Say the word and I'll deploy.",
    "<b>Defeat: video or paintings?</b> The video is the default now (about 1.7 MB, loaded only when the boss fight starts).",
    "<b>Rare cards: is row D worth it?</b> Each card costs one Midjourney video and about 210 KB. It would suit Legendary cards only, with A, B or C for the rest.",
    "<b>Balance</b> (page 2): the sim points at Nereids, Duneborn and the Sylphs v Humanum matchup. Bot results, so worth a look rather than a change.",
    "<b>Harvest Run</b> (page 3): Heartland can be lost on turn 4, and Rout fights can drag on against a last runner. Design calls, not bugs.",
])

story += [PageBreak()]

# ---- balance -------------------------------------------------------------------------------------
story += [Paragraph("Balance report: 120 sim games", h2)]
story += [P(f"Both seats played by the Planner bot (Normal), every faction against every other faction 8 times (both seats, "
            f"4 maps: balanced, watery, forested, rugged), Leaders rotated so all 12 play 20 games each, 30-turn cap. "
            f"<b>{N - capped} of {N} games ended in a Leader kill</b>; the other {capped} hit the cap and were scored on points "
            f"(least damage to your Leader, then the stronger board). A draw counts as half a win.")]
story += [Spacer(1, 3), P("<b>Read with care.</b> Bots play worse than people and rarely press a Leader kill, and 8 games per "
            "pairing is a wide margin (plus or minus about 35 points). Treat a number here as a reason to look, not a reason to change "
            "a card. No card was changed.", small)]

frows = [[P("Faction", cell_b), P("Win rate", cell_b), P("± (95%)", cell_b), P("Leader kills made", cell_b), P("Own Leader killed", cell_b)]]
fstyle = []
for i, (f, (a, b)) in enumerate(sorted(fac.items(), key=lambda kv: -kv[1][0] / kv[1][1]), start=1):
    wr = pct(a, b)
    frows.append([P(f"<b>{f}</b>", cell), P(f"{wr:.0f}%", cell), P(f"{ci(a, b):.0f}", cell), P(str(kills_by[f]), cell), P(str(deaths[f]), cell)])
    if wr >= 60: fstyle.append(("BACKGROUND", (1, i), (1, i), GOOD))
    if wr <= 40: fstyle.append(("BACKGROUND", (1, i), (1, i), BAD))
lrows = [[P("Leader", cell_b), P("Win rate", cell_b)]]
lstyle = []
for i, (l, (a, b)) in enumerate(sorted(lead.items(), key=lambda kv: -kv[1][0] / kv[1][1]), start=1):
    wr = pct(a, b)
    lrows.append([P(LEADER_NAMES.get(l, l), cell), P(f"{wr:.0f}%", cell)])
    if wr >= 65: lstyle.append(("BACKGROUND", (1, i), (1, i), GOOD))
    if wr <= 40: lstyle.append(("BACKGROUND", (1, i), (1, i), BAD))
two = Table([[table(frows, [24 * mm, 17 * mm, 15 * mm, 24 * mm, 24 * mm], style=fstyle),
              table(lrows, [32 * mm, 17 * mm], style=lstyle)]], colWidths=[108 * mm, 70 * mm])
two.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
story += [Spacer(1, 4), two]

story += [Paragraph("Matchups (row's win rate against the column, 8 games each)", h3)]
grid = [[P("", cell)] + [P(f"<b>{o[:4]}</b>", cell) for o in F]]
gstyle = []
for r, f in enumerate(F, start=1):
    row = [P(f"<b>{f}</b>", cell)]
    for c, o in enumerate(F, start=1):
        if f == o:
            row.append(P("–", cell)); continue
        a, b = mu[(f, o)]; v = pct(a, b)
        row.append(P(f"{v:.0f}", cell))
        if v >= 80: gstyle.append(("BACKGROUND", (c, r), (c, r), GOOD))
        if v <= 20: gstyle.append(("BACKGROUND", (c, r), (c, r), BAD))
    grid.append(row)
story += [table(grid, [26 * mm] + [17 * mm] * 6, style=gstyle)]
story += [Spacer(1, 3), P(f"Seat: the first player won {pct(*seat):.0f}% (so the second seat did slightly better). "
            + "By map, first-player win rate: " + ", ".join(f"{k} {pct(a, b):.0f}%" for k, (a, b) in pre.items()) + ". "
            f"Average game: {sum(x['turns'] for x in games) / N:.0f} turns.", small)]

story += [Paragraph("Points worth a look (not changes)", h3)]
story += bullets([
    "<b>Nereids are the weakest faction (26%) and Ondine the weakest Leader (13%).</b> Nereids made no Leader kills in 40 games and lost their own Leader 9 times, the most of any faction. They win only 6% against Humanum and against Elphin. Their plan (water, slow tempo) may be hard for the bot, but a gap this size is worth a human test game or two, starting with Ondine.",
    "<b>Duneborn are low too (39%)</b>, with no Leader kills made, and 12% against Humanum. The faction is new (v0.160), so this is the first wide check of it.",
    "<b>Sylphs score 94% against Humanum</b>, while Humanum beats Elphin, Duneborn and Nereids 81 to 94%. That looks like flyers getting past a ground wall, a rock-paper-scissors shape rather than one faction being too strong. Worth checking that Humanum has an answer to Flying (Ranged, Reach or spells).",
    "<b>Malgrith (70%), Seraphine and Nyxa (65%) are the strongest Leaders.</b> Within normal noise for 20 games, so only flagged.",
    f"<b>Most games ({capped} of {N}) hit the 30-turn cap.</b> That is mostly the bot not pressing for the kill (the Planner bot review on 22 Dec said the same), but it is worth watching whether human games also run long.",
    "<b>The second seat won slightly more (56%)</b>, mostly on the watery map (first player 35%). Small samples; no action.",
])

story += [PageBreak()]

# ---- soak -----------------------------------------------------------------------------------------
story += [Paragraph("Harvest Run soak", h2)]
nr = soak["normal"]; fl = soak["flow"]
story += [P(f"<b>{len(nr)} runs played by the bot</b> (all 12 Leaders, one each) and <b>{len(fl)} runs in the new flow mode</b> "
            "(one Leader per faction). The soak checks that a run flows from start to end without errors or stuck screens. "
            "The bots play badly, so its win rates say nothing about balance.")]
story += [Spacer(1, 3)]
rows = [[P("Mode", cell_b), P("Runs", cell_b), P("Fights", cell_b), P("Errors", cell_b), P("Furthest", cell_b), P("Ended", cell_b)]]
for label, rs in (("Bot plays", nr), ("Flow mode", fl)):
    rows.append([P(label, cell), P(str(len(rs)), cell), P(str(sum(len(r["fights"]) for r in rs)), cell),
                 P(str(sum(len(r["errors"]) for r in rs)), cell), P(f"act {max(r['act'] or 0 for r in rs)}", cell),
                 P(", ".join(f"{v} {k}" for k, v in collections.Counter(r["screen"] for r in rs).items()), cell)])
story += [table(rows, [28 * mm, 14 * mm, 16 * mm, 16 * mm, 20 * mm, W - 2 * MARGIN - 94 * mm])]
story += [Spacer(1, 3)]
story += bullets(soak["findings"])

story += [Paragraph("Speed", h2)]
story += [P("You saw lag in a Harvest Run. I profiled a Harvest Run fight with a busy board (27 Units) using the browser's own sampling profiler.")]
story += [Spacer(1, 3), table([
    [P("Change", cell_b), P("Effect", cell_b)],
    [P("The Harvest Run info box (top right) rewrote itself and measured the Leader banner on every redraw, forcing the browser to lay out the whole page each time.", cell),
     P("This was about a third of every redraw. Now it rewrites only when its text changes and measures once per frame.", cell)],
    [P("Board tiles: the art pass re-checked every tile image on every redraw.", cell), P("Tiles already painted are skipped.", cell)],
    [P("Artifact badges: each one searched all cards by name on every redraw.", cell), P("A name table built once.", cell)],
    [P("<b>Result</b>", cell), P("<b>A redraw went from 25.7 ms to 14.5 ms (about 44% faster).</b> Rules tests: 124/124.", cell)],
], [92 * mm, W - 2 * MARGIN - 92 * mm])]
story += [Spacer(1, 3), P("One more lead from the sims: long unattended runs stalled because a page nobody is watching has its timers throttled "
            "to about one a minute. That is a browser rule, not game lag, but the sim and the auto-play now step through a "
            "message channel so they keep running.", small)]

story += [Paragraph("Emperor Darius losing his animations", h2)]
story += [P("Not reproduced. In a Harvest Run fight with close-ups on, Darius attacked with no Artifact, then with Knight's Lance, "
            "Masterwork Blade, Excalibur and Aegis, and with an enchanted Excalibur ✦ played from the hand. Every time his own strike "
            "close-up played (wind-up, strike, his signature move) and the close-up was on screen. To track it down I need a little more:")]
story += bullets([
    "Which Artifact was on him (or was it a Harvest Run Enchant, an Oath or a Blessing)?",
    "Which animation went: the big close-up, his move on the board, or the portrait?",
    "Was the game lagging at the time? With a long queue of close-ups the oldest are dropped (it keeps the last 6), which could look like his being skipped. The speed fixes above should make that rarer.",
])

story += [PageBreak()]

# ---- deploy list ----------------------------------------------------------------------------------
story += [Paragraph("Waiting to deploy: v0.186.5 to v0.186.12", h2)]
story += [table([
    [P("Version", cell_b), P("What", cell_b)],
    [P("v0.186.5", cell), P("The Harvest Mother announces each Mask (banner, the Mask rising, board effects, sounds); Fire Mask burns near a deployed Unit.", cell)],
    [P("v0.186.6", cell), P("Bosses and War Standards in the Card Preview; View deck on the end screen; the info panel fades while her Mask plays.", cell)],
    [P("v0.186.7", cell), P("The Harvest Mother's Mask close-up: her painting, the Mask slams on, flash, shockwaves; six painted Masks.", cell)],
    [P("v0.186.8", cell), P("Her Mask cracks but holds, VICTORY is stamped; the run's end screen celebrates (highlights, score line by line, 20 achievements).", cell)],
    [P("v0.186.9", cell), P("Defeat painted in Midjourney; sea-blue Flood Mask; board effects for five more big spells; tests/spells.html.", cell)],
    [P("v0.186.10", cell), P("Defeat as a Midjourney video (paintings as fallback); tests/defeat.html; patch notes PDF.", cell)],
    [P("v0.186.11", cell), P("Rare-card video test (row D); Artifact badges no longer search every card on each redraw.", cell)],
    [P("v0.186.12", cell), P("Harvest Run redraws about 44% faster; sims and auto-play keep running unattended; flow mode for the soak.", cell)],
], [24 * mm, W - 2 * MARGIN - 24 * mm])]
story += [Paragraph("How to preview", h2)]
story += [P("Run the local server from the project folder, then open the pages:")]
story += [table([
    [P("<font face='Courier'>python3 -m http.server 5180</font>", cell), P("then open http://127.0.0.1:5180/...", cell)],
    [P("<b>tests/defeat.html</b>", cell), P("The Harvest Mother's defeat. A: the new video. B: the two paintings.", cell)],
    [P("<b>tests/spells.html</b>", cell), P("Every Finisher and big spell on the board, one click each. The five new ones are marked (new).", cell)],
    [P("<b>tests/rare-cards.html</b>", cell), P("Rows A to C (drawn by the browser) and the new row D (Midjourney video).", cell)],
    [P("<b>tests/harvest.html</b>", cell), P("Harvest Run auto-play. New: <font face='Courier'>flow: true</font> plays a run through to the end.", cell)],
], [62 * mm, W - 2 * MARGIN - 62 * mm], head=False)]

story += [Spacer(1, 4), P("Midjourney use tonight: the defeat paintings, one defeat video job (two variations) and three card videos at one each (--bs 1), within the Standard plan; nothing bought. One prompt meant as a video came out as an image job by mistake. "
            "Every job is logged in docs/midjourney/jobs.csv.", small)]
story += [Spacer(1, 4), P("Raw data: docs/balance_sim_v0.186.10.json (120 games) and docs/harvest_soak_v0.186.12.json.", small)]


# ---- page decoration ------------------------------------------------------------------------------
COVER = ART / "harvest/hr_mother_crack_2.webp"
_band = None
def cover_band():
    global _band
    if _band is None:
        bw, bh = 2480, int(2480 * BAND / W)
        band = crop_to(Image.open(COVER), bw, bh, 0.3).convert("RGBA")
        fade = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        px = fade.load()
        for y in range(bh):
            a = int(60 + 170 * (y / bh) ** 1.3)
            for x in range(0, bw):
                px[x, y] = (20, 16, 10, min(255, a))
        band = Image.alpha_composite(band, fade)
        _band = ImageReader(jpeg(band, 88))
    return _band


def on_first(c, doc):
    c.setFillColor(PAPER); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.drawImage(cover_band(), 0, H - BAND, W, BAND)
    c.setFillColor(GOLD_LIGHT); c.setFont("Helvetica-Bold", 9); c.drawString(MARGIN, H - 14 * mm, "THE CORN GAME · OVERNIGHT REPORT")
    c.setFillColor(colors.white); c.setFont("Helvetica-Bold", 24); c.drawString(MARGIN, H - BAND + 22 * mm, "What got done overnight")
    c.setFillColor(colors.HexColor("#f3e7c9")); c.setFont("Helvetica", 11)
    c.drawString(MARGIN, H - BAND + 14 * mm, "24 December 2026 · v0.186.10 to v0.186.12 · nothing deployed")
    footer(c, doc)


def on_later(c, doc):
    c.setFillColor(PAPER); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(GOLD); c.setFont("Helvetica-Bold", 8); c.drawString(MARGIN, H - 10 * mm, "THE CORN GAME · OVERNIGHT REPORT · 24 DEC 2026")
    c.setStrokeColor(LINE); c.line(MARGIN, H - 11.5 * mm, W - MARGIN, H - 11.5 * mm)
    footer(c, doc)


def footer(c, doc):
    c.setFillColor(SOFT); c.setFont("Helvetica", 7.5)
    c.drawRightString(W - MARGIN, 9 * mm, f"{doc.page}")
    c.drawString(MARGIN, 9 * mm, "Pushed to art/leader-portraits and codex/multiplayer-mvp · live site still v0.186.4")


doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=16 * mm, bottomMargin=15 * mm,
                      title="The Corn Game: overnight report, 24 Dec 2026", author="The Corn Game")
first = Frame(MARGIN, 15 * mm, W - 2 * MARGIN, H - 15 * mm - 10 * mm, id="first", showBoundary=0)
later = Frame(MARGIN, 15 * mm, W - 2 * MARGIN, H - 15 * mm - 16 * mm, id="later", showBoundary=0)
doc.addPageTemplates([PageTemplate("first", [first], onPage=on_first), PageTemplate("later", [later], onPage=on_later)])
from reportlab.platypus import NextPageTemplate
story.insert(0, NextPageTemplate("later"))
doc.build(story)
print("wrote", OUT)
