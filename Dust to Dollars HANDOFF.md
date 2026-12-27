# Dust to Dollars: handoff (2.0-alpha.20 and Milestone 8, 25 Dec 2026)

Paste this into a new conversation. Details are in `D2D Bible.md` (§18 status, §19 decisions) and `docs/`: MAP, ROADS, CLOCK, FREIGHT, TOWNS, NEWS, MOVING_UP, HANG_YOUR_HAT, BALANCE, CHANGELOG, TODO, SYNC_PLAN.

## What it is
A freight and trading economic simulation of the American West, 1860 to 1890, as an installable PWA for desktop and phone. Vanilla JS ES modules. Start in Denver, 1860, with $2,000. Work towards the goal of developing a town the way an ancient tycoon would. Saloon games to keep players busy on longer routes.
- Repo: https://github.com/P4intsplatter/D2D
- Live: https://p4intsplatter.github.io/D2D/
- Owner builds on Windows, downloads files, places them, and pushes with GitHub Desktop.

## How we work (the owner's rules)
1. Before delivering files or updates, tell the owner what he has not told you (gaps, conflicts, assumptions) and ask the decisions.
2. Be concise. Explain decisions and numbers, not process. Give an honest opinion on fairness; anticipate side effects.
3. Always identify a goal as "GOAL:" to clarify the current actions. When given a goal in a session, propose an overall structure for achieving the goal and propose a milestone it fits into.
3. Test UI in headless Chromium (Playwright) at desktop and phone sizes (`tools/ui_smoke.py`), including console errors and sideways overflow.
4. New unit tests go in `tests/*.test.js`. Keep `src/` engine modules pure: no DOM, no real time.
5. Update the Handoff document at the end of each milestone.

## Architecture
Checked against the code at 2.0-alpha.20, 24 Dec 2026. Detail lives in `docs/`; this is the overview.

**Shape.** No build step and no framework: the repo is served as it is. Three layers:
- **Engine** (`src/*.js`): pure rules. No DOM, no real time, no `Math.random`. (`state.js` alone touches `localStorage`.)
- **`src/main.js`**: loads `data/*.json`, starts the engine, turns real time into game hours, and builds `api`.
- **UI** (`src/ui/*.js`): reads the state, changes it only through `api`.

**Engine modules**

| Area | Modules |
|---|---|
| Time | `clock.js`, `scheduler.js` (saved event queue), `sim.js` (what happens when: `day`, `work`, `loaded`, `trip_event`, `arrive`) |
| Markets | `economy.js` (prices, stock, daily step), `jobs.js` (timed selling, hired hands), `loading.js` (loading at departure, Sundries) |
| Towns | `world.js` (founding, population, market size, docks), `status.js` (boom, bust, hubs) |
| Travel | `routes.js` (finds roads), `travel.js` (trips, time, wear, danger, fords, ferries, passes), `events.js`, `mishaps.js` |
| Player | `haul.js` (what each wagon may buy), `hats.js` (better prices by place), `fleet.js`, `purse.js` (cash rides on each wagon), `home.js` (letters, the home and its safe), `upkeep.js`, `repair.js`, `guards.js`, `combat.js`, `contracts.js`, `progression.js` and `awards.js` (levels, four skills) |
| Information | `seen.js` (last prices seen), `ledger.js`, `news.js` (the player's own log: Fame and Daybook, 100 entries each), `press.js` (headlines, and what the player knows of each town), `rumors.js`, `happenings.js` (economic events), `encounters.js` (peaceful meetings on the road). `docs/NEWS.md` |
| Saves | `state.js`, `transfer.js` (save codes and files) |

- **Time:** whole game hours since 1 Jan 1860. One running speed: a game day is 5 real seconds. The clock stops itself on arrivals and fights. The same seed and choices always give the same world (`rngFor(seed, ...keys)`). `docs/CLOCK.md`
- **Markets:** 45 towns (27 in 1860) and 42 goods. Every unit traded moves the next unit's price. What each town makes is set by hand in `data/specialties.json`; `data/gen_economy.js` turns it into `data/economy.json`. Prices rise with distance from the source: everyday goods pay a little on any haul, the 12 precious ones only on long hauls. A town pays 45% of its own price. `docs/TOWNS.md`, `docs/FREIGHT.md`, `docs/BALANCE.md`

**Roads and map.** `docs/ROADS.md`, `docs/MAP.md`
- `map/` is the frozen Western Atlas, drawn by MapLibre (`vendor/`). `src/ui/map_view.js` draws towns, wagons and routes on a canvas above it.
- Built by tools, never by hand: `data/roads.json` (`build_roads.js`), then `data/road_attrs.json` (`build_road_attrs.js`), `tiles/streams/` (`build_stream_tiles.js`) and `tiles/routes/` (`build_route_tiles.js`).
- Edited by hand: `data/road_overrides.json`, `road_regions.json`, `road_rules.json`, `road_dangers.json`, `road_passes.json`.
- Routes offered: Shortest (default), Fastest, Easiest, Safest, and Another way when a road over different ground is at most 40% longer. Look-alike routes are listed once. Hired hands and the bot take the shortest.

**Interface.** Six tabs: Map, Town, Holdings (Fleet, Inventory, and Home once the sister's letter has come), Notebook ("Due Diligence"; still `news` in the code), Idle Pursuits (the minigames; still `saloon` in the code, and not the saloon you can buy), Settings. Contracts are posted in each town under Contracts (in the Town panel; the bulletin board, `board` in the code), and the ones you have taken are at the top of the Notebook; `contracts_ui.js` draws both. Three layouts: desktop, phone portrait, phone landscape. File names that mislead: `inventory_ui.js` draws the wagon cards in Fleet, `cargo_ui.js` draws Inventory, and `news_ui.js` draws the Notebook. `map_panel.js` is the popup and route strip on the map.

**Minigames (Idle Pursuits).** Four separate pages in `minigames/<id>/` (packing, poker, weevil, weaving), shown in a frame while the game runs underneath. They share no code with `src/`. Packing also opens from the Town panel to load a wagon for real, with the clock held. Prizes come back by message through `saloon_ui.js`. Progress (in all but Packing) has its own browser storage and is not in the save or save codes. `minigames/README.md`

**Rules the code depends on**
- **Saves:** key `dtd_save_v3`. `migrate()` in `state.js` lists every saved field, and anything not listed is dropped on the next save. New fields with a default keep old saves working; raising `CURRENT_VERSION` discards them.
- **New engine module:** add it to the start-up lists in both `main.js` and `tools/playtest.js`.
- **New file:** add it to `PRECACHE` in `sw.js` or it will not work offline. Each release bumps `VERSION` in `sw.js` and `GAME_VERSION` in `config.js`; `MAP_CACHE` changes only with `map/`, `tiles/streams/` or `tiles/routes/`.
- **Numbers:** content is in `data/`; tuning is in each module's `TUNING` block and `config.js`.

**Tools:** `npm test` (several minutes, most of it the balance and road tests; `sim.test.js` has a speed limit, so it can fail if the computer is busy), `node validate.js`, `node tools/playtest.js --strategy trader|cautious|fighter|casual|ignores|reads|overhears|listens` (balance bot; the last four compare ways of using the news), `tools/ui_smoke.py`, `tools/regions_preview.html` (terrain and danger areas), `tools/verify_files.js`, and the Dev Tools inside the game (open it with `?dev`; `docs/DEVTOOLS.md`).

**Limits that shape what comes next**
- **Towns cannot be changed by the player.** Population is worked out from the date and `data/towns.json`, and stays flat after 1876. Market size, docks and storage all follow from it.
- **The balance bot does not use a home** (the owner chose to skip that run, 25 Dec 2026), so the effect of a lasting boom at home is not tested in long games. Home shows the town's own photograph until the owner's Main Street art is in.
- **Small random price shocks still have no cause.** Booms, busts and economic events are in the paper; a random shock is only ever heard of as a rumor that a town pays well.
- **Prosperity has three positions** (bust, normal, boom) until Milestone 9 gives towns a real number.
- **Town work is almost instant.** Loading is now 6 to 11 game hours for a full wagon, but at the present test speed that is about 2 real seconds. A Buckboard reaches the nearest town in about 7, and a typical 1860 town pair takes 53 (104 for a freight wagon).
- **Money comes fast.** A game year is about 30 minutes of running clock. With Moving Up and work from the news the casual bot ends it near $12k and the trader bot near $92k; with hats near $14k and $100k (measured 24 Dec 2026).
- **Cash is never at risk.** Outlaws take a quarter of the *cargo's* value or some of the cargo itself. The safe at home is a bank, not a protection (owner, 25 Dec 2026).
- **The bot does not use** a home, hired hands for selling, rerouting or wagon sales, so it cannot measure changes to them.

## Milestones (order confirmed by the owner, 22 Dec 2026)
These follow map Milestones 4.1 and 4.2. Numbers in brackets point to the To Do list below.

**Confirmed by the owner, 22 Dec 2026:** the ideas in To Do 9 are placed below, and Moving Up is a new milestone between 7 and 8.

**Where we are:** Milestones 5, 6, 7 and 7b are closed (owner, 24 Dec 2026, after playing them through), and so is Milestone 8 (owner, 25 Dec 2026). It is not in a released version yet. Milestone 9 has not been started.

**Ground rules**
- One milestone at a time. New ideas go to the To Do list, not into the open milestone.
- Each one ends with a bot run, a play-through on a phone, and an update to this document.
- **Graphics (7)** are not a milestone: each milestone finishes the look of the screens it touches.
- **Saloon games (5)** are a side track: at most one small job per milestone, never a blocker.

### 5. Solid Ground (closed 24 Dec 2026)
**Goal:** what already exists feels finished, and changes are easy to point at.
- Quick UI fixes (1) and Dev Tools (2), both done 22 Dec 2026, and the map's tile seams and speed (3, also done).
- Milestone 4.2 is closed: the owner approved the ford and ferry numbers as they are (22 Dec 2026). The route list now shows the ferry fee before the wagon leaves.
- A second round of quick fixes before the release: the map popup (9.1), the ledger (9.2, 9.3), the prosperity scale (9.4), the arrival popup (9.6) and the town picture placeholder (9.10). All built 22 Dec 2026.
- Released in 2.0-alpha.20. Played through by the owner.

**Done when** the owner plays a full game year on phone and desktop and has no quick fixes left to list.

### 6. The Town as a Place (closed 24 Dec 2026)
**Goal:** stopping in a town is an experience, not a price list.
- **Towns specialize (built 22 Dec 2026, owner's decision):** short lists of goods made, and prices that rise with distance from the source.
- **Town Locales (built 22 Dec 2026, names by the owner):** the market is five places to visit: Livestock Lot, General Store (food, cloth, medicine), Mine Camp (ore, tools), Stockpiles (lumber, fuel), Pawnbroker (luxuries, weapons). One place in each town comes first: the one it is known for, and on a tie the first in `big_order` (owner, 26 Dec 2026). Each place has a line of its own (owner, 27 Dec 2026). `data/locales.json`, `src/locales.js`, `src/ui/market_ui.js`.
- **Decided (owner, 22 Dec 2026):** for now every town has all five places and buys every good. Where a place has nothing on its shelves, people there still buy what you bring.
- Loading becomes something the player feels and plans around (4). **First version built 22 Dec 2026:** pack it yourself for Sundries, hire hands at 3%, or wait for the crew. The owner has played it and approved the Sundries bonus; all three now set off without "Wagons ho!".
- Released in 2.0-alpha.20. Played through by the owner.
- **Planned speed (owner):** the clock is fast now only for testing. In the finished game loading takes 1 to 2 real minutes, a short trip about 3 and a long one up to 25. Loading hours are set for a clock of about 11 real seconds a game hour (now 0.2).

**Done when** two towns feel different to trade in, and a big load is a decision.

### 7. News Worth Reading (closed 24 Dec 2026)
**Goal:** the player chooses a destination because of something they heard.
- Newspapers and rumors (7) first report what the engine already does: booms, busts, shocks, foundings, closed passes.
- Rumors are gathered in town and are not always right.
- Rumors also tell the player what a distant town is known for (`data/specialties.json`). The game does not show it anywhere yet; the owner saved it for this milestone (22 Dec 2026).
- Then new economic events the player can act on (7).
- All of this lives in the new notebook, "Due Diligence" (9.5), which replaces the News tab. The peaceful trail encounters (9.7) come with it, since they are a natural source of rumors.

**In 2.0-alpha.20, played through by the owner.** `docs/NEWS.md`
- **Decided (owner):** the paper is read in town; one rumor is free on arrival and more cost a round of drinks; the tab says "Notebook", the page "Due Diligence".
- **Measured** (bot, 24 games of one year each): reading the headlines ends the year at $18.4k against $13.7k for ignoring them, and wins 16 games of 24. The trader bot is unchanged ($83.4k). On the prices of 23 Dec 2026 (16 games): $17.1k against $10.0k. Moving Up shrank the edge ($11.6k against $11.2k), and work from the news brought it back: **$16.1k against $13.2k, ahead in 12 games of 16** (`docs/BALANCE.md`).
- **Honest note:** acting on rumors as well does worse than reading the paper alone ($16.8k with free ones, $15.8k buying rounds). They still beat ignoring everything. Rumors are true 65% of the time (owner, 22 Dec 2026). Rumors are a gamble and a bit of fun, not an edge.
- **Bulletin boards (owner, 23 Dec 2026):** a town posts only work that starts there, up to three notices, each for one to three weeks, and only a wagon parked there can take it. The Schedule tab is gone. No work is posted that a loaded freight wagon could not deliver in time, or over a pass that will be shut. `src/contracts.js`, `docs/BALANCE.md`
- **Beginner work (Moving Up, 23 Dec 2026):** `"from_makes"` in `data/contracts.json` posts work only in towns that make the good, and an empty board tries level 1 work first. In 1860 every town but Yankton (no road until 1863) now has some.
- **Work from the news (owner, 23 Dec 2026):** a shortage in the paper posts well-paid contracts in the nearest towns that make the goods, from government agents paying for aid or local merchants who need a restock. The headline names the boards. `contracts.postWanted`, `wanted` in `data/happenings.json`, `docs/NEWS.md`
- The owner has rewritten the texts in `data/encounters.json`.

**Done when** following the news beats ignoring it, but not every time.

### 7b. Moving Up (closed 24 Dec 2026)
**Goal:** the player starts small, and each new wagon opens a new kind of business.
- **Plan and decisions:** `docs/MOVING_UP.md`.
- **All three stages are in 2.0-alpha.20.** Stages 1 and 2 (23 Dec 2026): the goods a wagon may buy grow with the wagon (`"haul"` in `data/goods.json` and `data/wagons.json`, `src/haul.js`), wagons need only money, at higher prices, and 19 new kinds of contract. Numbers: `docs/BALANCE.md`.
- **Hats (stage 3, 24 Dec 2026):** four that change prices by place and three for looks, with the owner's art and strengths. `data/hats.json`, `src/hats.js`.
- Played through by the owner. The cautious bot buys its Farm Wagon in mid-June.
- The Cattle Drive was dropped by the owner.

**Done when** a new player has a short, readable market, and buying the next wagon opens goods worth having.

### 8. Hang Your Hat (closed 25 Dec 2026)
**Goal:** the player picks a home town, builds a life there, and ends as the family that made the town.
- **Plan, prices and decisions:** `docs/HANG_YOUR_HAT.md`.
- **The ladder (owner, 24 Dec 2026):** shop, apartment (money safe), homestead (a plot with cornmeal, dried beans and canned peaches), small saloon (income), warehouse (no spoilage), mansion (looks only), then town patron: school, bank, theatre, opera house. Patronage keeps the town from going bust and moves its line toward Gilded Gentry.
- **Decided (owner, 24 Dec 2026):** settling is permanent, perhaps with a second home in a new town after the last step. The first step shows up after about three months and a very good player can afford it then; upgrades get steeply dearer.
- **Local agents are removed (built 24 Dec 2026, not released).** Old saves are paid out.
- **Stage 1 (built 25 Dec 2026, not released):** a letter from the player's sister on 1 April 1860 opens a Home panel. The player settles in any town with a shop ($3,500), for good, then builds the apartment ($5,000), whose safe is a bank for all wagons. `src/home.js`, `data/home.json`.
- **Stage 2 (built 25 Dec 2026, not released):** the homestead ($7,500) grows a Farm Wagon load of cornmeal, dried beans and canned peaches a month, which waits in the barn for up to three months. The small saloon ($15,000) replaces the shop and pays about $600 a month into the safe. Both settle on the first of the month (`monthEnd` in `src/home.js`).
- **Stage 3 (built 25 Dec 2026, not released):** the warehouse ($35,000) stores any goods without limit or spoiling, for every wagon at home (`moveGoods` in `src/home.js`). The mansion ($60,000) rises in three stages over 90 days (`standing`, `progress`). The header of the Town and Home panels can lay the player's buildings over one street scene (`streetLayers` in `src/ui/fmt.js`, `picture` in `src/ui/town_ui.js`).
- **Stage 4 (built 25 Dec 2026, not released):** school ($60,000), bank ($75,000), theatre ($110,000) and opera house ($190,000). The school stops busts for good, and each step gives the home town a quarter of a boom's prices and shelves (`lift` in `src/status.js`, `moodEffects` in `src/economy.js`). With all four it booms for good.
- **From the owner later:** the sister's story, and the graphics. File names, size and how to switch each one on: `docs/HANG_YOUR_HAT.md`, "Main Street's pictures".
- **Stage 5 (done 25 Dec 2026):** the owner played it through on a phone and settled the prices in `data/home.json`.
- **Later (owner, 25 Dec 2026):** a second home in a new town after the opera house. Saves already hold a list of homes.

**Done when** settling is a choice worth weighing, and money has somewhere to go.

### 9. Build the Town (large, the riskiest)
**Goal:** a town grows because of the player. This is the heart of the game.
- Population and economy become saved, living values instead of a formula, and run to 1890. Do this first, on its own, and measure it before adding anything.
- The patron buildings themselves (school, bank, theatre, opera house) are in Milestone 8 (owner, 24 Dec 2026). Here they become part of how a town grows. A main street is still an idea for this milestone.
- Towns can decline as well as grow.

**Done when** two playthroughs reach 1880 with visibly different towns.

### 10. A Wider West (medium, can be split by region)
**Goal:** more of the map is worth visiting.
- Turn the extra settlements into trading towns (6). After Milestone 9, so each town's economy is written once, in its final form.
- Suggested spacing: 40 miles in a straight line, because the closest pair in the game now is 42 (Cheyenne and Laramie). Seven of the 30 fail: Tacoma, Pendleton, Virginia City NV, Reno, Ogden, Dallas and Paso del Norte.
- The close-up vegetation layer (3): stylized trees, slopes and snow when fully zoomed in. New artwork, so it waits for the milestone that works on the map.

**Done when** every region has a reason to go there.

### Beyond
Rail, river and coastal shipping, then competitors (8). Both need towns that can change, so they wait for Milestone 9.

## To Do
1. **Quick UI fixes** (all six done 22 Dec 2026; the map credits moved to Settings, because some sources ask to be cited)
	 - Switch the order of "Inventory" and "Fleet" under Holdings tab. Holdings should default to "Fleet", with Inventory second, and Warehouses third.
	 - Under "Fleet", consolidate the "Repair Wagon", "Move money" and "Sell Wagon" buttons to a single line above inventory. Remove flavor text for these buttons.
	 - Add a quick (1s, with fade) "Repair wagons for $x" pop-up for when wagons are too damaged to travel.
	 - Add a quick "Wagon overloaded" pop-up (1s, with fade) when a sale is not possible due to weight or volume.
	 - Move Agent checkbox and script to the Warehouses tab of Holdings. (Agents and the Warehouses tab were removed 24 Dec 2026.)
	 - Remove (i) credit bubble for terrain used in the map. Map is public domain, and game will not be sold.
2. **Set up a Dev Tools UI** (done 22 Dec 2026: open the game with `?dev`, see `docs/DEVTOOLS.md`)
	- section inside of the game to better communicate changes. User should be able to a) pause the game, b) select objects, and c) use sliders when applicable to change selection colors, sizes or fonts. d) A tagging system with quick comments should be available if the other changes are not available. These Dev Tools will not be part of the main game and are only used for development.
	 - 
3. **Map Fixes** 
	- (Done 22 Dec 2026) Streams are tiled, capped drawing at 2×. `routes.geojson` (6.6 MB) is tiled the same way.
	- (Moved to Milestone 10) Add a textural vegetation layer when fully zoomed in with stylized trees, slopes, and snow.
	- (Done 22 Dec 2026: summer terrain was switched off in January; failed tiles are now asked for again) Some tiles aren't refreshing together. Create a failsafe that makes sure a player's map doesn't have visually jarring tile lines.
4. **Trade Fixes**
	- (Done 22 Dec 2026: Town Locales) Rework trade in towns: possibly as tiles or "sections" of the market to visit in different places. Examples: Livestock Fair for animals, General Store for small goods, Miner's camp for metals, Pawnbroker for luxury goods and weapons. Open to more suggestions.
	- Somehow enhance the "freight loading" aspect of the game, necessitating the player to wait out loading by playing games at the saloon, or doing rumor research.
5. **Saloon Game Brainstorms**
	- Hunting/fishing while on the trail as a substitute for Whack-a-Weevil
	- Fix portraits and names of poker players
	- Frontier dishwashing game where dishes pile up and the player has to use different methods to wash: sponge for light, sand scour for heavy, no soap allowed on cast iron, etc.
6. **Develop the map's 30 extra settlements.** Make them trading towns: Spokane Falls, Tacoma, Pendleton, Astoria, Butte, Missoula, Lewiston, Virginia City NV, Reno, Ogden, Rawlins, Leadville, Durango, Stockton, San Diego, Fresno, Phoenix, Tombstone, Las Vegas NM, Abilene KS, Kansas City MO, St. Joseph, Houston, Dallas, Laredo, Chihuahua, Paso del Norte, Hermosillo, Guaymas and Monterrey.
   - They need population, a line in `data/specialties.json`, flavor text and terrain. The map deliberately gives them no population.
   - Until then they are road junctions only.
   - Check towns against a fixed distance radius for "too close": Virginia City NV and Ogden were removed in a previous update for being too close to other cities, and are back among the 30. Set a fixed value and check other towns against it as well. If towns are too close, suggest replacements elsewhere in empty places of the map that would contain probable settlements.
7. **Graphics** 
	- Develop more of the engraving style and parchment look for each part of the game
	- Develop newspapers and rumor mill
	- Develop economic events that affect trade at the player's level

8. **Future expansions** 
	- Rail, river and coastal shipping as paid services; dynamic openings, upgrades and closures that never overwrite source dates.
	- Build a homestead that produces goods, stores money
	- Build infrastructure and the arts, developing a town the way an ancient tycoon family did.
	- Competitors, like Hearst and Rockefeller

9. **Owner's ideas, 22 Dec 2026** (all ten built, in 2.0-alpha.20; *Note* and *Ask* lines are Claude's, *Decided* lines are the owner's answers)
	1. **Map popup instead of the market.** Picking a town on the map stops opening its market, which covers the routes and makes planning hard, and is probably stale anyway. A small popup offers three choices: **Route Here**, **Last Market** and **Due Diligence** (the notebook in 9.5, filtered to that town).
		- *Note:* until 9.5 exists, the third button can open today's News, filtered by the town's name.
		- *Decided:* after Route Here, the route list (Shortest, Fastest, Easiest, Safest) is a slim strip along the bottom, so the map stays in view.
		- *Decided:* for the town the wagon is in, the popup offers **Open Market** and Due Diligence.
	2. **Ledger opens on the right town.** It should load the last town the *selected* wagon was in. Now it can load another wagon's town, which makes the comparison useless.
		- *Note:* cause found. `recentTowns()` in `src/ledger.js` takes the towns seen last by any wagon. A parked wagon has its town; a wagon on the road has the town it left (`trip.from`).
		- *Decided:* the second column is the wagon's destination if it is on the road and you have seen its prices, else the town you saw last.
	3. **Simpler ledger pickers.** A plain, alphabetical dropdown of town names, without the "bullet", in much less space, so that ideally all of the first town's market stays visible while switching.
		- *Note:* the dropdowns are already alphabetical. The space goes to the two large pickers, the key to the marks, and the rows of category buttons.
	4. **Prosperity scale.** Remove the boom and bust text from town descriptions. Show a line with a small tick that moves between "Destitute Sharecroppers" (bust) and "Gilded Gentry" (boom).
		- *Note:* the engine has only three states (bust, normal, boom), so the tick would jump between three spots. A tick that drifts needs a real prosperity number behind it. That would also suit Milestone 9, where towns grow and decline.
	5. **News becomes the entrepreneur's notebook.** A period name such as "Due Diligence", with four sections for now:
		- **Fame:** the player's own events: level ups, wagon purchases, upgrades.
		- **Almanac:** weather, with possible patterns the player can notice and predict.
		- **Rumors:** high-risk hearsay, sometimes true and sometimes not.
		- **Headlines:** always true: major historic events, towns founded.
		- *Note:* today's log is mostly arrivals, trail trouble and sales, which fit none of the four. It keeps only the last 100 entries, so routine lines would push out the headlines. Weather exists only as trouble on a trip, so an Almanac needs weather that belongs to a region and a date. Closed passes are its first real entry.
		- *Decided:* a fifth section, the **Daybook**, holds daily business (arrivals, trail trouble, sales), so it does not bury the headlines.
		- *Decided:* the tab says "Notebook" and the page is titled "Due Diligence".
	6. **Arrival popup.** A small popup when a wagon arrives, above all during a Saloon game.
		- *Note:* an arrival stops the clock, so a player in a Saloon game loses travel time without knowing it. Must not interrupt a hand of poker or steal a tap.
	7. **More trail events than outlaws.** Trading or an overnight camp with Native people, natural vistas that show off the West, and crossing paths with other wagon trains.
		- *Note:* fits the decision that the Indian Wars appear as unrest and never as fights (`docs/ROADS.md`). Name the nation that lived where the camp is, and check it against sources. Wagon trains and camps could pass on rumors (9.5).
	8. **Goods limited by wagon.** Larger goods unlock with bigger wagons, for a simpler early game and a market that is not overwhelming. Some goods arrive with history: coal becomes a commodity only when rails appear. Small goods like food probably need balancing so that profit is easier.
		- **Cattle Drive** (*Decided 23 Dec 2026:* dropped)**:** a special unlock that is not a wagon. It takes large herds with no volume limit, with a higher risk of loss to outlaws and of deaths on the way if the wrong route is taken. Perhaps water becomes part of planning.
		- *Note:* clashes to settle. Pueblo, the nearest first stop from Denver, is known for cattle, so a new player would find its main trade closed. The Livestock Lot and Stockpiles could stand nearly empty early on. Coal is made in Omaha, Pueblo and Seattle from 1860, before rails reach them. Animals barely fit wagons today (one on a Buckboard, two or three on a Farm Wagon), so little is lost by moving them to the drive.
		- *Note:* water could reuse what exists: desert terrain and mapped rivers along each road.
		- *Decided:* locked goods are hidden, not greyed out, to keep the market simple.
		- *Decided:* a wagon can still sell goods it could not buy.
	9. **Hats.** The player puts on different hats to get better deals in certain locales, and worse ones where the hat looks wrong. This is the start of player upgrades.
		- **Felted hat:** better ore prices, because you look knowledgeable to miners.
		- **Top hat:** discounts on luxury goods, but higher prices at a mining camp, because you look rich.
		- **Stetson:** better livestock prices.
		- *Note:* the locales are built, so each hat maps onto one. (Now only Stockpiles has no hat that helps.)
		- *Decided:* one hat per town visit. If changing were free and instant, the best play would be to swap before every sale, a chore and not a choice.
		- *Decided:* hats are bought.
		- **Built 24 Dec 2026** (Moving Up, stage 3). The Stetson became the "10 Galón Hat"; the spelling is on purpose. `docs/MOVING_UP.md`
	10. **Town pictures.** A placeholder in the Town tab for an individual image of each town.
		- *Note:* 45 towns now, 75 with To Do 6. Keep the files small, and load each only when its town is opened, so phones are not slowed.

10. **Rework the rumors and their writing** (owner, 23 Dec 2026, from the Dev Tools notes)
	- More vernacular, and less direct mention of specific goods. Allusions are better: "pays well for food", or "might get some expensive stuff cheap" for luxury items.
	- *Note:* where the texts are now. Event rumors: the `rumor` lines in `data/happenings.json`. Gossip and speakers: `data/rumors.json`. The "paying over the odds" and "known for it" sentences are in the code (`MAKE` in `src/rumors.js`) and should move to `data/rumors.json`, so the owner can edit them all.
	- *Ask:* when a rumor only names a kind of goods, what makes it true? Suggested: at least one good of that kind pays well there. The check in the notebook (`settle` in `src/rumors.js`) has to judge the same way.
	- *Ask:* is a round of drinks still worth $10 to $20 when the tip is vaguer? Measure with the bot (`listens`).

11. **Small things waiting for the owner's word** (all found or offered by Claude; nothing here was asked for)
	- **The first week:** every town opens with overfull shelves, so hauls that pay 75% of the time later pay 4% of the time on day 0 and 48% on day 5. It is a new player's first impression.
	- **Army supply work** says a government agent is "paying well for aid", which reads oddly for rifles. "Paying well for supplies"? The sentence is in `src/press.js` and `src/ui/contracts_ui.js`.
	- Roads that run side by side are still drawn twice on the map (the route list already merges them).
	- The price ledger lists all 42 goods; it could leave out those your wagons cannot buy.
	- Contracts still have level limits, though wagons no longer do.

12. **Pictures still wanted** (27 Dec 2026)
	- **The app's icon** (`art/icon_512.png`, `art/icon_192.png`) is still the old flat drawing.
	- **The Mercantile Ledger's line** on the Town page has a plain drawing (`LEDGER` in `src/ui/market_ui.js`). 200 x 200, like the goods.
	- Fleet, Inventory and Home (the buttons inside Freight) and the money button still have line drawings (`art/nav_*.svg`, `art/purse_*.svg`). The six tabs have the owner's engravings (`art/nav_*.webp`).
	- Town wealth, clothes and the Character Profile: `docs/MOVING_UP.md`.

## Suggested next
1. Milestone 9, Build the Town: first make population and economy saved, living values, and measure that before adding anything
2. Main Street's pictures and the sister's story, whenever the owner has them (`docs/HANG_YOUR_HAT.md`)
3. To Do 10 (rumors) and 11 (small things) are still open

