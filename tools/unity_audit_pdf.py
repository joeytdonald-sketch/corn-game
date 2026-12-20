"""Unity port audit PDF (content as given in chat, 20 Dec 2026). Usage: python unity_audit_pdf.py <repo> <out.pdf>"""
import io
import sys
from pathlib import Path

from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (BaseDocTemplate, Frame, KeepTogether, PageTemplate, Paragraph, Spacer, Table,
                                TableStyle)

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
W, H = A4
MARGIN = 16 * mm
BAND = 58 * mm
usable = W - 2 * MARGIN

h2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=13.5, leading=16, textColor=GOLD, spaceBefore=8, spaceAfter=4)
h3 = ParagraphStyle("h3", fontName="Helvetica-Bold", fontSize=10.5, leading=13, textColor=INK, spaceBefore=5, spaceAfter=2)
body = ParagraphStyle("body", fontName="Helvetica", fontSize=9.2, leading=12.3, textColor=INK, spaceAfter=3)
bullet = ParagraphStyle("bullet", parent=body, leftIndent=11, bulletIndent=1, spaceAfter=1.8)
num = ParagraphStyle("num", parent=bullet, leftIndent=13)
small = ParagraphStyle("small", parent=body, fontSize=8.2, leading=10.4, textColor=SOFT)
cell = ParagraphStyle("cell", parent=body, fontSize=8.5, leading=10.8, spaceAfter=0)
cell_b = ParagraphStyle("cellb", parent=cell, fontName="Helvetica-Bold")
callout = ParagraphStyle("callout", parent=body, fontSize=9.4, leading=12.6)


def P(t, s=body):
    return Paragraph(t, s)


def bullets(items):
    return [Paragraph(t, bullet, bulletText="•") for t in items]


def numbered(items):
    return [Paragraph(t, num, bulletText=f"{i}.") for i, t in enumerate(items, 1)]


def table(header, rows, widths, bold_first=True, total_row=False):
    data = [[P(h, cell_b) for h in header]]
    for r in rows:
        data.append([P(c, cell_b if (bold_first and i == 0) else cell) for i, c in enumerate(r)])
    t = Table(data, colWidths=widths, repeatRows=1)
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#efe0bd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CARD]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.2), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.2)]
    if total_row:
        style += [("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#efe0bd"))]
    t.setStyle(TableStyle(style))
    return t


def box(flow, bg=CARD):
    t = Table([[flow]], colWidths=[usable])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), bg), ("BOX", (0, 0), (-1, -1), 0.8, GOLD),
                           ("LEFTPADDING", (0, 0), (-1, -1), 9), ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                           ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    return t


# ---- cover band -------------------------------------------------------------------------------
def cover_band():
    paths = [ART / "elphin/elphin_the_world_tree_awakens.png", ART / "humanum/humanum_quartermaster.png",
             ART / "daemons/daemon_ash_oracle.png", ART / "sylphs/sylph_skyreading.png",
             ART / "nereids/nereid_tide_scryer.png"]
    bw, bh = 2480, int(2480 * BAND / W)
    band = Image.new("RGB", (bw, bh))
    cw = bw // len(paths)
    for i, p in enumerate(paths):
        im = Image.open(p).convert("RGB")
        sw, sh = im.size
        nh = int(sw * bh / cw)
        y = int((sh - nh) * 0.3)
        im = im.crop((0, y, sw, y + nh)).resize((cw, bh), Image.LANCZOS)
        band.paste(im, (i * cw, 0))
    fade = Image.new("L", (bw, bh))
    for y in range(bh):
        t = y / bh
        fade.paste(int(255 * (0.55 + 0.4 * t ** 1.2)), (0, y, bw, y + 1))
    band = Image.composite(Image.new("RGB", (bw, bh), (20, 16, 10)), band, fade)
    buf = io.BytesIO()
    band.save(buf, "JPEG", quality=84, optimize=True)
    buf.seek(0)
    return ImageReader(buf)


cover = cover_band()


def shadowed(c, text, font, size, y, colour):
    c.setFont(font, size)
    for dx, dy, a in ((0.9, -0.9, 0.55), (1.6, -1.6, 0.3)):
        c.setFillColor(NIGHT, alpha=a)
        c.drawString(MARGIN + dx, y + dy, text)
    c.setFillColor(colour, alpha=1)
    c.drawString(MARGIN, y, text)


def first_page(c, doc):
    c.saveState()
    c.setFillColor(PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.drawImage(cover, 0, H - BAND, width=W, height=BAND)
    c.setFillColor(GOLD_LIGHT)
    c.rect(0, H - BAND - 2.2, W, 2.2, stroke=0, fill=1)
    shadowed(c, "The Corn Game", "Helvetica-Bold", 26, H - BAND + 24 * mm, colors.white)
    shadowed(c, "Unity port audit", "Helvetica-Bold", 15, H - BAND + 15.5 * mm, GOLD_LIGHT)
    c.setFont("Helvetica", 9.2)
    c.setFillColor(colors.HexColor("#eadfbf"))
    c.drawString(MARGIN, H - BAND + 8.5 * mm, "20 December 2026  |  against web version v0.158.6  |  timeline, costs, pros and cons")
    footer(c, doc)
    c.restoreState()


def later_page(c, doc):
    c.saveState()
    c.setFillColor(PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(NIGHT)
    c.rect(0, H - 9 * mm, W, 9 * mm, stroke=0, fill=1)
    c.setFillColor(GOLD_LIGHT)
    c.rect(0, H - 9 * mm - 1.2, W, 1.2, stroke=0, fill=1)
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(colors.HexColor("#eadfbf"))
    c.drawString(MARGIN, H - 6 * mm, "The Corn Game  |  Unity port audit")
    footer(c, doc)
    c.restoreState()


def footer(c, doc):
    c.setFont("Helvetica", 7.5)
    c.setFillColor(SOFT)
    c.drawRightString(W - MARGIN, 9 * mm, f"Page {doc.page}")


# ---- content ----------------------------------------------------------------------------------
story = [Spacer(1, BAND - MARGIN + 5 * mm)]

story += [
    box([P("<b>Recommendation in one line:</b> don't start a full Unity port yet. Settle the rules, pull the rules "
           "out into one headless engine in the web game, ship a desktop or mobile wrapper if you want store presence "
           "soon, and port to Unity later against a frozen version.", callout)]),

    P("There's no Unity code on GitHub", h2),
    P("I couldn't find any Unity code. I checked the owner's GitHub account (every branch of <b>corn-game</b>, its "
      "pull request, and <b>gamsat-practice-app</b>), the development Mac, and the four repos on "
      "<b>github.com/ryanconnnolly1</b>:"),
    table(["Repo", "What's in it"], [
        ["corn-unity-game", "One commit (20 Dec 2026): a .gitattributes file only"],
        ["corn-unity", "One commit (20 Dec 2026): a README that says \"Fantasy Board Game\""],
        ["Corn-Game-UnityEngine", "Empty: no commits"],
        ["corn-game", "A fork of the web game, stopped at v0.152.13; no Unity files"],
    ], [45 * mm, usable - 45 * mm]),
    Spacer(1, 2 * mm),
    P("So the Unity repos have been created but nothing has been pushed to them yet. If work exists on someone's "
      "machine, it needs pushing before it can be reviewed. What does exist are three things in the web game's repo, "
      "written for a Unity port:"),
    table(["File", "What it is", "State"], [
        ["docs/unity_port_prompt.md", "A brief for an AI coder: Unity 6, C#, a pure rules engine, 6 milestones",
         "Written at v0.151, says \"51 tests\" (now 62)"],
        ["docs/unity_parity_reference.md", "Exact rule behaviour for a \"Unity gap list\", with test scenarios", "v0.152.5"],
        ["exports/corn_game_runtime_catalog_v0.152.4.json",
         "Every card, Leader, deck, keyword and status as JSON, for Unity to load", "v0.152.4"],
    ], [52 * mm, usable - 52 * mm - 38 * mm, 38 * mm]),
    Spacer(1, 2 * mm),
    P("The parity reference answers a \"Unity gap list\", so some Unity work has probably happened somewhere, maybe in "
      "a Codex cloud workspace or on a local machine. Until it's pushed, this audit covers how ready the web game is "
      "to be ported, and what the port would take."),

    P("How hard the web game is to port", h2),
    table(["Area", "What's there", "How hard to port"], [
        ["Rules and UI code", "About 47,000 lines of JavaScript in 69 script files; game.js alone is 19,200", "High"],
        ["Architecture", "Rules and drawing are mixed together. Later files override earlier ones through about "
                         "<b>230 wrap points</b>, so the true behaviour only exists once all 69 files have loaded in order",
         "<b>Highest risk:</b> every rule has to be traced through its whole chain of overrides"],
        ["Data", "299 cards, 20 Leaders, 27 decks, 108 keywords, 92 status rules, exported to JSON",
         "Easy, already done (but stale, see below)"],
        ["Tests", "62 rules tests with exact scenarios, plus the parity reference",
         "Good: they become the port's acceptance tests"],
        ["Bot", "The Planner simulates moves on a throw-away copy of the match; the Classic bot is separate",
         "Medium. C# makes it faster, but the game state has to be cheap to copy"],
        ["Online", "A Node WebSocket server of about 1,600 lines that hides hands and decks and runs rooms",
         "Easy to keep: a Unity client can speak the same protocol"],
        ["Art", "332 paintings at 1024×1536, plus thumbnails",
         "Easy to import, but 925 MB of master images needs Git LFS"],
        ["Sound", "Generated in code at runtime (sound-motion.js); no audio files",
         "Has to be rebuilt or replaced with recorded sound"],
        ["UI", "Hex board, hand, panels, My Decks, best of 3, layouts for 2–4 players, phone layouts",
         "High: Unity UI is a full rebuild"],
    ], [28 * mm, usable - 28 * mm - 55 * mm, 55 * mm]),
    Spacer(1, 2 * mm),
    P("<b>The port documents are already out of date.</b> They describe v0.152. Everything after that is missing from "
      "them: Spell Ward, Stoke, Undertow, Emerging, Bloom, Foresight, faction costs, Strain, Empower, Recycle, the draw "
      "Units, deck rules, My Decks, best of 3, sideboards and the Planner bot. The game also changed six versions in "
      "one day. A port started now would be chasing a moving target."),
]

story += [
    KeepTogether([
        P("Timeline", h2),
        P("These assume the rules stop changing while the port is built. Every month of new web features adds roughly "
          "2–4 weeks of catching up."),
        table(["Milestone (from the port brief)", "One experienced Unity developer", "AI coder (Codex or Claude) with review"], [
            ["0. Freeze rules, refresh the export and parity docs", "1 week", "1 week"],
            ["1. Rules engine in C# with all 62 tests, no graphics", "6–10 weeks", "4–8 weeks"],
            ["2. Two-player hotseat, placeholder visuals", "3–4 weeks", "3–5 weeks"],
            ["3. Full art, effects, sound, 3–4 players, My Decks, best of 3", "6–10 weeks", "6–10 weeks"],
            ["4. Classic and Planner bots", "2–4 weeks", "2–3 weeks"],
            ["5. Online against the existing server", "3–5 weeks", "3–5 weeks"],
            ["6. Windows, macOS and WebGL builds, then testing", "3–4 weeks", "3–4 weeks"],
            ["Total", "<b>about 6–9 months</b>", "<b>about 5–8 months</b>, with more risk"],
        ], [usable - 80 * mm, 38 * mm, 42 * mm], total_row=True),
        Spacer(1, 1.5 * mm),
        P("Phones and tablets would add 1–2 months, mostly redesigning the board and hand for touch.", small),
    ]),

    KeepTogether([
        P("Costs", h2),
        P("These are approximate. <b>Check current prices before committing:</b> Unity has changed its pricing several "
          "times, and 2026 figures haven't been confirmed."),
        table(["Item", "Rough cost"], [
            ["Unity Personal", "Free under Unity's revenue and funding limit (about $200k a year at last check)"],
            ["Unity Pro, only above that limit", "About $2,000+ per seat per year"],
            ["Contract Unity developer", "About $50–120 an hour. Six to nine months comes to roughly <b>$50,000–$130,000</b>"],
            ["AI-led port", "AI subscriptions of roughly $100–200 a month, plus a lot of the owner's time testing and reviewing"],
            ["Git LFS for the art", "GitHub's free allowance is small; storing and syncing about 1 GB of art is a few dollars a month"],
            ["Store fees", "Steam $100 per game; Apple developer $99 a year (also needed to sign Mac builds); Google Play $25 once"],
            ["Server", "Keep Render (Starter plan) behind Cloudflare. Unity Netcode/Relay would be a new, usage-based bill"],
            ["Ongoing", "Every rules change made twice (web and Unity) until one version is retired"],
        ], [50 * mm, usable - 50 * mm]),
    ]),
]

pros = [
    "<b>Stores:</b> proper builds for Steam, Mac, Windows and phones, and later consoles. That's how a card game "
    "reaches players.",
    "<b>A clean engine:</b> a typed C# rules engine with no override chain is easier to change safely than the current "
    "230 wrap points.",
    "<b>Feel and speed:</b> animation, particles, camera work and screen shake are easier to make look premium. "
    "Bot searches run much faster.",
    "<b>Offline play and controllers</b> come naturally.",
    "<b>Tooling:</b> a mature editor for laying out the UI, effects and audio.",
]
cons = [
    "<b>Two codebases.</b> The web game is where iteration happens today, sometimes several versions a day. A port "
    "either freezes design or falls behind.",
    "<b>The browser version gets worse.</b> Unity's WebGL builds are large (often 20–50 MB before any art), slow to "
    "start, and weak on phone browsers. That hurts corngame.dev and the Render bandwidth, which already got suspended once.",
    "<b>Much of the work is redone, not reused.</b> The UI, My Decks and sound get rebuilt; only the data and the "
    "tests carry over.",
    "<b>Bugs from the override chain.</b> Rules hidden in the wrap chain are easy to miss. The parity reference exists "
    "because a \"gap list\" had already turned some up.",
    "<b>Cost and time:</b> months of work and real money, or months of the owner's review time, before Unity matches "
    "what already works.",
    "<b>Vendor risk:</b> Unity's past pricing changes (the 2023 runtime fee, later withdrawn).",
]
pc = Table([[[P("Pros", h3), *bullets(pros)], [P("Cons", h3), *bullets(cons)]]], colWidths=[usable / 2] * 2)
pc.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BACKGROUND", (0, 0), (0, 0), colors.HexColor("#eef3e6")),
                        ("BACKGROUND", (1, 0), (1, 0), colors.HexColor("#f6e9e2")), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                        ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE), ("LEFTPADDING", (0, 0), (-1, -1), 7),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 7), ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
story += [KeepTogether([P("Pros and cons", h2), pc])]

story += [
    P("Other considerations", h2),
    *numbered([
        "<b>A cheaper route to the stores.</b> Wrapping the web game as a desktop app with Tauri or Electron, or a mobile "
        "app with Capacitor, would get it onto Steam, Mac and phones in roughly <b>3–6 weeks</b>, from one codebase, for "
        "store fees only. Choose Unity when you want console releases, a big jump in visual polish, or the engine itself.",
        "<b>Do the hardest port step in the web game first.</b> Pulling the rules out of the 230 overrides into one "
        "headless engine module helps either way. It makes the web game safer to change, gives the Planner bot a cleaner "
        "copy to simulate on, and turns the Unity port into a straight translation. Allow roughly 4–8 weeks.",
        "<b>Freeze before porting.</b> Pick a rules version, refresh the export and the parity reference, and treat that "
        "version as the target. The port brief already says \"the web version is the source of truth\".",
        "<b>AI art and the stores.</b> Steam asks you to disclose AI-generated content. Midjourney's commercial terms "
        "depend on your plan. In the US, purely AI-generated images generally can't be copyrighted, so others could "
        "reuse the card art. Check all three before a paid release.",
        "<b>Online:</b> keep the existing Node server and its protocol. A Unity client and the web client could then share "
        "rooms, which also makes a gradual switch possible.",
        "<b>Where the Unity work lives:</b> wherever the Unity project is, put it in a repo with Git LFS for the art, so "
        "it gets the same review and history as the web game.",
    ]),

    KeepTogether([
        P("Recommendation", h2),
        box([P("<b>Don't start a full Unity port yet.</b> The game is still changing quickly, and the port documents are "
               "already six versions behind. In order:", callout),
             *numbered([
                 "Settle the rules.",
                 "Pull the rules out into a headless engine module in the web game.",
                 "If you want store presence soon, ship a desktop or mobile wrapper.",
                 "Start the Unity port later, against a frozen version, once you know you need what only Unity gives.",
             ]),
             P("Once Unity code is pushed to one of the ryanconnnolly1 repos, it can be checked against v0.158.6 rule by "
               "rule.", small)]),
    ]),
]

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=15 * mm,
                      title="The Corn Game: Unity port audit", author="The Corn Game")
f1 = Frame(MARGIN, 15 * mm, usable, H - MARGIN - 15 * mm, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
f2 = Frame(MARGIN, 15 * mm, usable, H - 30 * mm, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate("first", [f1], onPage=first_page, autoNextPageTemplate="later"),
                      PageTemplate("later", [f2], onPage=later_page)])
doc.build(story)
print("wrote", OUT)
