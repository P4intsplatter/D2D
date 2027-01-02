# Milestone 7b: Moving Up (plan)

Status: **closed 24 Dec 2026. All three stages are in 2.0-alpha.20, played through by the owner.** Results: `docs/BALANCE.md`.

**GOAL:** the player starts small, and each new wagon opens a new kind of business.

**Done when** a new player has a short, readable market, and buying the next wagon opens goods worth having.

## What the bot found
One game year (12 h) on the 23 Dec 2026 prices. Casual: 8 games; trader: 2 (1 where marked *). Trials in scratch copies.

| Trial | Casual | Trader | Casual buys the Farm Wagon |
|---|---|---|---|
| Today | $12.6k | $88.8k | 2.1 h |
| A. Goods split by size only | $9.1k | $82.6k* | 1.5 h |
| B. Costly goods wait for the Freight Wagon | $1.8k | $5.6k* | 5.7 h (6 of 8 games) |
| **C. Small everyday goods first, costly goods with the Farm Wagon** | $7.8k | $69.2k | 1.6 h |
| C, no wagon levels, today's wagon prices | $14.7k | $113.7k | **0.1 h** |
| C, no levels, wagons cost double | $9.3k | $58.1k | 7.3 h (7 of 8) |
| C, no levels, start with $1,000 | $5.5k | $90.4k | 7.2 h |

One bot hour is a game month, so a wagon at 2 h is bought around the start of March.

1. **Bigger is not better.** Heavy goods are worth the least per pound: a Buckboard of coal is $80, of watches $41,600. If a bigger wagon opened only bigger goods (A), it would open poor ones.
2. **Costly goods are the real reward,** and they cannot come late (B strangles the game).
3. **Dropping levels alone skips the start.** A new player has $2,000 and the Farm Wagon costs $900.
4. **Livestock suits the Buckboard.** The trials above left livestock out, for a Cattle Drive that is now dropped. Added to trial C:

| Livestock opens with | Casual | Trader (1 game) |
|---|---|---|
| Nothing (trial C) | $7.8k | $70.1k |
| **Buckboard** | $10.7k | $94.6k |
| Farm Wagon | $6.7k | $89.0k |
| Freight Wagon | $7.9k | $81.7k |

The gap between the last two and trial C is within the luck of 8 games. The Buckboard's lead held in 16 more casual games: $11.2k against $8.1k with no livestock.

## Stage 1: goods by wagon
Trial C. The reason in the game's world: costly goods need a guard, and the Farm Wagon is the first with a guard's seat.

| Wagon | Opens | Goods |
|---|---|---|
| Buckboard | **Small everyday goods, livestock** | 21: all food, canvas, denim, blankets, picks, shingles, spokes, charcoal, kerosene, whiskey, cartridges; mules, oxen, cattle, horses |
| Farm Wagon | **Costly goods**, timber, planks, coal | 15: silk, watches, guns, medicine, pelts, cigars, gold, silver |
| Freight Wagon | **Ore and heavy pieces** | 6: iron, lead, copper, wire, anvils, melodeons |

- A Buckboard's market in a typical town goes from 28 goods to 16 (13 without livestock). Hidden goods are not greyed out (decided). A place with nothing open is hidden too.
- The rule belongs to the wagon, not the player: a Buckboard keeps its short list after you own a Freight Wagon.
- **Towns adjusted** (`data/specialties.json`): Tucson, Yuma and Carson City made only one good a Buckboard can carry, so they now also make cornmeal, dried beans and draft oxen. (Without livestock it would be eight towns with one, Pueblo among them, and Fort Laramie with none.)
- **Contracts:** a notice for goods the wagon cannot buy, or for more than it can carry at once, stays on the board as "Needs a Farm Wagon", so it advertises the next step. 19 new kinds, posted only where the good is made: in 1860 a beginner finds work on 63% of days in the average town (59% in Denver). Contracts keep their levels.
- **Rumors** favor goods your wagons can buy (4 to 1).
- **No goods are hidden by date.** Barbed wire became plain Wire Spools, which fit 1860. Whether coal waits for the railroads is settled with the railroads.

## Stage 2: wagons bought with money
- Levels no longer gate wagons. Skills keep their levels.
- Prices rose so that the first step is earned: Farm $2,200, Freight $4,000, Conestoga $7,500, Mule Team $12,000, Stagecoach $15,000. The Farm Wagon has to cost more than the $2,000 a player starts with.
- **Targets for the bot:** a casual player buys the Farm Wagon after 2 to 4 h and the Freight Wagon before the year ends. Casual ends the year at $8k to $13k. **Met** for the year's end; the Farm Wagon comes at 3.8 h for a bolder buyer and 6.6 h for the cautious bot.
- Cutting the starting money instead is not advised: $2,000 was chosen because lower amounts left some games stuck (`docs/BALANCE.md`, alpha.11).

## Stage 3: hats (built 24 Dec 2026)
**Goal:** arriving in a town starts with a small choice: whom do I want to impress today?

| Hat | Better at | Worse at | Strength | Price |
|---|---|---|---|---|
| Straw Hat | General Store | Pawnbroker | 5% | $225 |
| 10 Galón Hat | Livestock Lot | nowhere | 10% | $450 |
| Felt Hat | Mine Camp | General Store | 5% | $600 |
| Top Hat | Pawnbroker | Mine Camp | 3% | $1,200 |
| Knit, Raccoon, Railroad | looks only | | | $60, $180, $120 |

The strengths and the art are the owner's (24 Dec 2026), texts are Claude's. The owner tripled all prices on 29 Dec 2026, for hats and clothes alike: they should be hard to come by, so that a player has to choose between a better wagon, a home and the look they want. All of it is in `data/hats.json`. **"10 Galón Hat" is spelled that way on purpose:** galón, Spanish for braid, is one story of where the name comes from. Its id is `10_gallon_hat`.

### How it works
1. **Bought once, worn by any wagon.** Tailor's Togs sells them all, in every town (owner, 27 Dec 2026; before that, each hat was sold in one place of the market). Each wagon keeps the hat it wore last, so a player with six wagons is never asked.
2. **Changed until the first trade.** The first sale or purchase settles the hat until that wagon leaves town. A hat bought after that can be worn from the next town.
3. **Shown in three spots:** above the town's places (tap it to put on another of yours), on the places it changes, and inside such a place.
4. **Not affected:** contracts, the ledger and remembered prices.
5. **A town never pays more than it charges.** (Since 2 Jan 2027 the 95% line holds for everything a town pays, skills included: `PAYS_AT_MOST` in `src/economy.js`.) At Bargaining 10 a town pays 75% and charges 85%, so 10% on both would let you sell cattle back at a profit on the spot. A hat therefore lifts what a town pays to at most 95% of what it charges. Only the 10 Galón Hat at Bargaining 8 and up and the 5% hats at 10 are held back, and only when selling.

### Is it a real choice?
Yes. From every sale and purchase of 16 casual and 4 trader games of one year, before hats: 89% of visits trade in two or more kinds of place, in about 40% two different hats would each help, and the best hat is the same as at the last stop only 41% of the time. Stockpiles have no helpful hat; they are 4 to 8% of the money traded. Results: `docs/BALANCE.md`.

### Next (owner, 27 Dec 2026)
- **Clothes** are built (29 Dec 2026): see below.
- **A Character Profile:** a portrait that shows the hat and the clothes together. Its box is on the Town page. Both base figures are in (29 Dec 2026, `art/player/male.webp` and `female.webp`), listed in `PLAYER_ART` (`src/ui/fmt.js`) and `sw.js`. Male or female is chosen on the Player page (`state.gender`, male by default). She wears trousers, not a dress, because she is a freight trader (owner). Hats and clothes are separate pieces laid over the figure, so any mix works (owner, 29 Dec 2026): each drawn large on a sheet of its own with a clear background, cut for him and for her from the same drawing with `tools/cut_player.py`, which says how. All seven hats are in for him: Knit (put at 401,-6,177 with `--sides 80,104`), Raccoon (402,9,210 with `--sides 80,60`), and with `--tuck` Top (376,-52,216), 10 Galón (339,-47,283), Railroad (363,-9,251), Straw (341,-21,287) and Felt (323,-11,350). She is put at 290,112,486, a little shorter than him, and wears the same hats, all with `--tuck`. For a hat of his at left,top,width, hers is at 489 + 0.93 x (left - 487), 158 + 0.93 x (top - 72), 0.93 x width. On him a hat faces the other way from its picture in the shop, and need not match it exactly; the owner likes that. The hat the wagon's driver has on shows as soon as its piece is in; clothes go on under the hat. The room above the head is for tall hats.
- **Town wealth:** engravings of townspeople, poor to rich, in a box at the top of the Town page, so that a player can dress to match the town. Four are in (29 Dec 2026, `art/folk/`): hard times, ordinary times, booming, and a miner for mining towns under 2,000 people except in hard times (`folkOf` in `src/status.js`). There may be up to ten. The game tells six steps apart today: hard times, ordinary times, three steps between for a home town with gifts, and booming. Ten pictures need a finer measure.
- **The boxes** (`.figure` in `style.css`): the town's is 86 x 128 on screen, with pictures of 256 x 384 on white, the people in the middle. Its color and the words under it go by how the town is doing: "Hard times" #D6C59F, "Prospering" #C2C9B9, "Gilded Age" ("Boomtown" with the miner) #A0B584. The player's is twice as tall as it is wide, 90 x 180; a drawing of 270 x 540 is sharp in it.

### Clothes (29 Dec 2026)
Hats are for trading, clothes for the road. The outfits, strengths and prices (three times Claude's first ones) are the owner's; texts and the finer rules are Claude's. All seven cost $6,150 and the seven hats $2,835, together more than a Homestead or a Conestoga ($7,500 each). All of it is in `data/clothes.json`, the rules are in `src/clothes.js`.

| Outfit | What it does | Price |
|---|---|---|
| Buckskins | the sights move a third slower in a shootout, before Marksmanship (until 30 Dec 2026: 75% of shots hit) | $900 |
| Gentleman's Coat | 90% of rumors are true (usually 65%), but 50% more outlaws | $1,500 |
| Furs | a quarter less weather trouble from November to March, and in cold country also in spring and fall | $750 |
| Drover's Outfit | 15% faster on cattle trails, half the risk of losing animals alongside | $1,200 |
| Bib Overalls | the crew loads at once, but half as many rumors are true (about a third) | $900 |
| Threadbare Coat | half as many outlaws | $600 |
| Leather Duster | only for looks, for now | $300 |
| Gaucho (secret) | the same as the Drover's Outfit | never sold |

1. **You leave in what you have on.** It can be changed at any time in a town, also after a trade, and never on the road. Leaving in a fine coat by mistake is the player's own fault (owner).
2. **The next town sees you arrive.** What people tell you there follows what you rode in wearing (`wagon.cameIn`), whatever you put on afterwards, so nobody dresses up just to buy a round. A camp met on the road is as reliable as ever.
3. **Bought once, worn by any wagon,** like the hats.
4. **Half the outlaws means half as many fights.** A trip has one trouble or two, so the chance of trouble itself goes down; the storms stay as they were. The danger words on the roads to choose from count what you have on.
5. **Overalls still let you pack the wagon yourself** for sundries. Hired hands are not offered, since the crew is as fast.
6. **The Gaucho is a secret** (owner). It is never for sale and nothing hints at it. Claude's rule: bring livestock to a town ten times wearing the Drover's Outfit, losing none of the animals running alongside on that trip, and an old gaucho gives it to you (`after` in `data/clothes.json`, `drove` in `src/clothes.js`, counted in `state.drives`). A message says to look at your clothes, and the Daybook tells the story.

**Pictures.** The Gentleman's Coat is in for both. For him it is put at 289,203,486 with `--hide 564,222,800,612 --hide 360,225,446,300`; for her at 282,290,493 with `--hide 601,329,800,700 --hide 560,420,800,700 --hide 335,660,364,735`. The hand on the hip is part of the drawing; the other hand is the base figure's. Its shop pictures are `art/clothes/<male or female>_<id>.webp` (200 x 200), listed in `CLOTHES_ART`. 

The Buckskins are two drawings each, a shirt laid over trousers. His: `--at 296,205,479 --under trousers --under-at 337,427,357 --under-clear 250,0,800,0,800,830,690,800,655,715,632,670,625,645,250,645 --clear 455,195,457,232,475,256,495,245,520,228,541,212,541,195 --hide 564,222,800,612 --hide 370,440,410,600 --hide 346,600,700,815 --hide 300,815,700,1240`. Hers: `--at 286,293,486 --under trousers --under-at 334,470,333 --under-clear 250,0,800,0,800,900,655,880,632,800,615,755,606,735,250,735 --clear 462,285,466,322,472,335,488,333,515,318,538,300,540,285 --hide 601,329,800,700 --hide 540,420,800,700 --hide 370,520,420,640 --hide 350,600,700,895 --hide 300,895,700,1250`. `--clear` opens the back of the collar for the neck, `--under-clear` drops the waistband and tapers the fringe at the hip, and the cuffs come down over the tops of the boots. The shop shows the shirt.

Furs: his `--at 255,216,531 --hide 556,205,800,640 --hide 330,225,440,320 --hide 350,480,400,600`, hers `--at 245,300,530 --hide 601,329,800,700 --hide 560,420,800,700 --hide 355,540,410,680`. Drover's Outfit: his `--at 190,212,592 --hide 548,205,800,600 --hide 330,225,445,320 --hide 280,470,420,606 --hide 280,600,366,650 --hide 200,640,352,830`, hers `--at 149,284,610 --hide 601,329,800,674 --hide 545,420,800,674 --hide 270,540,400,660 --hide 270,650,370,716 --hide 270,700,358,900`. Gaucho: his `--at 295,222,481 --under trousers --under-at 351,564,338 --hide 556,205,800,612 --hide 330,225,440,360 --hide 270,480,312,560 --hide 346,600,700,815 --hide 300,815,700,1240`, hers `--at 283,310,479 --under trousers --under-at 358,650,334 --hide 601,329,800,700 --hide 540,420,800,700 --hide 352,560,420,700 --hide 350,600,700,895 --hide 300,895,700,1250`. The Gaucho is two drawings each, a poncho laid over trousers. In the Drover's Outfit the drawing has both hands, so the base figure's own hanging hand is hidden.

The Bib Overalls (first called Teamster's Overalls; renamed by the owner, because that word carries other meanings today) are one drawing each. His: `--at 297,214,487 --clear 440,190,455,240,464,253,491,253,527,240,558,224,560,190 --hide 556,205,800,612 --hide 330,225,440,320 --hide 280,470,330,680 --hide 346,600,700,1280`. Hers: `--at 285,295,479 --hem 700,1300,38 --clear 430,285,445,314,475,318,509,309,531,298,533,285 --hide 601,329,800,700 --hide 540,420,800,700 --hide 350,600,700,1290`. Her legs were drawn longer than the figure's, so `--hem` draws them in below the hip and slants them to meet her boots.

The Threadbare Coat is one drawing each, with its own shirt. His: `--at 291,207,491 --hide 556,205,800,612 --hide 330,225,440,320`. Hers: `--at 281,293,482 --hide 601,329,800,700 --hide 540,420,800,700 --hide 350,520,400,660`.

The Leather Duster is one drawing each, open at the front over the figure's own shirt and trousers. His: `--at 242,180,550 --hide 556,205,800,612`. Hers: `--at 241,290,526 --hide 601,329,800,700 --hide 540,420,800,700`.

**Measured** with the bot, 13 games of 12 hours each in every outfit, casual play: fights per 100 trips 8.4 in plain clothes, 10.9 in the Gentleman's Coat, 3.5 in the Threadbare Coat; fights won 33%, 40% in Buckskins; rumors that could be checked and proved true 65%, 77% in the Gentleman's Coat, 29% in overalls. No outfit made the bot clearly richer or poorer, but differences under about 20% would not show, and the bot never takes the fastest road, so the Drover's Outfit may be worth more to a player.

### Adding a hat
A line in `data/hats.json`, a 160x160 picture with a clear background in `art/hats/<id>.png`, and that path in `sw.js`. Without `pct` it is only for looks.

## Side effects
- **Old saves:** every wagon keeps its cargo and can sell it. A Buckboard can no longer buy some goods it bought before.
- **A slower first year** until the prices are tuned: trial C alone costs casual players over a third of their income ($12.6k to $7.8k), or about 15% with livestock on the Buckboard ($10.7k).
- **Two texts changed:** the wagon list says what each wagon trades, not its level, and the Skills page says "Higher levels bring better contracts".
- **The news was worth less,** because steady contract work competed with it. Fixed 23 Dec 2026 (owner): shortages in the paper now post well-paid contracts of their own. Reading it is worth $16.1k against $13.2k after a year (`docs/BALANCE.md`).

## Decisions
1. **Goods are split as in trial C.** *
2. **A wagon can sell goods it could not buy,** so prizes and old cargo do not get stuck. *
3. **Wagon prices rise,** tuned with the bot (Farm Wagon $2,200). *
4. **Hats are bought.** The game needs places to spend money. *
5. **No Cattle Drive** (owner).
6. **Barbed wire stays from 1860, renamed Wire Spools** (owner; done 23 Dec 2026).
7. **Livestock opens with the Buckboard** (owner), as before. One animal fits, tied behind.

\* Claude's suggestion, which the owner left unchanged.

## Order
Stages 1 and 2 together, because each breaks the balance without the other. Then a bot run, a play-through and a release. Hats came last.
