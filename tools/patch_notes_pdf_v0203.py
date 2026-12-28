"""Patch notes PDF, v0.203.0. Needs reportlab and Pillow: python tools/patch_notes_pdf_v0203.py . docs/patch_notes_v0.203.0.pdf"""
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
COVER = REPO / "assets" / "harvest" / "hr_open_dwarves.png"
def cover_band():
    """The Dwarves' Harvest Run opening across the top, with the dark fade baked in, as one JPEG."""
    bw, bh = 2480, int(2480 * BAND / W)
    band = Image.open(img(COVER, bw, bh, quality=92))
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
    # art band: the painting with the fade already blended in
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
    shadowed("Patch notes: v0.203.0", "Helvetica-Bold", 15, H - BAND + 21.5 * mm, GOLD_LIGHT)
    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#eadfbf"))
    c.drawString(MARGIN, H - BAND + 14.5 * mm, "28 December 2026  |  new on corngame.dev: v0.199.0 to v0.203.0")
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
    c.drawString(MARGIN, H - 6 * mm, "The Corn Game  |  Patch notes v0.203.0")
    footer(c, doc)
    c.restoreState()


def footer(c, doc):
    c.setFont("Helvetica", 7.5)
    c.setFillColor(SOFT)
    c.drawRightString(W - MARGIN, 9 * mm, f"Page {doc.page}")


# ---- content ------------------------------------------------------------------------------------
def highlight(title, text, art):
    pic = RLImage(img(art, 220, 220), width=19 * mm, height=19 * mm)
    inner = Table([[pic, [Paragraph(title, hl_title), Paragraph(text, hl_body)]]], colWidths=[21.5 * mm, None])
    inner.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                               ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0),
                               ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
    return inner


usable = W - 2 * MARGIN
PLAIN = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
         ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7), ("BACKGROUND", (0, 0), (-1, -1), CARD),
         ("BOX", (0, 0), (-1, -1), 0.6, LINE), ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE)]
hl = [
    highlight("A big balance pass",
              "Magda and Skidbladnir are toned down, the weakest Leaders are stronger, and nine starter decks are remade.",
              ART / "leaders/dwarf_magda.webp"),
    highlight("Dwarves in Harvest Run and packs",
              "Start a run with any of the three, meet the Grandmother of Mountains, and find all 54 Dwarf cards in packs.",
              REPO / "assets/harvest/hr_patron_dwarves.webp"),
    highlight("Tunnel, for the Duneborn",
              "Units with Burrow can be played on Sand near your other Units, and travel under the Sand.",
              ART / "leaders/dune_sehkara.webp"),
    highlight("Yusef picks where his Glass goes",
              "Choose the tile yourself, see what will happen, then confirm. Glass now also catches enemies that walk onto it.",
              ART / "leaders/dune_yusef.webp"),
]
hl_table = Table([[hl[0], hl[1]], [hl[2], hl[3]]], colWidths=[usable / 2] * 2)
hl_table.setStyle(TableStyle(PLAIN))


def table(rows, widths, heads=("What", "Change")):
    data = [[Paragraph(r[0], cell_b)] + [Paragraph(x, cell) for x in r[1:]] for r in rows]
    t = Table([[Paragraph(h, cell_b) for h in heads]] + data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#efe0bd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CARD]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5)]))
    return t


def people(rows, n, ratio):
    """Pictures side by side, each with a name, a line of numbers and a short text."""
    gw = usable / n
    pw = gw - 14
    cells = [[RLImage(img(art, 520, int(520 * ratio), quality=85), width=pw, height=pw * ratio), Spacer(1, 4),
              Paragraph(name, hl_title), Paragraph(nums, small), Spacer(1, 2), Paragraph(text, hl_body)] for name, nums, text, art in rows]
    t = Table([cells], colWidths=[gw] * n)
    t.setStyle(TableStyle(PLAIN))
    return t


story = [
    Spacer(1, BAND - MARGIN + 4 * mm),
    Paragraph("Highlights", h2),
    hl_table,

    KeepTogether(section("Leader changes",
             table([
                 ("Magda", "Mountain Hold +2/+2. Watchtower Range +3. Level does 3 damage.", "Mountain Hold +1/+1. Watchtower Range +2. Level does 1 damage."),
                 ("Skidbladnir", "15 Legend Tokens win the game.", "16 Legend Tokens win the game."),
                 ("Motsognir", "His Units add all their Plate to their Attack.", "They add at most +3. Plate still goes up to 6 and all of it blocks."),
                 ("Darius", "Imperial Guard gives +1 Health.", "Imperial Guard gives +1 Attack and +1 Health."),
                 ("Thalassa", "Tide Surge gives +1 Attack.", "Tide Surge gives +1 Attack and +1 Health."),
                 ("Malgrith", "Pyre Rite does 1 damage.", "Pyre Rite does 2 damage."),
             ], [30 * mm, 68 * mm, usable - 98 * mm], ("Leader", "Before", "Now")),
             Spacer(1, 1.5 * mm),
             Paragraph("Ondine's text now says that Undertow also counts her Units' pushes and pulls. It always did.", small))),

    KeepTogether(section("Sylph flyers",
             table([
                 ("Eyrie Sniper", "3/5", "2/5"), ("Hurricane Djinn", "6/8", "5/7"), ("Great Roc", "5/7", "5/6"), ("Swooping Harrier", "4/4", "3/4"),
             ], [60 * mm, 40 * mm, usable - 100 * mm], ("Card", "Before", "Now")))),

    KeepTogether(section("Nine new starter decks",
             *bullets([
                 "Remade for <b>Darius, Seraphine, Thalassa, Ondine, Nyx'a, Oakheart, Malgrith, Voltaris</b> and <b>Motsognir</b>.",
                 "They have more Units, more Units that shoot and fewer Spells, and most of them use the cards added on 27 December.",
                 "Harvest Run takes your starting cards from these decks, so your first hand will look different there too.",
                 "Decks you built or copied yourself are not changed.",
             ]))),

    KeepTogether(section("Dwarves in Harvest Run and packs",
             *bullets([
                 "All three Dwarf Leaders can start a run, and Dwarf warbands can stand in your way.",
                 "New for them: the Grandmother of Mountains as patron, her quest, the <b>Hearthforged</b> Enchant (+2 Plate), four story pictures "
                 "and a War Standard.",
                 "All 54 Dwarf cards are in the card packs, with their own tab in your collection.",
                 "The daily run has new enemies, since there are now seven factions. A run you have already started keeps its map.",
             ]))),

    KeepTogether(section("Duneborn: Tunnel and Glass",
             *bullets([
                 "<b>Tunnel:</b> every Duneborn Unit with Burrow can be played on empty Sand within 2 tiles of one of your Units. Once a turn, "
                 "while Burrowed, it can go under the Sand to any empty Sand within 3 for 1 AP.",
                 "<b>Yusef's Sun-Glass:</b> once a turn, for no AP, choose an enemy within 3 of him to Fuse, or hide a Glass Trap on empty Sand. "
                 "The first press shows what will happen and the second one does it.",
                 "<b>Walking onto Glass Fuses:</b> enemies that step onto Glass they can see are caught too. Flyers are not.",
             ]))),

    KeepTogether(section("The Strategist",
             *bullets([
                 "It marches: with clearly the bigger army it now brings it forward instead of building up at home.",
                 "It can play Magda properly, chooses where Yusef's Glass goes, and uses Tunnel.",
             ]))),

    KeepTogether(section("Fixes",
             *bullets([
                 "<b>The turn timer shows again</b> on computer screens. It was hidden behind the board. So were the beginner tips.",
                 "<b>Mirage</b> shows on the Unit, with a ring and a badge.",
                 "<b>Burrow</b> no longer says the Unit is hidden in the forest. It has its own sand mark.",
                 "<b>Fused</b> is marked on the Unit like Root and Stun, and explained in the card preview.",
                 "<b>Attack bonuses that last one turn</b> show as a buff.",
                 "Tiles outside your zone where a Unit can be played have a clear cyan ring, for every faction.",
                 "On phones, the faction badges on the title screen no longer run off the edges.",
             ]))),

    Spacer(1, 3 * mm),
    Paragraph("The balance changes come from about 1,100 test games between bots. Sehkara, Yusef and Karzul look a little weak now and are next in line.", small),
]

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=15 * mm,
                      title="The Corn Game: Patch notes v0.203.0", author="The Corn Game")
frame_first = Frame(MARGIN, 15 * mm, usable, H - MARGIN - 15 * mm, id="f1", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
frame_later = Frame(MARGIN, 15 * mm, usable, H - 15 * mm - 15 * mm, id="f2", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate("first", [frame_first], onPage=first_page, autoNextPageTemplate="later"),
                      PageTemplate("later", [frame_later], onPage=later_page)])
doc.build(story)
print("wrote", OUT)
