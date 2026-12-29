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
| Straw Hat | General Store | Pawnbroker | 5% | $75 |
| 10 Galón Hat | Livestock Lot | nowhere | 10% | $150 |
| Felt Hat | Mine Camp | General Store | 5% | $200 |
| Top Hat | Pawnbroker | Mine Camp | 3% | $400 |
| Knit, Raccoon, Railroad | looks only | | | $20, $60, $40 |

The strengths and the art are the owner's (24 Dec 2026); prices and texts are Claude's. All of it is in `data/hats.json`. **"10 Galón Hat" is spelled that way on purpose:** galón, Spanish for braid, is one story of where the name comes from. Its id is `10_gallon_hat`.

### How it works
1. **Bought once, worn by any wagon.** Tailor's Togs sells them all, in every town (owner, 27 Dec 2026; before that, each hat was sold in one place of the market). Each wagon keeps the hat it wore last, so a player with six wagons is never asked.
2. **Changed until the first trade.** The first sale or purchase settles the hat until that wagon leaves town. A hat bought after that can be worn from the next town.
3. **Shown in three spots:** above the town's places (tap it to put on another of yours), on the places it changes, and inside such a place.
4. **Not affected:** contracts, the ledger and remembered prices.
5. **A town never pays more than it charges.** At Bargaining 10 a town pays 75% and charges 85%, so 10% on both would let you sell cattle back at a profit on the spot. A hat therefore lifts what a town pays to at most 95% of what it charges. Only the 10 Galón Hat at Bargaining 8 and up and the 5% hats at 10 are held back, and only when selling.

### Is it a real choice?
Yes. From every sale and purchase of 16 casual and 4 trader games of one year, before hats: 89% of visits trade in two or more kinds of place, in about 40% two different hats would each help, and the best hat is the same as at the last stop only 41% of the time. Stockpiles have no helpful hat; they are 4 to 8% of the money traded. Results: `docs/BALANCE.md`.

### Next (owner, 27 Dec 2026)
- **Clothes,** also from Tailor's Togs. Their tile is on the Town page, empty.
- **A Character Profile:** a portrait that shows the hat and the clothes together. Its box is on the Town page. Both base figures are in (29 Dec 2026, `art/player/male.webp` and `female.webp`), listed in `PLAYER_ART` (`src/ui/fmt.js`) and `sw.js`. Male or female is chosen on the Player page (`state.gender`, male by default). She wears trousers, not a dress, because she is a freight trader (owner). Hats and clothes are separate pieces laid over the figure, so any mix works (owner, 29 Dec 2026): each drawn large on a sheet of its own with a clear background, cut for him and for her from the same drawing with `tools/cut_player.py`, which says how. All seven hats are in for him: Knit (put at 401,-6,177 with `--sides 80,104`), Raccoon (402,9,210 with `--sides 80,60`), and with `--tuck` Top (376,-52,216), 10 Galón (339,-47,283), Railroad (363,-9,251), Straw (341,-21,287) and Felt (323,-11,350). She is put at 290,112,486, a little shorter than him, and wears the same hats, all with `--tuck`. For a hat of his at left,top,width, hers is at 489 + 0.93 x (left - 487), 158 + 0.93 x (top - 72), 0.93 x width. On him a hat faces the other way from its picture in the shop, and need not match it exactly; the owner likes that. The hat the wagon's driver has on shows as soon as its piece is in; clothes have no items in the game yet. The room above the head is for tall hats.
- **Town wealth:** engravings of townspeople, poor to rich, in a box at the top of the Town page, so that a player can dress to match the town. Four are in (29 Dec 2026, `art/folk/`): hard times, ordinary times, booming, and a miner for mining towns under 2,000 people except in hard times (`folkOf` in `src/status.js`). There may be up to ten. The game tells six steps apart today: hard times, ordinary times, three steps between for a home town with gifts, and booming. Ten pictures need a finer measure.
- **The boxes** (`.figure` in `style.css`): the town's is 3:4, 96 x 128 on screen, with pictures of 288 x 384 on white. The player's is twice as tall as it is wide, 90 x 180; a drawing of 270 x 540 is sharp in it.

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
