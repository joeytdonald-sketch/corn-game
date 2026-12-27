"""Night report PDF (27 Dec 2026): Sehkara, 90 cards per faction, all-decks test, Harvest Run, logs, new factions.
    tools/.venv/bin/python tools/night_report_pdf_2026_12_27.py <data folder> <out.pdf>
The data folder holds cards194.json, text194.py (the words), and the read-outs of the night's games."""
import io, json, math, sys, importlib.util
from pathlib import Path
from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (BaseDocTemplate, Flowable, Frame, Image as RLImage, KeepTogether, PageTemplate, Paragraph,
                                Spacer, Table, TableStyle, PageBreak, CondPageBreak)
REPO = Path(__file__).resolve().parent.parent
DATA, OUT = Path(sys.argv[1]), sys.argv[2]
ART = REPO / "assets" / "art"
C = colors.HexColor
INK, SOFT, GOLD, NIGHT, PAPER, CARD, LINE = C("#2b2116"), C("#6b5a44"), C("#9a6b12"), C("#14100a"), C("#fbf7ee"), C("#f3ead6"), C("#dccba6")
BLUE, GREY = C("#2a6fbb"), C("#b9ab90")
W, H = A4
M = 16 * mm
FW = W - 2 * M
st = lambda name, **k: ParagraphStyle(name, **{**dict(fontName="Helvetica", fontSize=9.4, leading=12.8, textColor=INK), **k})
body, small = st("body"), st("small", fontSize=8, leading=10.2, textColor=SOFT)
h2 = st("h2", fontName="Helvetica-Bold", fontSize=15, leading=18, textColor=GOLD, spaceBefore=4, spaceAfter=4)
h3 = st("h3", fontName="Helvetica-Bold", fontSize=10.8, leading=13.4, spaceBefore=8, spaceAfter=3)
bullet = st("bullet", leftIndent=11, bulletIndent=1, spaceAfter=2.2)
cell, cell_b = st("cell", fontSize=8.5, leading=10.6), st("cellb", fontSize=8.5, leading=10.6, fontName="Helvetica-Bold")
cname, cstat, ctext = st("cn", fontSize=8, leading=9.2, fontName="Helvetica-Bold"), st("cs", fontSize=7, leading=8.4, textColor=SOFT), st("ct", fontSize=7, leading=8.4)
P = lambda t, s=body: Paragraph(t, s)
bullets = lambda items: [Paragraph(t, bullet, bulletText="•") for t in items]
spec = importlib.util.spec_from_file_location("text194", DATA / "text194.py"); T = importlib.util.module_from_spec(spec); spec.loader.exec_module(T)
D = json.load(open(DATA / "cards194.json"))
CARDS = {c["id"]: c for c in D["cards"]}
RAR = {x["id"]: x["rarity"] for x in json.load(open(REPO / "docs/rarity/rarity_draft.json"))}
FOLDER = dict(Humanum="humanum", Nereids="nereids", Elphin="elphin", Daemons="daemons", Sylphs="sylphs", Duneborn="duneborn")
FACTIONS = list(FOLDER)


def table(rows, widths, head=True, style=(), pad=2.6):
    rows = [[P(str(c), cell_b if head and i == 0 else cell) if not hasattr(c, "wrap") else c for c in r] for i, r in enumerate(rows)]
    t = Table(rows, colWidths=widths, repeatRows=1 if head else 0)
    s = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), .4, LINE), ("TOPPADDING", (0, 0), (-1, -1), pad),
         ("BOTTOMPADDING", (0, 0), (-1, -1), pad), ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4)]
    if head: s.append(("BACKGROUND", (0, 0), (-1, 0), CARD))
    t.setStyle(TableStyle(s + list(style)))
    return t


def picture(path, w, px=300):
    im = Image.open(path).convert("RGB"); im.thumbnail((px, px * 2), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "JPEG", quality=80, optimize=True); b.seek(0)
    return RLImage(b, width=w, height=w * im.height / im.width)


def art(cid, w, px=300):
    for ext in ("webp", "png"):
        p = ART / FOLDER[CARDS[cid]["faction"]] / f"{cid}.{ext}"
        if p.exists(): return picture(p, w, px)
    return Blank(w, w * 1.5)


class Blank(Flowable):
    def __init__(self, w, h): super().__init__(); self.width, self.height = w, h
    def wrap(self, *a): return self.width, self.height
    def draw(self):
        c = self.canv; c.setFillColor(CARD); c.rect(0, 0, self.width, self.height, stroke=0, fill=1)
        c.setFillColor(SOFT); c.setFont("Helvetica", 7); c.drawCentredString(self.width / 2, self.height / 2, "picture to come")


class Draw(Flowable):
    """A chart drawn straight on the page: fn(canvas, width, height)."""
    def __init__(self, w, h, fn): super().__init__(); self.width, self.height, self.fn = w, h, fn
    def wrap(self, *a): return self.width, self.height
    def draw(self): self.fn(self.canv, self.width, self.height)


def text(c, x, y, s, size=8.5, color=INK, bold=False, align="l"):
    c.setFillColor(color); c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
    {"l": c.drawString, "r": c.drawRightString, "c": c.drawCentredString}[align](x, y, s)


def bar(c, x, y, w, h, color):
    if w <= 0: return
    c.setFillColor(color); r = min(2, w / 2)
    c.roundRect(x, y, w, h, r, stroke=0, fill=1); c.rect(x, y, max(0, w - r), h, stroke=0, fill=1)


def key(c, x, y, items):
    for color, label in items:
        c.setFillColor(color); c.rect(x, y, 7, 7, stroke=0, fill=1); text(c, x + 10, y, label, 8, SOFT)
        x += 16 + c.stringWidth(label, "Helvetica", 8) + 8


def stats(c):
    bits = [f"{c['cost']} Mana", RAR.get(c["id"], "").capitalize()]
    if c["type"] == "Unit":
        bits.insert(1, f"{c['attack']}/{c['health']}, Move {c['move']}" + (f", Range {c['range']}" if (c["range"] or 1) > 1 else ""))
    else: bits.insert(1, c["type"])
    return " · ".join(b for b in bits if b)


def gallery(ids, cols=4):
    gap = 4 * mm; w = (FW - gap * (cols - 1)) / cols; pic = 17 * mm; rows, row = [], []
    for i in ids:
        c = CARDS[i]
        words = [P(c["name"], cname), P(stats(c), cstat)]
        inner = Table([[art(i, pic, 200), words], [P(c["text"], ctext), ""]], colWidths=[pic + 2 * mm, w - pic - 2 * mm])
        inner.setStyle(TableStyle([("SPAN", (0, 1), (1, 1)), ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                                   ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
        row.append(inner)
        if len(row) == cols: rows.append(row); row = []
    if row: rows.append(row + [""] * (cols - len(row)))
    t = Table(rows, colWidths=[w + gap] * (cols - 1) + [w])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-2, -1), gap), ("RIGHTPADDING", (-1, 0), (-1, -1), 0),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 5), ("LINEBELOW", (0, 0), (-1, -1), .3, LINE)]))
    return t


def page(c, doc):
    c.saveState(); c.setFillColor(PAPER); c.rect(0, 0, W, H, stroke=0, fill=1)
    if doc.page == 1:
        c.setFillColor(NIGHT); c.rect(0, H - 62 * mm, W, 62 * mm, stroke=0, fill=1)
        x = W - M
        for i in reversed(T.COVER):
            p = ART / FOLDER[CARDS[i]["faction"]] / f"{i}.webp"
            if p.exists():
                w = 24 * mm; x -= w; c.drawImage(ImageReader(str(p)), x, H - 52 * mm, w, w * 1.5); x -= 2.5 * mm
        c.setFillColor(colors.white); c.setFont("Helvetica-Bold", 23); c.drawString(M, H - 24 * mm, T.TITLE[0]); c.drawString(M, H - 33 * mm, T.TITLE[1])
        c.setFillColor(C("#f3e7c9")); c.setFont("Helvetica", 10)
        for k, line in enumerate(T.SUBTITLE): c.drawString(M, H - (42 + 5 * k) * mm, line)
    c.setFillColor(SOFT); c.setFont("Helvetica", 7.6); c.drawString(M, 9 * mm, "The Corn Game · night report, 27 December 2026"); c.drawRightString(W - M, 9 * mm, str(doc.page))
    c.restoreState()


ctx = dict(P=P, Paragraph=Paragraph, Spacer=Spacer, PageBreak=PageBreak, CondPageBreak=CondPageBreak, KeepTogether=KeepTogether, Table=Table, TableStyle=TableStyle, table=table, bullets=bullets, gallery=gallery,
           art=art, picture=picture, Draw=Draw, text=text, bar=bar, key=key, body=body, small=small, h2=h2, h3=h3, cell=cell, cell_b=cell_b, D=D, CARDS=CARDS, RAR=RAR, FACTIONS=FACTIONS,
           FW=FW, mm=mm, C=C, INK=INK, SOFT=SOFT, GOLD=GOLD, BLUE=BLUE, GREY=GREY, CARD=CARD, LINE=LINE, colors=colors, DATA=DATA, json=json, math=math, BAND=62 * mm - 11 * mm)
doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=16 * mm, bottomMargin=15 * mm, title="The Corn Game: night report, 27 December 2026", author="Claude")
doc.addPageTemplates([PageTemplate("p", [Frame(M, 15 * mm, FW, H - 31 * mm, 0, 0, 0, 0)], onPage=page)])
doc.build(T.story(ctx)); print("made", OUT, doc.page, "pages")
