"""Patch notes PDF, v0.158.7 to v0.186.9. Needs reportlab and Pillow: python tools/patch_notes_pdf_v0186.py . docs/patch_notes_v0.186.9.pdf"""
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
COVER = ART / "harvest/hr_mother_crack_2.webp"
def cover_band():
    """The Harvest Mother's cracked Mask across the top, with the dark fade baked in, as one JPEG."""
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
    shadowed("Update notes: v0.158.7 to v0.186.9", "Helvetica-Bold", 15, H - BAND + 21.5 * mm, GOLD_LIGHT)
    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#eadfbf"))
    c.drawString(MARGIN, H - BAND + 14.5 * mm, "24 December 2026  |  everything since the last patch notes (v0.158.6)")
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
    c.drawString(MARGIN, H - 6 * mm, "The Corn Game  |  Update notes v0.158.7 to v0.186.9")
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
hl = [
    highlight("Harvest Run",
              "A roguelike mode: draft a deck, pick your road across three acts, beat the bosses. Solo or co-op, with "
              "faction stories, a daily run and achievements.",
              ART / "harvest/hr_boss_mother.webp"),
    highlight("A sixth faction: the Duneborn",
              "Sand, burrowing and buried treasure. Two Leaders, Sehkara and Yusef, and 60 cards, as many as every other faction.",
              ART / "leaders/dune_sehkara.webp"),
    highlight("Battles you can see",
              "Close-ups for attacks and spells. Every Leader has painted poses and their own strike, with its own sound. "
              "Saga Finishers and big spells play out on the board.",
              ART / "leaders/poses/daemon_karzul_attack.webp"),
    highlight("More ways to play together",
              "2 v 2 co-op, 6-player free-for-all, spectators, replays and emotes, plus a much smarter bot.",
              ART / "harvest/hr_standard_humanum.webp"),
]
hl_table = Table([[hl[0], hl[1]], [hl[2], hl[3]]], colWidths=[usable / 2] * 2)
hl_table.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, -1), CARD), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
    ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
    ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))


def table(rows, widths):
    data = [[Paragraph(a, cell_b), Paragraph(b, cell)] for a, b in rows]
    t = Table([[Paragraph("What", cell_b), Paragraph("Change", cell_b)]] + data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#efe0bd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CARD]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5)]))
    return t


MASKS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn"]
def masks_row():
    gw = usable / 6
    cells = []
    for f in MASKS:
        p = ART / f"harvest/masks/mask_{f}.webp"
        im = Image.open(p).convert("RGBA"); bg = Image.new("RGBA", im.size, (243, 234, 214, 255)); bg.alpha_composite(im)
        buf = io.BytesIO(); bg.convert("RGB").resize((220, int(220 * im.size[1] / im.size[0]))).save(buf, "JPEG", quality=82); buf.seek(0)
        h = (gw - 6 * mm) * im.size[1] / im.size[0]
        cells.append([RLImage(buf, width=gw - 6 * mm, height=h), Paragraph(f, cap)])
    t = Table([cells], colWidths=[gw] * 6)
    t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "BOTTOM")]))
    return t


story = [
    Spacer(1, BAND - MARGIN + 4 * mm),
    Paragraph("Highlights", h2),
    hl_table,

    *section("Harvest Run (new mode)",
             *bullets([
                 "Three acts of fights, events, shops and rests on a branching map, ending with a boss. Pick a Leader, start from "
                 "a small base deck, and grow it with card rewards (look at a card before you take it).",
                 "<b>Patrons:</b> each faction has a god-like Patron with blessings to choose from. Enchants and Oaths instead of relics; the Witch sells upgrades.",
                 "<b>Story:</b> every faction has its own opening, act slides and ending. 21 events, region backdrops and War Standards.",
                 "<b>Quick skirmishes</b> on a small board for Rout fights; triangle start zones on medium boards.",
                 "<b>The Harvest Mother</b> (final boss) announces each Mask she puts on, with a painted close-up and its "
                 "effect on the board. When she falls her Mask cracks but holds, and the run ends with a victory screen: "
                 "highlights, the score counted up, and 20 achievements.",
                 "<b>Co-op run</b> for two: vote on the road, keep your own decks, revive a fallen ally. Rejoin a room if you drop.",
                 "Daily run, shareable run codes, a card collection and unlocks.",
             ]),
             Spacer(1, 1.5 * mm), masks_row(), Paragraph("The Harvest Mother's six painted Masks", cap_s)),

    *section("Battles and effects",
             *bullets([
                 "<b>Battle close-ups:</b> attacks and kills cut to the two cards, with painted Leader poses (wind-up, strike, cast). "
                 "Settings: All, My attacks, Kills and Leaders (default), or Off. Spell close-ups have their own switch.",
                 "<b>Leader strikes:</b> all 12 Leaders have their own move and sound: Darius's sword cut, Thalassa's trident, "
                 "Oakheart's roots, Karzul's flaming fist, Voltaris's lightning and more.",
                 "<b>On the board:</b> Saga Finishers and the biggest spells play out on the tiles: the Legion marches, the World Tree "
                 "grows, the Old God rises, the desert spreads, plus Conflagration, Wildwood, Dawn, Sandstorm and Storm Front. "
                 "Effects that repeat each turn play too.",
             ])),

    *section("Cards and collection",
             *bullets([
                 "<b>Rarities:</b> Common to Mythic, with frames that change with rarity. Legendary and Mythic frames are faction "
                 "specific (Humanum ornate).",
                 "Your Leader is a living card in the deckbuilder: click to see it move and hear its strike.",
                 "Keyword help in every card viewer; hover AP for what it means; a full glossary.",
             ])),

    *section("Board and look",
             *bullets([
                 "Painted tiles that tessellate, crisp 2D tiles with heights, and a 3D board test (toggle in View).",
                 "The board sits sunken into an ancient stone tablet, in 2D and 3D, with cracked unused tiles and the six faction runes.",
                 "Stone menus and panels, faction title screen, match start and end screens.",
             ])),

    *section("Play modes, bot and online",
             *bullets([
                 "<b>Co-op 2 v 2</b> and a <b>6-player</b> free-for-all on a bigger board. Spectators, replays, emotes, turn timer.",
                 "<b>Bot:</b> the Planner bot plays smarter and finishes Leaders; Brutal difficulty, visible bot intents "
                 "(red arrows, off by default), named opponents, random opponent button.",
                 "Puzzles, settings, music, tips, full screen from the main screen, accessibility options, phone layout.",
                 "Online moves are about 6 times smaller and redraws much faster; the server is in Frankfurt for European players.",
             ])),

    *section("Rules and balance",
             table([
                 ("X spells", "You choose X, since Mana can carry over."),
                 ("Seraphine", "Heals herself when she meets the requirement."),
                 ("Holyfire", "Fires on a Grace overheal."),
                 ("Mana Wells", "Always on Plains (never Water). In co-op, allies share the Well."),
                 ("Militia", "Have Haste."),
                 ("Heartland", "Fairer starting ground."),
             ], [30 * mm, usable - 30 * mm])),

    Spacer(1, 3 * mm),
    Paragraph("Rules tests: 124 of 124 pass. v0.186.5 to v0.186.9 are ready but not yet deployed to corngame.dev. "
              "Full details are in CHANGELOG.md.", small),
]

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=15 * mm,
                      title="The Corn Game: Update notes v0.158.7 to v0.186.9", author="The Corn Game")
frame_first = Frame(MARGIN, 15 * mm, usable, H - MARGIN - 15 * mm, id="f1", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
frame_later = Frame(MARGIN, 15 * mm, usable, H - 15 * mm - 15 * mm, id="f2", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate("first", [frame_first], onPage=first_page, autoNextPageTemplate="later"),
                      PageTemplate("later", [frame_later], onPage=later_page)])
doc.build(story)
print("wrote", OUT)
