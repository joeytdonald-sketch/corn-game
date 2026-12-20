"""Patch notes PDF, v0.152.3 to v0.158.6. Needs reportlab and Pillow: python tools/patch_notes_pdf_v0158.py . docs/patch_notes_v0.158.6.pdf"""
import io
import sys
from pathlib import Path

from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (BaseDocTemplate, Frame, Image as RLImage, KeepTogether, PageTemplate,
                                Paragraph, Spacer, Table, TableStyle)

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
BAND = 92 * mm  # cover art band on page 1


def img(path, w_px, h_px=None, quality=82):
    """A painting cropped to w:h (centre, slightly high) and JPEG-compressed, as an ImageReader."""
    im = Image.open(path).convert("RGB")
    if h_px:
        target = w_px / h_px
        sw, sh = im.size
        if sw / sh > target:
            nw = int(sh * target)
            x = (sw - nw) // 2
            im = im.crop((x, 0, x + nw, sh))
        else:
            nh = int(sw / target)
            y = int((sh - nh) * 0.35)
            im = im.crop((0, y, sw, y + nh))
        im = im.resize((w_px, h_px), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=quality, optimize=True)
    buf.seek(0)
    return buf


# ---- styles -------------------------------------------------------------------------------------
h2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=13.5, leading=16, textColor=GOLD, spaceBefore=7, spaceAfter=3)
body = ParagraphStyle("body", fontName="Helvetica", fontSize=9.3, leading=12.4, textColor=INK)
bullet = ParagraphStyle("bullet", parent=body, leftIndent=11, bulletIndent=1, spaceAfter=1.6)
small = ParagraphStyle("small", parent=body, fontSize=8.2, leading=10.4, textColor=SOFT)
hl_title = ParagraphStyle("hlt", fontName="Helvetica-Bold", fontSize=10.5, leading=13, textColor=INK, spaceAfter=2)
hl_body = ParagraphStyle("hlb", parent=body, fontSize=8.6, leading=11)
cell = ParagraphStyle("cell", parent=body, fontSize=8.8, leading=11.3)
cell_b = ParagraphStyle("cellb", parent=cell, fontName="Helvetica-Bold")
cap = ParagraphStyle("cap", parent=body, fontSize=7.4, leading=8.8, alignment=1, textColor=INK)
cap_s = ParagraphStyle("caps", parent=cap, fontSize=6.6, textColor=SOFT)


def bullets(items):
    return [Paragraph(t, bullet, bulletText="•") for t in items]


def section(title, *flow):
    return [Paragraph(title, h2), *flow]


# ---- page decoration ----------------------------------------------------------------------------
COVER = [ART / "elphin/elphin_the_world_tree_awakens.png", ART / "sylphs/sylph_second_wind.png",
         ART / "daemons/daemon_cinderbound_zealot.png", ART / "nereids/nereid_tide_scryer.png"]
def cover_band():
    """The four paintings side by side with the dark fade baked in, as one JPEG."""
    bw, bh = 2480, int(2480 * BAND / W)
    band = Image.new("RGB", (bw, bh))
    cw = bw // len(COVER)
    for i, p in enumerate(COVER):
        band.paste(Image.open(img(p, cw, bh, quality=92)), (i * cw, 0))
    fade = Image.new("L", (bw, bh))
    start = int(bh * 0.34)
    for y in range(bh):
        t = 0 if y < start else (y - start) / (bh - start)
        fade.paste(int(255 * 0.92 * t ** 1.3), (0, y, bw, y + 1))
    band = Image.composite(Image.new("RGB", (bw, bh), (20, 16, 10)), band, fade)
    buf = io.BytesIO()
    band.save(buf, "JPEG", quality=85, optimize=True)
    buf.seek(0)
    return ImageReader(buf)


cover = cover_band()


def first_page(c, doc):
    c.saveState()
    c.setFillColor(PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    # art band: four paintings with the fade already blended in
    c.drawImage(cover, 0, H - BAND, width=W, height=BAND)
    c.setFillColor(NIGHT, alpha=0.9)
    c.rect(0, H - BAND, W, 2, stroke=0, fill=1)
    c.setFillColor(GOLD_LIGHT)
    c.rect(0, H - BAND - 2.2, W, 2.2, stroke=0, fill=1)
    # title, each line over a soft dark shadow so it reads on bright art
    def shadowed(text, font, size, y, colour):
        c.setFont(font, size)
        for dx, dy, a in ((0.9, -0.9, 0.55), (1.6, -1.6, 0.3), (0, -1.2, 0.35)):
            c.setFillColor(NIGHT, alpha=a)
            c.drawString(MARGIN + dx, y + dy, text)
        c.setFillColor(colour, alpha=1)
        c.drawString(MARGIN, y, text)
    shadowed("The Corn Game", "Helvetica-Bold", 30, H - BAND + 30 * mm, colors.white)
    shadowed("Update notes: v0.152.3 to v0.158.6", "Helvetica-Bold", 15, H - BAND + 21.5 * mm, GOLD_LIGHT)
    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#eadfbf"))
    c.drawString(MARGIN, H - BAND + 14.5 * mm, "20 December 2026  |  everything since the last patch notes (v0.152.2)")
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
    c.drawString(MARGIN, H - 6 * mm, "The Corn Game  |  Update notes v0.152.3 to v0.158.6")
    footer(c, doc)
    c.restoreState()


def footer(c, doc):
    c.setFont("Helvetica", 7.5)
    c.setFillColor(SOFT)
    c.drawRightString(W - MARGIN, 9 * mm, f"Page {doc.page}")


# ---- content ------------------------------------------------------------------------------------
def highlight(title, text, art):
    pic = RLImage(img(art, 220, 220), width=19 * mm, height=19 * mm)
    inner = Table([[pic, [Paragraph(title, hl_title), Paragraph(text, hl_body)]]],
                  colWidths=[21.5 * mm, None])
    inner.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                               ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0),
                               ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
    return inner


usable = W - 2 * MARGIN
hl = [
    highlight("Best of 3 and sideboards",
              "Play a series in hotseat, against the bot or online. Between games, swap cards in from a 10-card sideboard.",
              ART / "humanum/humanum_shieldmaster.png"),
    highlight("My Decks",
              "Build, check, share and test your own 50-card decks, with a full card viewer that explains every rule.",
              ART / "humanum/humanum_quartermaster.png"),
    highlight("New faction mechanics",
              "Bloom, Foresight, faction costs, Strain, Empower and Recycle, plus seven new cards and five draw Units.",
              ART / "elphin/elphin_bloomtender.png"),
    highlight("A smarter bot and finished art",
              "The new Planner bot thinks through every legal move. Every one of the 263 cards now has its painting.",
              ART / "sylphs/sylph_skyreading.png"),
]
hl_table = Table([[hl[0], hl[1]], [hl[2], hl[3]]], colWidths=[usable / 2] * 2)
hl_table.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, -1), CARD), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
    ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
    ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))


def table(rows, widths):
    data = [[Paragraph(a, cell_b), Paragraph(b, cell)] for a, b in rows]
    t = Table([[Paragraph("Leader / card", cell_b), Paragraph("Change", cell_b)]] + data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#efe0bd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CARD]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5)]))
    return t


GALLERY = [
    ("humanum/humanum_quartermaster", "Quartermaster", "Humanum · draw"),
    ("humanum/humanum_shieldmaster", "Shieldmaster", "Humanum · Rally"),
    ("nereids/nereid_tide_scryer", "Tide Scryer", "Nereids · draw"),
    ("elphin/elphin_seed_keeper", "Seed Keeper", "Elphin · draw"),
    ("elphin/elphin_bloomtender", "Bloomtender", "Elphin · Bloom"),
    ("elphin/elphin_seedling_rite", "Seedling Rite", "Elphin · Bloom"),
    ("elphin/elphin_sap_harvest", "Sap Harvest", "Elphin · Forest"),
    ("daemons/daemon_ash_oracle", "Ash Oracle", "Daemons · draw"),
    ("daemons/daemon_cinderbound_zealot", "Cinderbound Zealot", "Daemons · burn"),
    ("sylphs/sylph_wind_scout", "Wind Scout", "Sylphs · Foresight"),
    ("sylphs/sylph_skyreading", "Skyreading", "Sylphs · Foresight"),
    ("sylphs/sylph_gale_shear", "Gale Shear", "Sylphs · Tailwind"),
    ("sylphs/sylph_second_wind", "Second Wind", "Sylphs · new art"),
]


def gallery():
    per_row = 7
    gw = usable / per_row
    pw = gw - 3 * mm
    ph = pw * 1.4
    cells = []
    for rel, name, sub in GALLERY:
        pic = RLImage(img(ART / f"{rel}.png", 240, 336, quality=80), width=pw, height=ph)
        cells.append([pic, Spacer(1, 1.5 * mm), Paragraph(name, cap), Paragraph(sub, cap_s)])
    while len(cells) % per_row:
        cells.append("")
    rows = [cells[i:i + per_row] for i in range(0, len(cells), per_row)]
    t = Table(rows, colWidths=[gw] * per_row)
    t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 6), ("TOPPADDING", (0, 0), (-1, -1), 2)]))
    return t


story = [
    Spacer(1, BAND - MARGIN + 4 * mm),
    Paragraph("Highlights", h2),
    hl_table,

    *section("Play modes",
             *bullets([
                 "<b>Best of 3.</b> Setup &gt; Rules &gt; Match length. First to two wins, with a fresh board each game, "
                 "in hotseat, against the bot and online. The series score shows on the victory screen.",
                 "<b>Sideboards.</b> A deck can carry up to 10 extra cards. Between games each player picks "
                 "<b>Sideboard</b> (swap cards one for one) or <b>Keep the same deck</b>. Online, everyone sideboards on "
                 "their own screen and the host checks the decks.",
                 "<b>Catch-up draw</b> (optional rule, off by default): start your turn with no cards and draw 1 extra.",
             ])),

    *section("My Decks: build your own decks",
             *bullets([
                 "Open <b>My Decks</b> from Start Match. Copy an official Leader deck or start fresh, then filter by cost, "
                 "type, role (Draw, Removal, Taunt, Flying...) or text. The deck list shows the Mana curve, the draw count "
                 "and whether the deck is legal.",
                 "<b>Deck rules:</b> 50 cards, at most 2 copies of a card (main deck and sideboard together), one faction. "
                 "<b>Fill for me</b> finishes a deck; <b>Test against the bot</b> plays it straight away.",
                 "<b>Share codes</b> move decks between devices and players, sideboard included. Custom decks work online.",
                 "<b>Card panel:</b> point at any card to see it in full, with uncropped art, all its text, what every rule "
                 "on it means and the Unit it summons. The card and deck panels fold away; on phones it is a scrollable pop-up.",
                 "Every faction card is available, including three Humanum cards the builder used to leave out.",
             ])),

    *section("New faction mechanics and cards",
             *bullets([
                 "<b>Bloom</b> (Elphin): the effect lands at the start of your next turn. "
                 "<b>Foresight</b> (Sylphs): look at the top cards, keep one, bottom the rest.",
                 "<b>Faction costs</b>, chosen when you play the card: use up a Tailwind (Gale Shear) or a Forest "
                 "(Sap Harvest), Rally an ally (Shieldmaster), or burn your own tile (Cinderbound Zealot).",
                 "<b>Strain</b> on five big Units: pay 2 less now, start next turn with 2 less Mana. "
                 "<b>Empower (3)</b> on five small Units: pay 3 more to enter with +2/+2. "
                 "<b>Recycle (1)</b> on every card costing 7 or more: pay 1, discard it, draw 1.",
                 "<b>Draw package:</b> one draw Unit per faction (Quartermaster, Seed Keeper, Tide Scryer, Ash Oracle, "
                 "Wind Scout), and every official deck now has 6 to 8 draw cards (was 1 to 6).",
             ])),

    KeepTogether([Paragraph("Newly painted cards", h2),
                  Paragraph("Every card in the game now has its painting: these thirteen were the last to be painted.", small),
                  Spacer(1, 2 * mm), gallery()]),

    *section("Balance",
             table([
                 ("All Leaders", "<b>Spell Ward:</b> Leaders take half damage from Spells, rounded up (5 becomes 3)."),
                 ("Oakheart", "<b>Rootcall:</b> play Units on an empty Forest next to him. 2 AP (was 1). His deck swaps "
                              "Twinned Arrows and Moonshot for Wildwood Surge x3 and a second Seedcaller Druid."),
                 ("Karzul", "<b>Stoke:</b> once a turn, 1 AP to set a tile next to him aflame. Units his Molten Crown "
                            "places on Flame are <b>Emerging</b>: they can move but not attack that turn."),
                 ("Ondine", "<b>Undertow:</b> the first enemy her spells Push or Pull each turn lands on a new Flood tile."),
                 ("Nereids", "Every Nereid Unit has <b>Waterwalk</b>, so Thalassa's Tide Surge reaches all of them."),
                 ("Elphin", "Duskleaf Ranger 2/3 to 2/2 and Leafshot Novice 1/2 to 1/1, after both bots had Elphin "
                            "winning far too often (72% and 88%)."),
                 ("Cards", "Raise the Crag range 3 to 1. Starfall Archer 4/4 to 5/5. Siege Ballista 4/3 to 4/4. "
                           "Kindle lights the next tile over if its own tile is already aflame."),
                 ("Maps", "Mountain and Water clusters near the Heartland are thinned out, so walls that force a long "
                          "detour are much rarer."),
             ], [30 * mm, usable - 30 * mm])),

    *section("Bot",
             *bullets([
                 "<b>New Planner bot:</b> instead of a fixed list of priorities, it tries every legal move, attack, card and "
                 "ability on a copy of the match and picks the best. It understands new cards with no extra code.",
                 "Choose <b>Bot difficulty</b> (Classic, Easy, Normal, Hard) and <b>Bot style</b> (Tactician, Rusher, Warden) "
                 "on the setup screen. On Hard it plays out your reply before it moves.",
             ])),

    *section("Interface and performance",
             *bullets([
                 "Abilities waiting for a target (Stoke, Call Tide, Absorb...) show a banner with Cancel, and legal tiles pulse.",
                 "Equipped Artifacts show as gold badges on a Unit, like statuses.",
                 "Leader portraits never cover the board in 3 and 4-player games, on any screen size.",
                 "Faster loading and far smaller downloads: art sent at the size it is drawn, only changed files "
                 "re-downloaded after an update, nothing drawn behind the loading screen. Developer tools moved to their own page.",
                 "Fixed 65 cards that showed old placeholder pictures in small views even though their paintings existed.",
             ])),

    Spacer(1, 3 * mm),
    Paragraph("Rules tests: 62 of 62 pass. Full details are in CHANGELOG.md.", small),
]

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=15 * mm,
                      title="The Corn Game: Update notes v0.152.3 to v0.158.6", author="The Corn Game")
frame_first = Frame(MARGIN, 15 * mm, usable, H - MARGIN - 15 * mm, id="f1", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
frame_later = Frame(MARGIN, 15 * mm, usable, H - 15 * mm - 15 * mm, id="f2", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate("first", [frame_first], onPage=first_page, autoNextPageTemplate="later"),
                      PageTemplate("later", [frame_later], onPage=later_page)])
doc.build(story)
print("wrote", OUT)
