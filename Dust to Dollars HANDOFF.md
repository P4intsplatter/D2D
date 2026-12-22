# Dust to Dollars: handoff (state at 2.0-alpha.19)

Paste this into a new conversation. Details are in `D2D Bible.md` (§18 status, §19 decisions) and `docs/`: MAP, ROADS, CLOCK, FREIGHT, BALANCE, CHANGELOG, TODO, SYNC_PLAN.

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
Checked against the code at 2.0-alpha.19, 22 Dec 2026. Detail lives in `docs/`; this is the overview.

**Shape.** No build step and no framework: the repo is served as it is. Three layers:
- **Engine** (`src/*.js`): pure rules. No DOM, no real time, no `Math.random`. (`state.js` alone touches `localStorage`.)
- **`src/main.js`**: loads `data/*.json`, starts the engine, turns real time into game hours, and builds `api`.
- **UI** (`src/ui/*.js`): reads the state, changes it only through `api`.

**Engine modules**

| Area | Modules |
|---|---|
| Time | `clock.js`, `scheduler.js` (saved event queue), `sim.js` (what happens when: `day`, `work`, `loaded`, `trip_event`, `arrive`) |
| Markets | `economy.js` (prices, stock, daily step), `jobs.js` (timed selling, hired hands), `loading.js` (loading at departure, Sundries), `agent.js` (goods left for sale, 2%) |
| Towns | `world.js` (founding, population, market size, docks), `status.js` (boom, bust, hubs) |
| Travel | `routes.js` (finds roads), `travel.js` (trips, time, wear, danger, fords, ferries, passes), `events.js`, `mishaps.js` |
| Player | `fleet.js`, `purse.js` (cash rides on each wagon), `upkeep.js`, `repair.js`, `guards.js`, `combat.js`, `contracts.js`, `progression.js` and `awards.js` (levels, four skills) |
| Information | `seen.js` (last prices seen), `ledger.js`, `news.js` (the player's own log, last 100 entries) |
| Saves | `state.js`, `transfer.js` (save codes and files) |

- **Time:** whole game hours since 1 Jan 1860. One running speed: a game day is 5 real seconds. The clock stops itself on arrivals and fights. The same seed and choices always give the same world (`rngFor(seed, ...keys)`). `docs/CLOCK.md`
- **Markets:** 45 towns (27 in 1860) and 42 goods. Every unit traded moves the next unit's price. What each town makes is set by hand in `data/specialties.json`; `data/gen_economy.js` turns it into `data/economy.json`. Prices rise with distance from the source. `docs/TOWNS.md`, `docs/FREIGHT.md`, `docs/BALANCE.md`

**Roads and map.** `docs/ROADS.md`, `docs/MAP.md`
- `map/` is the frozen Western Atlas, drawn by MapLibre (`vendor/`). `src/ui/map_view.js` draws towns, wagons and routes on a canvas above it.
- Built by tools, never by hand: `data/roads.json` (`build_roads.js`), then `data/road_attrs.json` (`build_road_attrs.js`), `tiles/streams/` (`build_stream_tiles.js`) and `tiles/routes/` (`build_route_tiles.js`).
- Edited by hand: `data/road_overrides.json`, `road_regions.json`, `road_rules.json`, `road_dangers.json`, `road_passes.json`.
- Routes offered: Shortest (default), Fastest, Easiest, Safest.

**Interface.** Seven tabs: Map, Town, Holdings (Fleet, Inventory, Warehouses), News, Saloon, Schedule (contracts), Settings. Three layouts: desktop, phone portrait, phone landscape. File names that mislead: `inventory_ui.js` draws the wagon cards in Fleet, `cargo_ui.js` draws Inventory, and `holdings_ui.js` draws Warehouses.

**Saloon games.** Four separate pages in `minigames/<id>/` (packing, poker, weevil, weaving), shown in a frame while the game runs underneath. They share no code with `src/`. Packing also opens from the Town panel to load a wagon for real, with the clock held. Prizes come back by message through `saloon_ui.js`. Progress (in all but Packing) has its own browser storage and is not in the save or save codes. `minigames/README.md`

**Rules the code depends on**
- **Saves:** key `dtd_save_v3`. `migrate()` in `state.js` lists every saved field, and anything not listed is dropped on the next save. New fields with a default keep old saves working; raising `CURRENT_VERSION` discards them.
- **New engine module:** add it to the start-up lists in both `main.js` and `tools/playtest.js`.
- **New file:** add it to `PRECACHE` in `sw.js` or it will not work offline. Each release bumps `VERSION` in `sw.js` and `GAME_VERSION` in `config.js`; `MAP_CACHE` changes only with `map/`, `tiles/streams/` or `tiles/routes/`.
- **Numbers:** content is in `data/`; tuning is in each module's `TUNING` block and `config.js`.

**Tools:** `npm test` (about 6 minutes, nearly all of it the balance test), `node validate.js`, `node tools/playtest.js --strategy trader|cautious|fighter|casual` (balance bot), `tools/ui_smoke.py`, `tools/regions_preview.html` (terrain and danger areas), `tools/verify_files.js`, and the Dev Tools inside the game (open it with `?dev`; `docs/DEVTOOLS.md`).

**Limits that shape what comes next**
- **Towns cannot be changed by the player.** Population is worked out from the date and `data/towns.json`, and stays flat after 1876. Market size, docks and storage all follow from it.
- **The player can own only wagons.** There is no saved state for a home, a building or stored money.
- **The world has news but does not report it.** Booms, busts and price shocks already happen. Moods show only on the map and in the Town panel, and the cause of a price shock is never shown.
- **Town work is almost instant.** Loading is now 6 to 11 game hours for a full wagon, but at the present test speed that is about 2 real seconds. A Buckboard reaches the nearest town in about 7, and a typical 1860 town pair takes 53 (104 for a freight wagon).
- **Money comes fast.** A game year is about 30 minutes of running clock. The trader bot ends it near $84k, the casual bot near $12k (measured with town specialties, 22 Dec 2026).
- **Wagons still unlock by level,** though unlocking by capital was decided.
- **The bot does not use** agents, hired hands for selling, rerouting or wagon sales, so it cannot measure changes to them.

## Milestones (order confirmed by the owner, 22 Dec 2026)
These follow map Milestones 4.1 and 4.2. Numbers in brackets point to the To Do list below.

**Ground rules**
- One milestone at a time. New ideas go to the To Do list, not into the open milestone.
- Each one ends with a bot run, a play-through on a phone, and an update to this document.
- **Graphics (7)** are not a milestone: each milestone finishes the look of the screens it touches.
- **Saloon games (5)** are a side track: at most one small job per milestone, never a blocker.

### 5. Solid Ground (small)
**Goal:** what already exists feels finished, and changes are easy to point at.
- Quick UI fixes (1) and Dev Tools (2), both done 22 Dec 2026 and not yet released, and the map's tile seams and speed (3, also done).
- Milestone 4.2 is closed: the owner approved the ford and ferry numbers as they are (22 Dec 2026). The route list now shows the ferry fee before the wagon leaves.
- **Left:** the play-through below, then a release.

**Done when** the owner plays a full game year on phone and desktop and has no quick fixes left to list.

### 6. The Town as a Place (medium)
**Goal:** stopping in a town is an experience, not a price list.
- **Towns specialize (built 22 Dec 2026, owner's decision):** short lists of goods made, and prices that rise with distance from the source.
- **Town Locales (built 22 Dec 2026, names by the owner):** the market is five places to visit: Livestock Lot, General Store (food, cloth, medicine), Mine Camp (ore, tools), Stockpiles (lumber, fuel), Pawnbroker (luxuries, weapons). A place is big if the town is known for one of its goods. `data/locales.json`, `src/locales.js`, `src/ui/market_ui.js`.
- **Decided (owner, 22 Dec 2026):** for now every town has all five places and buys every good. Where a place has nothing on its shelves, people there still buy what you bring.
- Loading becomes something the player feels and plans around (4). **First version built 22 Dec 2026:** pack it yourself for Sundries, hire hands at 3%, or wait for the crew. The owner has played it and approved the Sundries bonus; all three now set off without "Wagons ho!".
- **Planned speed (owner):** the clock is fast now only for testing. In the finished game loading takes 1 to 2 real minutes, a short trip about 3 and a long one up to 25. Loading hours are set for a clock of about 11 real seconds a game hour (now 0.2).

**Done when** two towns feel different to trade in, and a big load is a decision.

### 7. News Worth Reading (medium)
**Goal:** the player chooses a destination because of something they heard.
- Newspapers and rumors (7) first report what the engine already does: booms, busts, shocks, foundings, closed passes.
- Rumors are gathered in town and are not always right.
- Rumors also tell the player what a distant town is known for (`data/specialties.json`). The game does not show it anywhere yet; the owner saved it for this milestone (22 Dec 2026).
- Then new economic events the player can act on (7).

**Done when** following the news beats ignoring it, but not every time.

### 8. Hang Your Hat (large)
**Goal:** the player picks a home town, and it changes how they plan.
- A formal choice to settle; a homestead that keeps money safe, stores goods and grows staples (8).
- Owned storage beside the agents. Wagons unlock by capital instead of level.
- The first real use for wealth. The Bible's $25k and $50k steps would pass inside the first game year for a strong player, so prices need setting with the bot.

**Done when** settling is a choice worth weighing, and money has somewhere to go.

### 9. Build the Town (large, the riskiest)
**Goal:** a town grows because of the player. This is the heart of the game.
- Population and economy become saved, living values instead of a formula, and run to 1890. Do this first, on its own, and measure it before adding anything.
- Investments such as a bank, a theater and a main street, each with a lasting effect on the town (8).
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
1. **Quick UI fixes** (all six done 22 Dec 2026, not yet released; the map credits moved to Settings, because some sources ask to be cited)
	 - Switch the order of "Inventory" and "Fleet" under Holdings tab. Holdings should default to "Fleet", with Inventory second, and Warehouses third.
	 - Under "Fleet", consolidate the "Repair Wagon", "Move money" and "Sell Wagon" buttons to a single line above inventory. Remove flavor text for these buttons.
	 - Add a quick (1s, with fade) "Repair wagons for $x" pop-up for when wagons are too damaged to travel.
	 - Add a quick "Wagon overloaded" pop-up (1s, with fade) when a sale is not possible due to weight or volume.
	 - Move Agent checkbox and script to the Warehouses tab of Holdings.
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


## Suggested next
1. Play through the quick UI fixes, using the Dev Tools to note what is still wrong, then release (version numbers)
2. Milestone 6: play the Town Locales, then see whether two towns feel different to trade in (the milestone's goal)

