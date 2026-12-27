"""Patch notes PDF, v0.198.0. Needs reportlab and Pillow: python tools/patch_notes_pdf_v0198.py . docs/patch_notes_v0.198.0.pdf"""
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
COVER = ART / "dwarves/dwarf_the_one_we_dug_around.png"
def cover_band():
    """The One We Dug Around across the top, with the dark fade baked in, as one JPEG."""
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
    shadowed("Patch notes: v0.198.0", "Helvetica-Bold", 15, H - BAND + 21.5 * mm, GOLD_LIGHT)
    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#eadfbf"))
    c.drawString(MARGIN, H - BAND + 14.5 * mm, "27 December 2026  |  new on corngame.dev: v0.195.0 to v0.198.0")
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
    c.drawString(MARGIN, H - 6 * mm, "The Corn Game  |  Patch notes v0.198.0")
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
    highlight("A seventh faction: the Dwarves",
              "Plate armour, Mountains and grudges. Three Leaders, 54 cards and a ready-made deck for each Leader.",
              ART / "leaders/dwarf_motsognir.webp"),
    highlight("Dragons under the halls",
              "Four huge Units that arrive asleep. Wake them early, then breathe fire over three tiles.",
              ART / "dwarves/dwarf_the_bellmouth.webp"),
    highlight("165 new cards for the other six",
              "Humanum, Nereids, Elphin, Daemons, Sylphs and Duneborn now have 90 cards each, with 20 new abilities.",
              ART / "leaders/dune_sehkara.webp"),
    highlight("A much stronger bot",
              "The Strategist plans whole turns, looks for your best reply and goes for your Leader. It is the new standard opponent.",
              ART / "harvest/hr_boss_mother.webp"),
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


leaders = people([
    ("Motsognir, Forged Glory", "Attack 2, Health 12, Move 2",
     "His Units add their Plate to their Attack, and gain 1 AP when their Plate breaks. He turns Constructs into Armouries that "
     "plate everyone nearby again each turn. His deck has all eight dragon cards.", ART / "leaders/dwarf_motsognir.webp"),
    ("Magda, Castellan Creator", "Attack 2, Health 12, Move 2",
     "Her Units climb Mountains and get +2/+2 up there. Once a turn she raises a Watchtower (+3 Range, and anyone can climb it) "
     "or flattens a tile for 3 damage to each enemy on it and around it.", ART / "leaders/dwarf_magda.webp"),
    ("Skidbladnir, Hero's Blessing", "Attack 1, Health 15, Move 0",
     "A living suit of armour that one of your Units wears, for +2/+2, Plate, Haste, Double Strike and Cleave. When the wearer "
     "dies he passes to the next Unit. Collect 15 Legend Tokens and you win.", ART / "leaders/dwarf_skidbladnir.webp"),
], 3, 0.8)

dragons = people([
    ("Cellar Drake", "3 Mana, 4/4, sleeps 1 turn", "The small one: up and fighting early.", ART / "dwarves/dwarf_cellar_drake.webp"),
    ("The Bellmouth", "5 Mana, 5/7, sleeps 2 turns", "Breath for 3 damage.", ART / "dwarves/dwarf_the_bellmouth.webp"),
    ("Sleeper Under the Ninth Stair", "6 Mana, 6/8, sleeps 2 turns", "Waking up deals 3 damage to each enemy next to it.", ART / "dwarves/dwarf_ninth_stair_sleeper.webp"),
    ("The One We Dug Around", "7 Mana, 7/10, sleeps 3 turns", "Legendary. Breath for 4 damage.", ART / "dwarves/dwarf_the_one_we_dug_around.webp"),
], 4, 0.95)

story = [
    Spacer(1, BAND - MARGIN + 4 * mm),
    Paragraph("Highlights", h2),
    hl_table,

    KeepTogether(section("New faction: the Dwarves",
             Paragraph("Play them in Versus Bot, online, in local matches and in the deckbuilder. They are not in Harvest Run or the "
                       "card packs yet.", body), Spacer(1, 2 * mm), leaders)),
    Spacer(1, 2 * mm),
    *bullets([
        "<b>Plate</b> is armour that wears off. Each hit in combat does that much less damage (it blocks half a hit at most), and every fight costs 2 Plate.",
        "<b>Stonewalk:</b> walks onto Mountains for 1 AP. <b>Double Strike:</b> each attack hits twice.",
        "<b>Smith:</b> plates the Unit next to it each turn. <b>Reckoning:</b> +1 Attack against an enemy that has destroyed one of your Units.",
        "<b>Bequest:</b> when it dies, the nearest friend grows. <b>Heirloom:</b> an Artifact that comes back to your hand.",
    ]),

    KeepTogether(section("Dragons", dragons, Spacer(1, 2 * mm), *bullets([
        "Dragons can also be played on an empty Mountain next to one of your Units, and they walk on Mountains.",
        "They arrive asleep. A sleeping Unit goes dark, shows a \"zzz\" label that counts the turns, and doesn't strike back.",
        "<b>Wake one sooner:</b> give it Plate, or lose another of your Units within 2 tiles of it.",
        "<b>Breath:</b> pick a direction, see who gets hit and who dies, then confirm. It costs 1 AP and replaces the attack.",
        "Four more cards look after them: Debt-Bearer, Keeper of the Long Sleep, Bang the Pots and It Turns Over in Its Sleep.",
    ]))),

    KeepTogether(section("New cards for every other faction",
             table([
                 ("Humanum", "21", "<b>Banner:</b> Units next to it have +1 Attack. <b>Pike:</b> hurts enemies that move next to it. "
                                   "<b>Last Rites:</b> heals your Leader when a friend dies nearby."),
                 ("Nereids", "22", "<b>Breaker:</b> pushes enemies back from the water. <b>Wake:</b> leaves Flood behind it. "
                                   "<b>Drown:</b> hurts enemies standing in water next to it."),
                 ("Elphin", "28", "<b>Wildstrike:</b> +1 Attack in Forest. <b>Trailbloom:</b> leaves Forest behind it. <b>Festering:</b> "
                                  "hits Poisoned enemies harder. <b>Saproot:</b> leaves a Sapling when it dies."),
                 ("Daemons", "27", "<b>Cinderwake:</b> leaves fire behind it. <b>Blood Price:</b> strong, but it hurts your Leader. "
                                   "<b>Rampage:</b> a kill lets it attack again. <b>Firefed:</b> +1 Attack on Flame."),
                 ("Sylphs", "37", "<b>Slipstream:</b> leaves a free path for friends. <b>Dive:</b> +1 Attack after flying 2 tiles. "
                                  "<b>Thermal:</b> more AP near Mountains. <b>Charged:</b> +1 Attack for each Spell you cast."),
                 ("Duneborn", "30", "<b>Nest:</b> hatches Scarabs on Sand. <b>Entombed:</b> rises again if it dies on Sand."),
             ], [24 * mm, 17 * mm, usable - 41 * mm], ("Faction", "New cards", "New abilities")),
             Spacer(1, 1.5 * mm),
             Paragraph("Humanum and Daemons also share <b>Retinue</b>: a Unit that brings friends with it. All the new cards have their own painting.", small))),

    KeepTogether(section("The Strategist, your new opponent",
             *bullets([
                 "It is now the standard opponent in <b>Versus Bot</b>. If yours was still set to Normal, it changes to Strategist once. The old "
                 "levels are still in the menu.",
                 "It plans a whole turn at a time, checks your best answer before it settles, protects its own Leader, and looks "
                 "for a way to kill yours every turn.",
                 "It never sees your hand or your hidden Glass Traps.",
                 "<b>Harvest Run</b> enemies use it too, and they know what each fight is about: hold the ground, chase the Caravan, guard the "
                 "Shrine. Higher difficulty gives it more time to think. Easy keeps the old, gentle bot.",
             ]))),

    KeepTogether(section("Leader changes",
             table([
                 ("Emperor Darius", "Muster costs 1 AP for each Unit, twice a turn at most. It used to take all his AP."),
                 ("Seraphine", "Grace can grow the same Unit twice at most. The Shield it gives has no limit."),
                 ("Thalassa", "Heals 2 (was 1) at the start of her turn on Water or Flood."),
                 ("Oakheart", "Rootcall reaches any empty Forest within 2 tiles (was only next to him)."),
                 ("Voltaris, Zephyra", "Health 11 (was 13)."),
                 ("Sehkara", "She can start on Sand. Her extra Heads attack for no AP, and each new Head gives +1 maximum Health and heals 2. "
                             "New starter deck."),
             ], [36 * mm, usable - 36 * mm], ("Leader", "Change")))),

    KeepTogether(section("Fixes and smaller changes",
             *bullets([
                 "<b>Immolate</b> now also sets the Unit's tile and the tiles next to it on fire.",
                 "<b>Harvest Mother:</b> her last scene waits for your click, so you can read the story.",
                 "<b>End of a Harvest Run:</b> nothing covers the results any more.",
                 "<b>Deck preview:</b> click a Leader to see their Attack, Health and AP.",
             ]))),

    KeepTogether(section("Already live since the last patch notes (v0.186.10 to v0.192.0)",
             *bullets([
                 "<b>Harvest Packs:</b> earn packs, tear them open and build a collection.",
                 "<b>Harvest Run:</b> Elite rules, Mask Heat 0 to 6, patron quests, people you meet on the road, spreading blight, and "
                 "each boss has its own music.",
                 "<b>Moving pictures:</b> animated clips for the 12 older Leaders and 23 Legendary cards.",
                 "<b>Glass Traps</b> for the Duneborn: Glass hidden in the Sand that holds an enemy and makes it easier to hurt.",
                 "A shorter Match Setup, more turn timer lengths and a warning bell.",
             ]))),

    Spacer(1, 3 * mm),
    Paragraph("The Dwarves are brand new and their balance will be watched closely, Skidbladnir's first of all.", small),
]

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=15 * mm,
                      title="The Corn Game: Patch notes v0.198.0", author="The Corn Game")
frame_first = Frame(MARGIN, 15 * mm, usable, H - MARGIN - 15 * mm, id="f1", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
frame_later = Frame(MARGIN, 15 * mm, usable, H - 15 * mm - 15 * mm, id="f2", leftPadding=0, rightPadding=0,
                    topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate("first", [frame_first], onPage=first_page, autoNextPageTemplate="later"),
                      PageTemplate("later", [frame_later], onPage=later_page)])
doc.build(story)
print("wrote", OUT)
