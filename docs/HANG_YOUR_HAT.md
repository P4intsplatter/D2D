# Milestone 8: Hang Your Hat (closed 25 Dec 2026)

Status: **ladder decided by the owner 24 Dec 2026, the rest 25 Dec 2026. All five stages are done (25 Dec 2026, not released) and the prices are final. The pictures and the sister's story are still to come; a second home is left for later (owner).**

**GOAL:** the player picks a home town, builds a life there, and ends as the family that made the town.

**Done when** settling is a choice worth weighing, and money has somewhere to go.

## The ladder
Each step needs the one before it. The order and what each does are the owner's. The owner settled the prices on 25 Dec 2026, after playing it; the amounts are Claude's.

| | Step | Price | What it does |
|---|---|---|---|
| 1 | **Shop** | $3,500 | Settles you in this town, for good |
| 2 | **Apartment** over the shop | $5,000 | A safe that works as a bank for all your wagons |
| 3 | **Homestead** on the edge of town | $7,500 | A plot that grows cornmeal, dried beans and canned peaches: a Farm Wagon load a month, worth about $230 |
| 4 | **Small saloon**, in place of the shop | $15,000 | Poker and whiskey, about $600 a month |
| 5 | **Warehouse** | $35,000 | Stores goods for as long as you like, without spoiling |
| 6 | **Mansion** | $60,000 | For looks: it appears in the town's picture |
| 7 | **School** | $60,000 | Town patron: the town no longer goes bust, and its line moves toward Gilded Gentry |
| 8 | **Bank** | $75,000 | The line moves further |
| 9 | **Theatre** | $110,000 | The line moves further |
| 10 | **Opera house** | $190,000 | The line reaches Gilded Gentry and stays there |

All ten cost $561,000. After the opera house, a second home in a new town may start the ladder again (owner: "perhaps").

## What the bot found
Trials in a scratch copy, home in Denver. One game month is one bot hour.

**The first step.** Month in which a perfect trader first has the price and $500 to keep trading, if it saves for a shop and not a second wagon (10 games):

| Shop price | Earliest | Middle | Latest |
|---|---|---|---|
| $2,500 | 1.5 | 2.0 | 3.1 |
| $3,000 | 1.8 | 2.4 | 3.5 |
| **$3,500** | 2.2 | 3.1 | 3.8 |
| $4,000 | 2.2 | 3.5 | 3.8 |

At $3,500 the player chooses between the shop and the Farm Wagon ($2,200) in the first spring.

**The whole ladder.** Middle of 3 games each, bought while also buying wagons. These trials used the prices from before 25 Dec 2026: shop $2,000, homestead $10,000, saloon $20,000, school $75,000, bank $100,000, theatre $150,000, opera house $250,000. At the final prices everything from the homestead on should come sooner; that was not measured.

| Built by month | Shop | Apartment | Homestead | Saloon | Warehouse | Mansion | School | Bank | Theatre | Opera house |
|---|---|---|---|---|---|---|---|---|---|---|
| Trader | 5 | 9 | 9 | 14 | 20 | 25 | 30 | 36 | 46 | 64 (1865) |
| Casual | 8 | 21 | 23 | 42 | 54 | 75 | 96 | 124 | 164 | 206 (1877) |

1. **Money has somewhere to go until the 1870s** for a casual player. A perfect trader is done in just over five years, which is where a second home would come in.
2. **The late steps are steep but not a wall.** All three casual games finished the ladder, and the traders were worth $230k or more within nine months of the opera house.
3. **The bot does not know it has a home.** It buys only when it happens to pass through Denver, and one casual game in seven had not bought even the shop after two years. A player who plans around home will be faster. The owner decided to go without a bot run that uses a home (25 Dec 2026).
4. **The plot and the saloon are pocket money** beside trading: at the final prices the saloon earns its price back in about 2.1 years and the homestead in about 2.7. (The trial paid $350 a month for the harvest; a load really sells for about $230 in a middling 1860 town and $330 in the best, a little less as each sale lowers the price.)

## Decisions (owner, 25 Dec 2026)
1. **The safe is a bank.** It lets wagons share money without standing in the same town: one drops off $10,000 to $50,000 it does not need for trading, another picks it up later. Nothing new endangers cash on the road; outlaws work as before.
2. **Hubs and boomtowns can be home.** They stay as they are: historically the player would not be the one gentrifying them. Settling there says once that the town prospers with or without you.
3. **The line in trade:** each of the four patron steps gives a quarter of what a boom gives today (a boom raises every price 25% and fills the shelves of what the town makes). With the opera house the town booms for good.
4. **The first step is a letter** from a younger sister back east, who has got herself into a scandal. The parents want the player to settle down, become a legitimate person of business, and tell them *immediately* when she can be sent safely out of town. The player picks the town. It comes on 1 July 1860, six months in (first 1 April; changed by the owner on 28 Dec 2026). The owner writes the story and makes the graphics later; the words now are a stand-in, in `data/home.json`.
5. **Pictures come later, from the owner. Main Street stays modular:** one street, with each building a separate piece laid over it. Until then the Town panel and the Home panel share one empty header space, drawn in one place (`picture` in `src/ui/town_ui.js`).

## How it works
- **Settling is permanent.** The game asks once more before the shop is bought.
- **The letter** is handed over in the first town where a wagon of yours stands on or after 1 July 1860. Until then there is no Home panel. Old saves past that date get it at the next midnight in town.
- **Paying:** with a wagon parked in the home town, from the safe first and then from the wagon's cash, so the wagon keeps its trading money.
- **The safe:** any wagon parked at home can put money in or take it out. The total at the top of the screen counts it. The saloon pays into it.
- **The plot:** on the first of each month, all year round, 18 cornmeal, 14 dried beans and 8 canned peaches come in, which just fills a Farm Wagon. They wait in the barn without spoiling, up to three months of them; more is lost. Any wagon parked at home loads them for free and at once, as much as fits, the costliest first.
- **The saloon** takes the place of the shop. On the first of each month it pays about $600 into the safe: $300 from poker (give or take half) and $300 from whiskey (give or take 15%). A bust or a boom in town does not change it.
- A building that stood for only part of a month brings in that part. The Daybook says what came in.
- **The warehouse** is the only way to store goods, now that agents are gone. It has no limit and nothing spoils in it. Any wagon parked at home can store goods or load them, 1, 10 or all at a time. The price paid goes with the goods, so profit is still counted right. Goods queued for sale stay on the wagon. What a wagon takes out has to be loaded when it leaves, like goods bought in town.
- **The mansion** goes up in three stages: foundations at once, walls and roof after 30 days, finished after 90. Fame records each one. It earns nothing.
- **The patron steps:** the school ends hard times at once and for good. Each of the four then raises the town a quarter of the way to a boom: prices about 6%, 13%, 19% and 25% higher, both when you buy and when you sell, and fuller shelves of what the town makes. The tick on the town's line (on the Home panel only since 27 Dec 2026) moves with it, and the panel says what has changed. Only the home town is affected.
  - With one to three steps, an ordinary boom can still come and go. With all four the town is a boom town for good, on the map too.
  - Guards do not desert there once the opera house stands; they still leave from gold rush towns.
  - **A boomtown as home** (Carson City, Silver City, Deadwood, Dodge City) already has a boom's prices, so the school only stops its busts and the rest is for show. The panel says so before each purchase. **A hub** (Denver and others) never went bust anyway, but its prices do rise.
- **Where it lives on screen:** a "Home" panel in Freight (once Holdings), where Warehouses used to be. The very last line of a town's page is "Build a home here", and in the home town "Your home" (owner, 28 Dec 2026: the old button was in the way above the places). On an upright phone the panel is a whole page. The letter is in the Journal, under Letters.
- **The road ahead** (owner, 28 Dec 2026): the Home panel lists all ten steps. Built ones are ticked, the next has its price and full text, the later ones only a hint and no price (`hint` in `data/home.json`). Until then only the next step was ever shown.
- **In the code:** `lift` in `src/status.js` (how far the gifts have raised a town), `moodEffects` in `src/economy.js` (what that does to prices and shelves), `src/home.js` (rules), `src/ui/home_ui.js` (panel), `data/home.json` (steps, prices, letters). Saved as `state.homes` and `state.letters`.

## Main Street's pictures (for the owner)
The code is ready and shows the placeholder until the first picture is in.
- **The scene:** `art/street/street.webp`, one street for every town, with nothing of the player's on it.
- **The buildings:** one file each, the **same size as the scene**, clear everywhere but the building, drawn where it stands on the street. They are laid over the scene in the order they were built. The names: `shop`, `apartment`, `homestead`, `saloon`, `warehouse`, `mansion_1` (foundations), `mansion_2` (walls and roof), `mansion_3` (finished), `school`, `bank`, `theatre`, `opera_house`.
- **The shop** goes when the saloon comes, so the saloon stands on the same spot. The apartment stays, so its picture is only the upper floor and has to fit on top of both.
- **Shape:** 800 x 300 (8 to 3), like the town pictures. Every screen shows all of it.
- **To switch one on:** add its name to `STREET_ART` in `src/ui/fmt.js` and its file to `PRECACHE` in `sw.js`. They can come one at a time; a building without a picture is left out.
- Your home town shows the street with your buildings. Any other town shows its own picture if it has one (`TOWN_PICTURES`), or else the empty street.

## Order
1. **Settle (built 25 Dec 2026):** the letter, the shop, the apartment and its safe.
2. **Earn (built 25 Dec 2026):** the homestead's plot and the saloon.
3. **Show (built 25 Dec 2026, pictures to come):** the warehouse, the mansion and the town's picture.
4. **Give (built 25 Dec 2026):** the four patron steps and the line's effect on prices.
5. **Close (done 25 Dec 2026):** the owner played it through on a phone and settled the prices. The shop's timing was right; the homestead and the saloon were made to pay back sooner, and the four patron steps about a quarter cheaper. The bot run was skipped (owner). A second home is left for later (owner); the save keeps a list of homes from the start, so it can come later without breaking games.

## Agents (removed 24 Dec 2026)
The owner did not use them, and a free agent in every town would have made the warehouse and the safe pointless.
- A sale that cannot reach its price now waits, and the goods stay on the wagon. Before, they went to an agent unless a box was unticked.
- The Warehouses panel, the agent's card in the Town panel and the gold diamond on the map are gone.
- **Old saves:** the first wagon is paid what the agents held: their money, plus what the goods cost (half the base price if that is not on record). The Daybook says so.
