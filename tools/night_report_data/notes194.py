# Words of the night report. text194.py runs this; what the games say is filled in after they end (see DATA below).
exec(open(HERE / "notes_static.py").read())
exec(open(HERE / "notes_data.py").read())  # SUBTITLE, SHORT, ASK, DECKS, CARDS, BALANCE, BOT, HARVEST

NINETY = [
    ("h2", "90 cards for every faction"),
    "Each faction needed a different number, 157 in all. They are all made: rules, art, rarity, tooltips and tests.",
    ("chart", "pool"),
    ("small", "Cards you can put in a deck. Tokens such as Saplings and Scarabs are not counted."),
    "<b>How I kept them in character.</b> I read every faction's cards first and wrote down how it wins. Every new card then had to help that plan or fill a gap in it: "
    "a cheap Unit where the early turns were thin, an answer where the faction had none. Each faction also got new abilities of its own, and its sixth Legendary or later.",
    ("h3", "New abilities, by faction"),
    ("table", dict(w=[24, 25, 125], rows=[
        ["Faction", "Ability", "What it does"],
        ["Humanum", "Banner", "Your Units next to it have +1 Attack"],
        ["", "Pike (X)", "An enemy that moves next to it takes X damage"],
        ["", "Last Rites (X)", "When another of your Units dies within 2 of it, heal your Leader X"],
        ["Nereids", "Wake", "When it moves, the tile it left becomes Flood"],
        ["", "Breaker", "While it stands on Water or Flood, its attacks also Push 1"],
        ["", "Drown (X)", "At the end of your turn, enemies next to it on Water or Flood take X damage"],
        ["Elphin", "Trailbloom", "When it moves, the tile it left becomes Forest"],
        ["", "Wildstrike", "+1 Attack while in Forest"],
        ["", "Festering", "Its attacks deal 1 more damage to Poisoned enemies"],
        ["", "Saproot", "When it dies, a Sapling (1/2, Taunt) grows on its tile"],
        ["Daemons", "Blood Price (X)", "When played, your Leader takes X damage"],
        ["", "Rampage", "When its attack destroys a Unit, it can attack again (once a turn)"],
        ["", "Cinderwake", "When it moves, the tile it left is set aflame"],
        ["", "Firefed", "+1 Attack while on Flame"],
        ["Sylphs", "Slipstream", "When it moves, it leaves a Tailwind: a free step for your other Units"],
        ["", "Dive", "+1 Attack while it is 2 or more tiles from where it began your turn"],
        ["", "Thermal", "Starting your turn on or next to a Mountain gives it 1 more AP"],
        ["", "Charged", "+1 Attack this turn whenever you cast a Spell"],
        ["Duneborn", "Nest", "On Sand, a Scarab crawls out each turn while you have fewer than 2"],
        ["", "Entombed", "The first time it dies on Sand, it rises next turn with half its Health"]])),
]

FACTIONS_AHEAD = [
    ("page", 1),
    ("h2", "Dwarves and Dragons"),
    "Both can work, but not in the same way. <b>I would build Dwarves as the seventh faction and bring Dragons in first as a Harvest Run boss.</b> Nothing here is built; the names and pictures are sketches.",
    ("pictures", dict(w=28, items=[("concept_dwarf_builder.png", "Dwarves: a builder"), ("concept_dwarf_reckoner.png", "Dwarves: a keeper of Grudges"), ("concept_dragon_hoard.png", "Dragons: the hoarder"), ("concept_dragon_servant.png", "Dragons: a servant with tribute")])),
    ("h3", "Dwarves: we build, and we remember"),
    "Everyone else moves over the land. Dwarves put things on it and stay there. No faction has buildings, cares about Mana Wells or has gear that outlives its bearer, so all three are free.",
    ("table", dict(w=[28, 146], rows=[
        ["Ability", "What it does"],
        ["Work", "A building. It can't move and can be attacked. You build it next to any of your Units. It crumbles by 1 Health a turn"],
        ["Deep Gate", "A Work. A Unit on one Gate can step to another of your Gates for 1 AP"],
        ["Delve", "Enters a Mountain and leaves a Hall: a road for Dwarves, still a wall for everyone else"],
        ["Braced", "If it didn't move last turn, each hit on it does 1 less damage"],
        ["Grudge", "+1 Attack against an enemy that has destroyed one of your Units"],
        ["Heirloom", "An Artifact that returns to your hand when its bearer dies"],
        ["Mana Miner", "Standing on a Mana Well gives 1 more Mana"]])),
    "<b>How they win:</b> the front creeps forward one building at a time. <b>Good against</b> Humanum and Daemons, who must walk through the walls. <b>Weak against</b> Sylphs, who fly over them, and Elphin, whose bows outrange a slow line.",
    "<b>The danger is slow games.</b> A wall faction could stop anyone reaching a Leader. That is why Works crumble: a wall buys two or three turns, never the whole game.",
    ("h3", "Dragons: few, huge, and everything is theirs"),
    "Small servants hold the line and carry tribute while you save up. Then one dragon lands, and the board is about it.",
    ("table", dict(w=[28, 146], rows=[
        ["Ability", "What it does"],
        ["Hoard", "Up to 2 unspent Mana a turn is kept (5 at most). Only Dragons can be paid for with it"],
        ["Ages", "Starts as a Wyrmling; after 3 of your turns it grows into its next form"],
        ["Breath", "Instead of attacking, hits the 3 tiles in front of it"],
        ["Dread", "Enemy Units that cost 2 or less can't attack it while another target is in reach"],
        ["Tribute", "When this servant dies, 1 Mana goes into your Hoard"]])),
    "<b>The danger is overlap.</b> Fire belongs to the Daemons and 42 of 56 Sylph Units fly, so these dragons walk, hoard and breathe in a cone. Games would also swing on one card: lose the first dragon and the turn that paid for it is gone.",
    ("h3", "What I would do"),
    ("list", ["<b>Try 12 Dwarf cards before 90:</b> 4 Works, 5 Units, 2 Artifacts and 1 Leader. If games against them don't run longer than today's, build the rest.",
              "<b>Make one dragon boss</b> with a Hoard, Breath and Ages. It proves the idea for the price of one fight, and Dwarves with a Grudge are its natural enemy.",
              "<b>Expect the bot to need the most work:</b> it would have to learn where to build."]),
]
WHERE = [
    ("h3", "Where everything is"),
    ("list", ["<b>Cards, art, Sehkara and this report:</b> branch <b>cards/sehkara</b>, on this Mac only.",
              "<b>The new bot and the Harvest Run goals:</b> branch <b>bot/strategist</b>, on this Mac only.",
              "<b>The live game has not changed.</b> Nothing was pushed or deployed, and the 12 starter decks and the default bot are the same as yesterday.",
              "The full Dwarves and Dragons paper is docs/new_factions_dwarves_dragons.md. The faction identities and the ability table are up to date in docs too."]),
]
START = SHORT + WHERE + [("page", 1)] + SEHKARA_PAGE + [("page", 1)] + NINETY
END = DECKS + CARDS + BALANCE + BOT + HARVEST + FACTIONS_AHEAD
