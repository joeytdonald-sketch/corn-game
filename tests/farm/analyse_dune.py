# usage: python3 tests/farm/analyse_dune.py [out dir]  - the v0.192 Duneborn test: each Duneborn Leader against each
# other Leader, 2 games going first and 2 going second. Only a Leader kill is a win; round 40 is a draw.
import json, glob, sys, collections, math
out = sys.argv[1] if len(sys.argv) > 1 else "tests/farm/out"
G = {}
for f in glob.glob(f"{out}/dune_result_w*.json"):
    for g in json.load(open(f))["games"]: G[g["i"]] = g
G = sorted(G.values(), key=lambda g: g["i"])
name = lambda l: l.split("_", 1)[1]
def side(g):  # (duneborn leader, opponent, seat of the duneborn)
    return (g["p1"], g["p2"], "P1") if g["p1"].startswith("dune_") else (g["p2"], g["p1"], "P2")
def res(g, seat):
    if g["ending"] != "leader": return "D"
    return "W" if g["winner"] == seat else "L"
print(f"{len(G)} of 80 games; {sum(g['ending']=='leader' for g in G)} ended in a Leader kill; bot errors {sum(1 for g in G if g.get('errors'))}")
def line(tag, rs):
    w, l, d = rs.count("W"), rs.count("L"), rs.count("D"); n = len(rs)
    s = (w + d / 2) / max(1, n); e = 1.96 * math.sqrt(s * (1 - s) / max(1, n))
    return f"  {tag:24s} {n:3d} games  won {w:2d}  lost {l:2d}  drawn {d:2d}   score {100*s:4.0f}% (±{100*e:.0f})"
for d in ("dune_sehkara", "dune_yusef"):
    rs = [res(g, side(g)[2]) for g in G if side(g)[0] == d]
    print(line(name(d), rs))
    for seat, lab in (("P1", "going first"), ("P2", "going second")):
        print(line(f"  {lab}", [res(g, seat) for g in G if side(g)[0] == d and side(g)[2] == seat]))
print(line("Duneborn overall", [res(g, side(g)[2]) for g in G]))
print("Matchups (Duneborn Leader vs opponent: W-L-D):")
M = collections.defaultdict(list)
for g in G: d, o, seat = side(g); M[(d, o)].append(res(g, seat))
opps = sorted({side(g)[1] for g in G})
for d in ("dune_sehkara", "dune_yusef"):
    print(f"  {name(d):9s} " + "  ".join(f"{name(o)[:8]} {''.join(M[(d, o)]) or '-'}" for o in opps))
fx = collections.defaultdict(lambda: collections.Counter())
for g in G:
    d = side(g)[0]
    for k, v in (g.get("fx") or {}).items(): fx[d][k] += v
for d, c in fx.items(): n = sum(1 for g in G if side(g)[0] == d); print(f"  {name(d)} per game: " + ", ".join(f"{k} {v/max(1,n):.1f}" for k, v in c.items()))
kills = [g for g in G if g["ending"] == "leader"]
if kills: print(f"Kill games last {sum(g['turns'] for g in kills)/len(kills):.1f} rounds; first player wins {sum(g['winner']=='P1' for g in kills)} of {len(kills)} kills")
