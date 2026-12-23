import json, os, csv, sys
c = json.load(open(sys.argv[1]))
LEG = {"Legion's March","Judgement of Dawn","Excalibur","Grand Paladin",
 "Call of the Old God","Ancient Kraken","Leviathan of the Deep",
 "The World Tree Awakens","Wrath of the Wildwood","Elder Ironbark","Heart of the World Tree",
 "The Burning Pact","Conflagration","Pit Fiend","Elder of the Pyre",
 "Heaven's Wrath","Storm Front","Storm Titan","Thunderbird Matriarch",
 "The Desert Reclaims","Great Sandstorm","Elder Sand Wyrm","Hydra Tyrant"}
FOLD = {"Humanum":"humanum","Nereids":"nereids","Elphin":"elphin","Daemons":"daemons","Sylphs":"sylphs","Duneborn":"duneborn"}
out = []
for f in ["Humanum","Nereids","Elphin","Daemons","Sylphs","Duneborn","Neutral"]:
    xs = sorted([x for x in c if x['f']==f], key=lambda x: -x['score'])
    rest = [x for x in xs if x['name'] not in LEG]
    for x in xs:
        if x['name'] in LEG: r = "legendary"
        else:
            i = rest.index(x)
            nf, nr = round(.16 * len(xs)), round(.30 * len(xs))
            r = "fabled" if i < nf else "renowned" if i < nf + nr else "common"
        if f == "Neutral": r = "common"
        why = []
        if x['saga']: why.append("Saga")
        if "Strain" in (x['text'] or ""): why.append("Strain titan")
        if x['cost'] >= 6: why.append(f"cost {x['cost']}")
        art = f"assets/art/{FOLD.get(f,'')}/{x['id']}.webp"
        out.append({"id":x['id'],"name":x['name'],"faction":f,"type":x['t'],"cost":x['cost'],"rarity":r,"score":x['score'],
                    "starter":x['starter'],"leaderDecks":x['decks'],"text":x['text'],"art":art if os.path.exists(art) else "","why":", ".join(why)})
json.dump(out, open("docs/rarity/rarity_draft.json","w"), indent=1)
with open("docs/rarity/rarity_draft.csv","w",newline="") as fh:
    w = csv.writer(fh); w.writerow(["faction","rarity","name","type","cost","in starter deck","official Leader decks","score","id","text"])
    order = {"legendary":0,"fabled":1,"renowned":2,"common":3}
    for x in sorted(out, key=lambda x:(x['faction'], order[x['rarity']], -x['score'])):
        w.writerow([x['faction'],x['rarity'],x['name'],x['type'],x['cost'],"yes" if x['starter'] else "",x['leaderDecks'],x['score'],x['id'],x['text']])
import collections
t = collections.Counter((x['faction'],x['rarity']) for x in out)
for f in FOLD: print(f, [t[(f,r)] for r in ["legendary","fabled","renowned","common"]])
print("no art:", [x['id'] for x in out if not x['art']])
print("total", len(out), collections.Counter(x['rarity'] for x in out))
for f in FOLD: print(f, "Fabled:", ", ".join(x['name'] for x in out if x['faction']==f and x['rarity']=="fabled"))
