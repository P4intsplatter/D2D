# **DUST TO DOLLARS Game Design Bible**

**Version 2.0**

A freight and trading economic simulation of the American West, 1860 to 1890, as an installable PWA for desktop and phone. Vanilla JS ES modules. Start in Denver, 1860, with $2,000. Work towards the goal of developing a town the way an ancient tycoon would. Minigames to keep players busy on longer routes.

* Repo: https://github.com/P4intsplatter/D2D · Play: https://p4intsplatter.github.io/D2D/ · What's built: `docs/CHANGELOG.md`
* Owner builds on Windows, downloads files, places them, and pushes with GitHub Desktop.

**Setting:** American West, beginning 1860 and planned through 1890. Becomes a free play sandbox after 1890.  
**Genre:** Economic simulation, merchant trading, freight logistics, and alternate-history sandbox  
**Platform:** Browser-based, single-player; primarily phone layout with desktop support.

---

# **1. Game Overview**

## **Core Concept**

The player begins as a small independent merchant operating freight wagons across the American Midwest and West.

The world evolves over time. Towns attract immigrants, mining discoveries upset local prices, droughts create shortages, or conflicts create needs. This is not an exhaustive list. The goal is show settlements rise and decline.

The main objective is to build a successful trading and transportation empire by buying low and selling high.

The larger objective is to create a world that feels historically grounded but is not restricted to the actual historical sequence of events. Reward planning, observation, investment and adaptation, not just the most wagons or the most goods.

* **The world begins with history, but it is not obligated to repeat it.**
* **The player isn't just making money in history. They're making history.**

## **Central Gameplay Loop**

1. The player discovers information about developments in other towns. they use this information to identify opportunities the same way an entrepreneur would.
2. They would then purchase merchandise in town and load their freight wagons.
3. Select a destination and choose a transportation route.
4. Deal with transportation risks, including outlaws, weather, damaged equipment, and difficult terrain.
5. Arrive, unload, store, distribute, and sell merchandise.
6. Reinvest profits in equipment, employees, businesses, and infrastructure.
7. Repeat while the economic and historical landscape changes.

The central challenge is not simply making money. It is making money efficiently while managing seasons, transportation capacity, market demand, route hazards and risk under the real constraints of the period.

## **Development Gameplay Loop**

1. As the player grows in wealth, they develop both their own lives and the towns of the West.
2. A storyline introduces characters from elsewhere that create local events.
3. The player settles, opens a small shop and then builds a homestead. The homestead is upgraded over time for various benefits.
4. When the player's home is complete, they begin developing the town it is built in, the same way the gilded class developed the culture of West.

## **Long-Term Vision**

Dust to Dollars should grow beyond a simple buy-low/sell-high trading game.

The player may eventually become:

* A regional merchant.
* A large freight operator.
* A warehouse and distribution owner.
* A supplier to mines, ranches, settlements, and governments.
* An investor in businesses and infrastructure.
* A railroad developer.
* A major economic influence in the developing West.

The game should support different approaches to building wealth rather than requiring every player to follow the same progression.

---

# **2. Core Design Principles**

The following principles should guide all development decisions. Game progress should open new ways to play, not just raise numbers.

## **A. A Living Economy**

Markets must respond to supply, demand, population, production, consumption, transportation, and world events. Prices should not be permanently fixed.

The economy should create opportunities and problems through the interaction of its systems rather than relying exclusively on scripted price changes.

## **B. Freight Has Real Costs**

Larger shipments should require more time, labor, animals, technology, and capital. Increasing transportation capacity must not create unlimited economic growth. A larger operation should offer greater potential revenue but also introduce greater operating expenses, logistical complexity, and financial risk.

## **C. Markets Have Finite Capacity**

Towns cannot immediately purchase unlimited quantities of merchandise. This prevents "spamming" markets to attain wealth in an inorganic way.

Large shipments may saturate local demand, reducing prices. Instead, the player should plan for and create extended selling periods or distributions.

---

# **3. Time System**

One central clock counts whole game hours from 1 January 1860. Everything runs from it through a single queue of dated events. The same seed and the same decisions always give the same result.

## **When Time Runs**

There is no clock or pause button. Time passes only when something is happening. Current settings:

| Situation | One game day takes |
|---|---|
| A wagon is traveling or being loaded | 20 real seconds |
| Waiting in town, or a large trade being handled | 5 real seconds |
| An Idle Pursuits game is open and no wagon is traveling | 120 real seconds |

* The clock stops when a wagon arrives or a fight begins.
* Journeys and loading continue while the game is closed, up to the next arrival or fight. Nothing else does.
* At travel speed, a game year is about 2 real hours, and 1860–1890 about 60.

## **Measured Hourly**

* Wagon travel, arrivals and events on the road.
* Loading, and large purchases or sales. Small deals are instant.

## **Measured Daily, at Midnight**

* Town production, consumption, stock and prices.
* Spoilage, wages, feed and healing.
* New contracts and news.
* Chances for price shocks (3 days), economic events (14–18 days) and town booms or busts (30–60 days).

## **Monthly and Seasonal**

* Homestead harvest and Saloon income, on the first of the month.
* Mountain passes close and reopen, and snowmelt slows river fords.
* Road weather risk and some economic events follow the season.

## **Yearly and Long-Term**

* New towns appear on 1 January of their founding year.
* Roads open and close, and dangerous areas shift.
* Town populations follow a preset curve until 1876, then stay level.
* Historical headlines and map borders change on their own dates.

## **Event Processing**

* Anything that happens at a set time goes on the central event queue. Nothing keeps its own timer.
* Do not recalculate wagons or markets on every animation frame. Markets update once a day, at midnight; a wagon's trip is worked out when it departs or is rerouted.
* Smooth movement on the map is only drawing. It never affects the simulation.
* Results must not depend on game speed or on how much time passes at once: 120 days in one step must give the same world as hour by hour.
* Additional details in `docs/CLOCK.md`

---

# **4. Freight and Transportation**

**Principle:** capacity must not simply multiply wealth. Bigger wagons earn more in total, but cost more to run, take longer to load, and depress the prices they sell into.

## **Shipment Lifecycle**

1. **Buy.** Instant. Each unit bought raises the price of the next.
2. **Load, on departure.** The crew loads (slow; about 45 game hours for a full Buckboard), hired hands load at once (3% of the goods' cost, minimum $5), or the player packs the wagon in a minigame. Loads worth $50 or less need no loading.
3. **Travel.** The player picks a road.
4. **Sell.** Sales up to $50 are instant. Larger ones take time, limited by the wagon's crew and the town's docks, which all wagons there share. Hired hands work 4x faster. Each unit sold lowers the price of the next, and a full town warehouse stops buying.

Unsold goods stay on the wagon. Only the player's own warehouse, in their home town, stores goods.

## **Wagons**

| Wagon | Price | Pounds | Cubic feet | Base mph | Guards | Wages and feed per day | Road costs |
|---|---|---|---|---|---|---|---|
| Buckboard | $360 | 800 | 70 | 5.5 | 0 | $0 | 0% |
| Farm Wagon | $2,200 | 1,800 | 150 | 4.2 | 1 | $2.20 | 25% |
| Freight Wagon | $4,000 | 3,600 | 300 | 3.4 | 2 | $3.90 | 50% |
| Conestoga | $7,500 | 5,200 | 420 | 3.0 | 3 | $4.80 | 75% |
| Twenty-Mule Team | $12,000 | 7,500 | 600 | 2.8 | 3 | $9.00 | 100% |
| Stagecoach | $15,000 | 1,600 | 120 | 7.2 | 4 | $5.50 | 25% |

* Wagons need only money, and there is currently no limit on how many. They resell for a third of the price.
* The wagon decides what it can buy: the Buckboard small everyday goods and livestock; the Farm Wagon and Stagecoach also costly goods, timber and coal; the rest everything. Any wagon can sell anything.
* Each wagon carries its own cash and pays its own costs. Guards cost $0.75 a day each. Unpaid costs become a debt, taken from its next earnings.

## **Cargo**

* Every good has a weight and a volume, and both limits apply.
* Many goods spoil slowly, on the wagon and on town shelves.
* Up to 4 animals can run alongside a full wagon that already carries livestock. Each trip has a 20% chance of losing one, falling to none on cattle trails.

## **Travel**

* **Time** depends on distance, wagon type, terrain, road class, weather, river fords and skills.
* **Road costs** are the slowdown on lesser roads, the delay at fords and the ferry fees. Each wagon pays the share in the table. Ferry fees also depend on cargo weight.
* **Roads** are main roads, wagon roads or cattle trails, each with its own danger and weather.
* **Winter** closes some mountain passes completely.
* **Trouble** can be weather, outlaws, unrest or mishaps. Longer and more dangerous roads bring more of it.
* **Condition:** every trip wears the wagon. Below 25% it cannot leave town. It recovers 25% a day in town for free, or at once for a fee that rises with the value of its cargo.

---

# **5. Markets and Economy**

**Principle:** no town is an endless buyer at a good price. Profit comes from knowing where goods are made, where they are scarce, and how much a town can take.

## **Towns**

* Every town has its own stock and prices. There are 42 goods; a town regularly deals in 15 to 40 of them.
* Each town makes a few goods and buys in the rest (`docs/TOWNS.md`).
* Production, consumption and stock grow with population.

## **Prices**

* **Stock:** scarce goods cost up to 1.7x their base price, plentiful ones down to 0.6x. Every unit traded moves the price.
* **Source:** everyday goods cost 25% less where they are made. Bought-in goods get dearer with distance from a source, up to 600 miles. Precious goods have no discount at the source, so they pay only on long hauls.
* **Dealer's cut:** a town pays 45% of its asking price. The Shrewd Operator skill raises this to as much as 65%; the Vaquero skill and the right hat help too. A town never pays more than 95% of what it charges the player.
* **Town fortunes:** a boom raises all prices 25%. A bust lowers them 30% and empties the shelves, but luxuries pile up cheaply.

## **Market Limits**

* Large sales push the price down as they go. The player can set a lowest price, and the rest waits.
* A full town warehouse stops buying.
* Stock moves about a quarter of the way back to its usual level each day, so a market mostly recovers in a week.

## **Events**

* **Price shocks:** one good in one town, for 3 days.
* **Economic events:** a new one about every 6 days, lasting 14–18 days. Shortages raise prices 50–60%; gluts cut them 35%. Rumors can run before the news.
* Many shortages also post well-paid contracts in nearby towns that make the goods.

## **Skills**

* Everything the player does raises one level, 30 at most. Each level brings 2 skill points.
* Points buy levels in four skills, ten each (`data/skills.json`): **Pioneer** (speed, less trouble, cheaper repairs and less wear), **Vaquero** (speed, safer herds, better livestock and General Store prices), **Shrewd Operator** (better prices, cheaper pay-offs, later cheaper freight) and **Sharpshooter** (slower sights, crew health, cheaper guns, an extra shot in Take Cover).
* **Crafts** open at level 5 (`data/crafts.json`, `src/crafts.js`): Needlework, Carving, Tinkering, Photography, Sketching, Trail Writing and Songs. A piece takes two weeks on the road. A craft costs a point to learn, and so does each of the 3 levels of its branches: Quick Hands, Artistry and Rare Finds. Each wagon has a craft, set in town under Freight, and works at it only on the road. Finished pieces are not trade goods: they are sold, or kept in a Collection for the home.

## **Commodities**

* The 42 goods are fixed. Adding, removing or repricing one affects town markets, contracts, events and balance, so measure it with the bot. Never change a good's id, or old saves break; change only its display name.

---

# **6. Towns**

**Principle:** every town should feel like a place with its own needs, not a copy of the next market. There are currently 45 towns: 27 in 1860, and the rest appear on 1 January of their founding year, up to 1876.

## **Town Types**

A town usually has several types. Together they decide what it buys, which events strike it and which contracts it posts. What it makes is chosen town by town (`docs/TOWNS.md`).

| Type | Towns | Wants most |
|---|---|---|
| Trading post | 23 | Whiskey, coffee, blankets, cloth |
| Railhead | 21 | Coal, ore, cattle, timber |
| Fort | 14 | Food, ammunition, guns, blankets |
| Mining | 14 | Tools, food, timber, charcoal |
| Ranching | 14 | Wire, cornmeal, beans, denim |
| Capital | 11 | Luxuries, peaches, redwood |
| Farming | 9 | Wire, denim, tools, canvas |
| Lumber | 8 | Food, tools, coffee |
| River port | 8 | Timber, coal, cornmeal |
| Coastal | 7 | Redwood, pelts, silver and gold |
| Boomtown | 5 | Whiskey, peaches, tools, cigars |
| Native settlement | 1 | Blankets, ammunition, coffee, tools |

Every town also uses cornmeal, beans, salt pork, kerosene and denim.

## **Town Size**

* Population follows a preset curve from founding to 1876, then stays level. By then towns range from 600 people (Fargo) to 50,000 (San Francisco).
* Bigger towns have larger markets and faster docks.

## **Town Fortunes**

* An ordinary town can boom or go bust for 30–60 days.
* Hubs (San Francisco, Denver, Salt Lake City) never go bust.
* Boomtowns (Carson City, Deadwood, Dodge City and both Silver Cities) boom all the time, except during a bust.
* The player's economic development can raise their home town's base economic level permanently.

## **Links Between Towns**

* A good is cheaper in towns near one that makes it.
* Shortages post contracts in nearby towns that make the goods.
* One town's economic rise or fall does not necessarily affect its neighbors.

---

# **7. History and the World**

**Principle:** history sets the starting conditions, not the outcome. If the player does nothing, events may follow real history. If the player acts, the world should respond, and never quietly return to the real timeline.

## **Rules**

* Use real history for geography, towns, technology, industries and period conditions.
* Large changes need believable causes, resources and time.
* Historical people get real backgrounds, not guaranteed fates, and follow the same economic rules as the player.
* Simulate detail only where it affects play: goods and prices by town, never individual residents.

## **Information**

* The player never sees the whole truth. They know only what they last read or heard, and the map shows that.
* **Headlines** are always true, but the paper is read only on arriving in a town, and it leaves out about half of the economic news.
* **Rumors** are right about 65% of the time. One is free on arrival; more cost a round of drinks. They can run ahead of the headlines.
* News reports what happened in this game, not what happened in real history. National events are the exception.
* Humor belongs in the rumors.

## **Built**

* **Fixed by history:** town founding dates, road openings and closings, map borders, and rail lines (on the map only).
* **Danger areas by period:** 14 areas of war unrest, which cause delays and never fights, and 11 areas of outlaw country.
* **Native nations:** peaceful camps are named for the nation living there in that year. Texts and places are checked against sources.
* **Headlines:** 27 dated historical events, from the Pony Express to Wyoming's statehood. They are for reading only.
* **Different in every game:** booms, busts, price shocks and 12 kinds of economic events, such as ore strikes, fires, fevers and hard winters. Some depend on the season or the years.
* **Changed by the player:** local stock and prices, and the fortunes of their home town.

## **Planned**

* **Conditional events:** historical events that happen only if conditions allow.
* **Player-made events:** consequences of what the player builds and invests in.
* **Knock-on effects:** a new railroad or boom helps some towns and hurts others.

---

# **8. Instructions to the Development LLM**

You are the lead developer of **Dust to Dollars**, an existing, working browser game. This document sets the design; `docs/` holds the details of each system.

## **Working Rules**

* **Look first.** Check the code and `docs/` before assuming something is missing or needs rewriting.
* **Raise problems first.** Before delivering, tell the owner about gaps, conflicts and assumptions, and ask for the decisions.
* **Be concise.** Explain decisions and numbers, not process.
* **Extend, don't replace.** Rewrite a working system only after explaining the problem and proposing the smallest fix.
* **The owner's latest decision wins.** New features may depart from this document. If a new rule conflicts with an old one, tell the owner which one before building. When a feature is kept, update the document to match.
* **Work in small steps.** Split large features into stages that can each be played and tested.
* **Stay in scope.** Don't build planned features early. Ask the owner before changing anything they didn't request, especially visuals.
* **Commit and push only when the owner says so,** each time.
* **Update the docs** and `docs/CHANGELOG.md` with every notable change.

## **Architecture**

* **Simulation and interface stay separate.** Game rules live in modules that never touch the screen or real time, so the bot and tests can run them.
* **Numbers live in data files or named tuning blocks,** never scattered through the code. Condense them only once they are final.
* **Same seed and same decisions, same result.** Game rules take all randomness from the game's seed, never from `Math.random` or the real clock.
* **Goods change rarely.** Model a new good on an existing one. Adding, removing or repricing one affects markets, contracts, events and balance. Never change a good's id, or old saves break; change only its display name.
* **Keep the current technology:** plain JavaScript, no framework or build step. Any new framework or major dependency needs a specific problem to solve and the owner's agreement.
* **Old saves must keep working.** Any change to the save format needs a migration.

## **Code Rules**

* **Saves:** `migrate()` in `src/state.js` lists every saved field. A field that is not listed is dropped on the next save. Give new fields a default so old saves keep working. Raising `CURRENT_VERSION` discards every older save.
* **New engine module:** add it to the start-up lists in both `src/main.js` and `tools/playtest.js`.
* **New file the game loads:** add it to `PRECACHE` in `sw.js`, or it will not work offline.
* **Each release:** raise `VERSION` in `sw.js` and `GAME_VERSION` in `src/config.js`. Raise `MAP_CACHE` only when `map/`, `tiles/streams/` or `tiles/routes/` change.

## **Code Map**

There is no build step: the repo is served as it is. The engine (`src/*.js`) holds the rules, `src/main.js` turns real time into game hours and builds `api`, and the interface (`src/ui/*.js`) changes the game only through `api`.

| Area | Modules in `src/` |
|---|---|
| Time | `clock.js`, `scheduler.js`, `sim.js` |
| Markets | `economy.js`, `locales.js`, `jobs.js`, `loading.js`, `contracts.js` |
| Towns | `world.js`, `status.js` |
| Travel | `routes.js`, `road_settings.js`, `travel.js`, `events.js`, `mishaps.js`, `encounters.js` |
| Wagons | `fleet.js`, `haul.js`, `herd.js`, `purse.js`, `upkeep.js`, `repair.js` |
| Fights | `combat.js`, `cover.js`, `guards.js` |
| Player | `home.js`, `hats.js`, `clothes.js`, `progression.js`, `crafts.js`, `awards.js`, `soap.js` |
| Information | `press.js`, `rumors.js`, `happenings.js`, `news.js`, `seen.js`, `ledger.js` |
| Saves | `state.js`, `transfer.js` |

Some interface files have misleading names:

| File in `src/ui/` | Draws |
|---|---|
| `inventory_ui.js` | The wagon cards and wagon shop in Fleet |
| `cargo_ui.js` | Inventory: every good owned and where it is |
| `news_ui.js` | What is written in the Journal |
| `book.js` | The Journal's open book: its ribbons, its pages and how they turn |
| `saloon_ui.js` | Idle Pursuits, not the saloon the player can buy |
| `settings_ui.js` | The Player tab |

Each minigame is a separate page in `minigames/` (`minigames/README.md`).

## **Testing**

* Before finishing a change, run `npm test`, `npm run validate` and, for interface changes, `npm run ui-smoke`. Every new system gets its own tests.
* Check interface changes at desktop and phone sizes, including console errors and sideways overflow.
* Measure changes to prices, wages, travel or goods with the balance bot (`npm run playtest`), before and after, and record them in `docs/BALANCE.md`.
* The bot is not a real player: it does not hire hands, reroute, or know it has a home. The owner's playthrough has the final word.
* Wealth should come from decisions. No single route or trick should pay endlessly.

---

# **9. Decisions Log**

## **Settled Decisions**

Don't reverse these without asking the owner.

* **No local agents.** They made the warehouse and safe pointless.
* **No pause or clock buttons.** Time runs only while something is happening.
* **Cash stays on each wagon.** Only the safe at home is shared, and it is a bank, not protection from outlaws.
* **News is read only on arrival in a town.** The map shows what the player last read, not the truth.
* **The Indian Wars appear as unrest and delays, never as fights.**
* **The map in `map/` is frozen.** Anything derived from it is rebuilt by a tool.
* **Historical road dates never move,** except where the owner keeps a road open longer.
* **"10 Galón Hat" is spelled that way on purpose.**
