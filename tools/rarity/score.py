import json, re, sys
c = json.load(open(sys.argv[1]))
BIG = re.compile(r"\b(once|Eclipse|Saga|Chapter|each turn|whenever|all enemy|all your|every|instead|double|Legendary)\b", re.I)
def score(x):
    s = x['cost'] * 1.0
    t = x['text'] or ''
    s += min(len(t), 260) / 45
    s += 1.2 * len(BIG.findall(t))
    kw = x['kw'] if isinstance(x['kw'], dict) else {}
    s += 0.35 * len(kw)
    if x['saga']: s += 6
    if x['t'] == 'Artifact' and x['cost'] >= 4: s += 1
    # names that read as one of a kind
    if re.search(r"\b(the|of|King|Queen|Saint|Elder|Ancient|Old God|Excalibur|Tyrant|Colossus|Broodmother|Leviathan|Avatar|Herald|Champion|Commander|Grand|Archon|Matriarch)\b", x['name']): s += 1.2
    return round(s, 2)
for x in c: x['score'] = score(x); x['starter'] = any(k.endswith('_starter') for k in x['use']); x['decks'] = sum(1 for k in x['use'] if k.startswith('leader_'))
json.dump(c, open(sys.argv[2], 'w'))
for f in ["Humanum","Nereids","Elphin","Daemons","Sylphs","Duneborn"]:
    xs = sorted([x for x in c if x['f']==f], key=lambda x: -x['score'])
    print(f"\n## {f} ({len(xs)})")
    for x in xs[:24]:
        print(f"{x['score']:5} {'S' if x['starter'] else ' '} {x['cost']} {x['t'][0]} {x['name']} :: {x['text'][:110]}")
