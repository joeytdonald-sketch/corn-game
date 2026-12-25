# usage: python3 tests/farm/analyse_base.py [out dir]  - the Leader-kill baseline: only a Leader kill is a win;
# a game that reaches the round cap is a draw (no points tiebreak).
import json, glob, sys, collections, math
out = sys.argv[1] if len(sys.argv) > 1 else "tests/farm/out"
G = []
for f in glob.glob(f"{out}/base_result_w*.json"): G += json.load(open(f))["games"]
seen = {}; 
for g in G: seen[g["i"]] = g          # a game replayed after a restart counts once
G = list(seen.values())
kills = [g for g in G if g["ending"] == "leader"]
print(f"{len(G)} games, {len(kills)} ended in a Leader kill ({100*len(kills)/max(1,len(G)):.0f}%), bot errors {sum(1 for g in G if g.get('errors'))}")
if kills: print(f"kill games: average {sum(g['turns'] for g in kills)/len(kills):.1f} rounds; capped games: {len(G)-len(kills)}")
fac = lambda l: l.split("_")[0]
L = collections.defaultdict(lambda: [0, 0, 0])   # won by kill, lost by kill, drew
for g in G:
    for seat, me in (("P1", g["p1"]), ("P2", g["p2"])):
        if g["ending"] != "leader": L[me][2] += 1
        elif g["winner"] == seat: L[me][0] += 1
        else: L[me][1] += 1
def row(name, w, l, d):
    n = w + l + d; s = (w + d / 2) / max(1, n); e = 1.96 * math.sqrt(s * (1 - s) / max(1, n))
    dec = w / max(1, w + l)
    return f"  {name:22s} {n:4d} games  kills won {w:3d}  lost {l:3d}  draws {d:3d}   score {100*s:4.0f}% (±{100*e:.0f})   wins of decided games {100*dec:4.0f}%"
print("By Leader (score = win 1, draw ½, loss 0):")
for name, (w, l, d) in sorted(L.items(), key=lambda kv: -(kv[1][0] + kv[1][2] / 2) / max(1, sum(kv[1]))): print(row(name, w, l, d))
F = collections.defaultdict(lambda: [0, 0, 0])
for name, v in L.items():
    for j in range(3): F[fac(name)][j] += v[j]
print("By faction:")
for name, (w, l, d) in sorted(F.items(), key=lambda kv: -(kv[1][0] + kv[1][2] / 2) / max(1, sum(kv[1]))): print(row(name, w, l, d))
M = collections.defaultdict(lambda: [0, 0])
for g in G: M[g["preset"]][0] += 1; M[g["preset"]][1] += g["ending"] == "leader"
print("Kill rate by map: " + ", ".join(f"{k} {100*v[1]/v[0]:.0f}% ({v[0]})" for k, v in sorted(M.items())))
p1 = sum(1 for g in kills if g["winner"] == "P1"); print(f"First player wins {p1} of {len(kills)} kills")
t = [g for g in G if g.get("tRun")]
if t: print(f"time per game {sum(g['tRun'] for g in t)/len(t)/60000:.1f} min, gap between games {sum(g.get('gap',0) for g in t)/len(t)/1000:.0f} s")
