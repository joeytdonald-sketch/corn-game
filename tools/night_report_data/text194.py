# The words and charts of the night report. Numbers come from the read-outs next to this file.
import json
from pathlib import Path
HERE = Path(__file__).parent
R = lambda n: json.load(open(HERE / n)) if (HERE / n).exists() else None
OLD, NEW, HR = R("practice1.read.json"), R("round194.read.json"), R("harvest.read.json")
NOTES = dict(HERE=HERE, OLD=OLD, NEW=NEW, HR=HR)
exec(open(HERE / "notes194.py").read(), NOTES)
TITLE = ("Night report", "")
SUBTITLE = NOTES["SUBTITLE"]
COVER = ["humanum_praetorian", "elphin_greenway_stag", "nereid_drowned_matriarch"]
NAME = dict(humanum_darius="Darius", humanum_seraphine="Seraphine", nereid_leader="Thalassa", nereid_ondine="Ondine", elphin_nyxa="Nyxa", elphin_oakheart="Oakheart", daemon_karzul="Karzul",
            daemon_malgrith="Malgrith", sylph_zephyra="Zephyra", sylph_voltaris="Voltaris", dune_sehkara="Sehkara", dune_yusef="Yusef")
FAC = [("humanum", "Humanum"), ("nereid", "Nereids"), ("elphin", "Elphin"), ("daemon", "Daemons"), ("sylph", "Sylphs"), ("dune", "Duneborn")]
HAD = dict(Humanum=69, Nereids=68, Elphin=62, Daemons=63, Sylphs=53, Duneborn=68)


def story(x):
    P, S, table, bullets, gallery, Draw, text, bar, key = (x[k] for k in ("P", "Spacer", "table", "bullets", "gallery", "Draw", "text", "bar", "key"))
    h2, h3, small, body, mm, FW, C = x["h2"], x["h3"], x["small"], x["body"], x["mm"], x["FW"], x["C"]
    INK, SOFT, GOLD, BLUE, GREY, CARD, LINE = (x[k] for k in ("INK", "SOFT", "GOLD", "BLUE", "GREY", "CARD", "LINE"))
    PB, KT = x["PageBreak"], x["KeepTogether"]
    out = [S(1, x["BAND"])]

    def words(items):
        for i, t in enumerate(items):
            if isinstance(t, tuple):
                kind, v = t
                if kind in ("h2", "h3"):  # a heading never stands alone at the foot of a page
                    out.append(x["CondPageBreak"]((78 if any(isinstance(n, tuple) and n[0] == "chart" for n in items[i + 1:i + 2]) else 22) * mm))
                if kind == "h2": out.append(P(v, h2))
                elif kind == "h3": out.append(P(v, h3))
                elif kind == "small": out.extend([S(1, 3), P(v, small), S(1, 6)])
                elif kind == "list": out.extend(bullets(v))
                elif kind == "table": out.extend([S(1, 3), table(v["rows"], [w * mm for w in v["w"]]), S(1, 3)])
                elif kind == "page": out.append(PB())
                elif kind == "chart": out.extend([S(1, 4), charts[v](), S(1, 4)])
                elif kind == "cards":
                    out.append(gallery(v))
                elif kind == "pictures":
                    w = v.get("w", 38) * mm; cells = [[x["picture"](Path(HERE) / f, w, 420) if (Path(HERE) / f).exists() else "" for f, _ in v["items"]], [P(c, small) for _, c in v["items"]]]
                    t2 = x["Table"](cells, colWidths=[w + 5 * mm] * len(v["items"]), hAlign="LEFT"); t2.setStyle(x["TableStyle"]([("LEFTPADDING", (0, 0), (-1, -1), 0), ("VALIGN", (0, 0), (-1, -1), "TOP")])); out.append(t2)
            else: out.extend([P(t, body), S(1, 4)])

    # ---- charts ----
    def pool():
        def draw(c, w, h):
            key(c, 34 * mm, h - 8, [(GREY, "had"), (GOLD, "new tonight")])
            for i, f in enumerate(x["FACTIONS"]):
                y = h - 26 - i * 17; sc = (w - 60 * mm) / 90; a = HAD[f] * sc
                text(c, 31 * mm, y + 2.5, f, 9, INK, align="r"); c.setFillColor(GREY); c.rect(34 * mm, y, a, 10, stroke=0, fill=1); bar(c, 34 * mm + a + 1.5, y, (90 - HAD[f]) * sc - 1.5, 10, GOLD)
                text(c, 34 * mm + 90 * sc + 5, y + 2.5, f"{HAD[f]} + {90 - HAD[f]} = 90", 8.5)
        return Draw(FW, 26 + 6 * 17, draw)

    def sehkara():
        rows = NOTES["SEHKARA"]
        def draw(c, w, h):
            x0, sc = 72 * mm, (w - 112 * mm) / 100
            bx = x0 + 45 * sc; c.setFillColor(CARD); c.rect(bx, 12, 5 * sc, h - 24, stroke=0, fill=1); text(c, bx + 2.5 * sc, h - 9, "target 45 to 50%", 7.5, SOFT, align="c")
            for i, (n, s, r) in enumerate(rows):
                y = h - 30 - i * 17; text(c, x0 - 5, y + 2.5, n, 8.8, align="r"); bar(c, x0, y, max(1.5, s * sc), 10, GOLD); text(c, x0 + max(1.5, s * sc) + 5, y + 2.5, f"{s}%", 9, bold=True); text(c, w, y + 2.5, r, 8, SOFT, align="r")
            c.setStrokeColor(LINE); c.line(x0, 10, x0, h - 14)
        return Draw(FW, 30 + len(rows) * 17, draw)

    def leaders():
        ls = sorted(NEW["leaders"], key=lambda l: -NEW["leaders"][l]["score"])
        def draw(c, w, h):
            x0, x1 = 30 * mm, w - 38 * mm; sc = (x1 - x0) / 100
            key(c, x0, h - 8, [(GREY, "old deck"), (BLUE, "new deck and cards (line: could be off by this much)")])
            for v in (0, 25, 50, 75, 100):
                c.setStrokeColor(GOLD if v == 50 else LINE); c.setLineWidth(.8 if v == 50 else .4); c.line(x0 + v * sc, 14, x0 + v * sc, h - 18); text(c, x0 + v * sc, 4, f"{v}%", 7.5, SOFT, align="c")
            for i, l in enumerate(ls):
                y = h - 30 - i * 16.5; n, o = NEW["leaders"][l], OLD["leaders"][l]; a, b = 100 * o["score"], 100 * n["score"]
                text(c, x0 - 6, y - 3, NAME[l], 9, align="r"); c.setStrokeColor(BLUE); c.setLineWidth(1.2); c.line(x0 + max(0, b - 100 * n["pm"]) * sc, y, x0 + min(100, b + 100 * n["pm"]) * sc, y)
                for v, col, r in ((a, GREY, 3.6), (b, BLUE, 4.2)): c.setFillColor(col); c.setStrokeColor(C("#fbf7ee")); c.setLineWidth(1); c.circle(x0 + v * sc, y, r, stroke=1, fill=1)
                text(c, w, y - 3, f"{a:.0f}% to {b:.0f}%  ({b - a:+.0f})", 8.6, align="r")
        return Draw(FW, 36 + len(ls) * 16.5, draw)

    def heat(d):
        def go():
            def draw(c, w, h):
                x0, cw, ch = 26 * mm, 23 * mm, 19
                for j, (_, n) in enumerate(FAC): text(c, x0 + (j + .5) * cw, h - 10, n, 8.4, SOFT, align="c")
                for i, (a, n) in enumerate(FAC):
                    y = h - 34 - i * (ch + 2); text(c, x0 - 6, y + 6, n, 9, align="r")
                    for j, (b, _) in enumerate(FAC):
                        X = x0 + j * cw
                        if a == b: c.setFillColor(CARD); c.rect(X, y, cw - 2, ch, stroke=0, fill=1); continue
                        s, k = d["fac"][a + "|" + b]; v = 100 * s / k; t = max(-1, min(1, (v - 50) / 40)); base = (0xea, 0xe4, 0xd6); pole = (0x2a, 0x6f, 0xbb) if t > 0 else (0xc4, 0x5a, 0x2b); q = abs(t)
                        rgb = [round(m + (p - m) * q) for m, p in zip(base, pole)]; c.setFillColor(C("#%02x%02x%02x" % tuple(rgb))); c.rect(X, y, cw - 2, ch, stroke=0, fill=1)
                        text(c, X + cw / 2 - 1, y + 6, f"{v:.0f}%", 9.2, C("#ffffff") if q > .62 else INK, bold=True, align="c")
            return Draw(FW, 36 + 6 * 21 - 2, draw)
        return go

    def harvest():
        G = [("rout", "Skirmish"), ("heartland", "Hold the Heartland"), ("seize", "Seize"), ("hunt", "Hunt"), ("escort", "Escort"), ("breach", "Breach"), ("elite", "Elite"), ("boss", "Boss")]
        A = [("normal", "today's bot"), ("normal+goals", "today's bot, knows the goal"), ("strategist", "new bot"), ("strategist+goals", "new bot, knows the goal")]
        rows = [["Fight"] + [n for _, n in A]]
        for g, n in G: rows.append([n] + [(lambda v: f"{100 * v[0] / v[1]:.0f}%" if v and v[1] else "-")(HR["cells"].get(g + "|" + a)) for a, _ in A])
        rows.append(["<b>All fights</b>"] + [f"<b>{100 * HR['arms'][a][0] / HR['arms'][a][1]:.0f}%</b>" for a, _ in A])
        return table(rows, [42 * mm] + [34 * mm] * 4)
    charts = dict(pool=pool, sehkara=sehkara, leaders=leaders, heat_new=heat(NEW) if NEW else None, heat_old=heat(OLD) if OLD else None, harvest=harvest)
    words(NOTES["START"])
    for f in x["FACTIONS"]:
        ids = [c["id"] for c in x["D"]["cards"] if c["faction"] == f and not c["token"]]
        out.append(PB() if f == x["FACTIONS"][0] else x["CondPageBreak"](95 * mm)); out.append(S(1, 6)); out.append(P(f"{f}: {len(ids)} new cards", h2)); out.append(P(NOTES["FACTION"][f], body)); out.append(S(1, 4)); out.append(gallery(ids))
    out.append(PB()); words(NOTES["END"])
    return out
