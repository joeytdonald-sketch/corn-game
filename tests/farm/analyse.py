# usage: python3 tests/farm/analyse.py <out dir> <test>
import json, glob, math, sys, collections
out, test = sys.argv[1], sys.argv[2]
games = []
for f in glob.glob(f"{out}/{test}_result_*.json"): games += json.load(open(f))["games"]
def score(g):
    w = g.get("pw")
    return 0.5 if not w else (1.0 if w == g["side"] else 0.0)
me = lambda g: g["p1"] if g["side"] == "P1" else g["p2"]
opp = lambda g: g["p2"] if g["side"] == "P1" else g["p1"]
print(f"{test}: {len(games)} games, bot errors {sum(1 for g in games if g.get('errors'))}")
for on in (0, 1):
    G = [g for g in games if g["on"] == on]
    if G: print(f"  change {'on ' if on else 'off'}: score {100*sum(map(score,G))/len(G):.0f}% ({len(G)}), applied per game {sum(g['applied'] for g in G)/len(G):.1f}")
pairs = collections.defaultdict(dict)
for g in games: pairs[g["i"]][g["on"]] = g
d = [score(p[1]) - score(p[0]) for p in pairs.values() if 0 in p and 1 in p]
if len(d) > 1:
    m = sum(d)/len(d); sd = (sum((x-m)**2 for x in d)/(len(d)-1))**.5; e = 1.96*sd/math.sqrt(len(d))
    print(f"  paired {len(d)}: change {100*m:+.1f} pts (95% range {100*(m-e):+.0f} to {100*(m+e):+.0f}); better {sum(x>0 for x in d)}, same {sum(x==0 for x in d)}, worse {sum(x<0 for x in d)}")
for name, key in (("Leader", me), ("Opponent", lambda g: opp(g).split("_")[0]), ("Map", lambda g: g["preset"])):
    D = collections.defaultdict(list)
    for g in games: D[(g["on"], key(g))].append(score(g))
    P = lambda v: f"{100*sum(v)/len(v):.0f}% ({len(v)})" if v else "-"
    print(f"  {name}: " + " | ".join(f"{k}: {P(D[(0,k)])} -> {P(D[(1,k)])}" for k in sorted({k for _, k in D})))
