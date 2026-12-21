# Dust to Dollars: handoff (state at 2.0-alpha.19)

Paste this into a new conversation. Details are in `D2D Bible.md` (§18 status, §19 decisions) and `docs/`: MAP, ROADS, CLOCK, FREIGHT, BALANCE, CHANGELOG, TODO, SYNC_PLAN.

## What it is
A freight and trading economic simulation of the American West, 1860 to 1890, as an installable PWA for desktop and phone. Vanilla JS ES modules. Start in Denver, 1860, with $2,000.
- Repo: https://github.com/P4intsplatter/D2D
- Live: https://p4intsplatter.github.io/D2D/
- Owner builds on Windows, downloads files, places them, and pushes with GitHub Desktop.

## How we work (the owner's rules)
1. Before delivering files or updates, tell the owner what he has not told you (gaps, conflicts, assumptions) and ask the decisions.
2. If providing individual files, name every file with its full path (`path: root/src/...`) in the reply; attachments show only file names.
3. Be concise. Explain decisions and numbers, not process. Give an honest opinion on fairness; measure with the bot before recommending numbers; flag side effects.
4. Every delivery: bump `VERSION` in `sw.js` and `GAME_VERSION` in `src/config.js` (bump `MAP_CACHE` in `sw.js` only when `map/` or `tiles/streams/` change); add new files to `PRECACHE`; run `node tools/verify_files.js --write`, `npm test`, `node validate.js`.
5. Test UI in headless Chromium (Playwright) at desktop and phone sizes (`tools/ui_smoke.py`), including console errors and sideways overflow.
6. New unit tests go in `tests/*.test.js`. Keep `src/` engine modules pure: no DOM, no real time.
7. Never edit `map/`: it is the frozen Western Atlas (Milestone 4.1 Revision 1, `docs/MAP.md`). Derived data is rebuilt by tools (`node tools/build_roads.js`, `node tools/build_stream_tiles.js`); never edit `data/roads.json` or `tiles/streams/` by hand.

## Architecture
- Clock: whole game hours since 1 Jan 1860 (`state.clock.hour`), paused (0) or playing (2, 1 game day per 5 real seconds); speed 1 is only the bot's unit. `src/clock.js`, saved event queue `src/scheduler.js`, handlers in `src/sim.js` (`day`, `work`, `trip_event`, `arrive`). Deterministic via `rngFor(seed, ...keys)`. `sim.advance(state, hour, {stopOnArrival})`.
- Economy: `economy.js` (quoteLot, priceAt, buy/sell), `status.js` (moods, hubs), `world.js` (founding, population, marketScale), `jobs.js` (orders, hired hands, reorder), `agent.js` (2% commission), `upkeep.js`, `news.js`.
- Map and travel:
  - `map/` holds the frozen atlas assets, with MapLibre GL in `vendor/`.
  - `src/routes.js` (pure) finds the shortest open road in a year from `data/roads.json`, or the cheapest by a weight (time or wear). Since 2.0-alpha.15 roads that cross join at junctions the build adds (`docs/MAP.md`, "Crossroads").
  - `travel.js` runs trips along it: `trip.road` is saved with the trip, positions are [lon, lat], distances are road miles, and reroutes leave from mid-road.
  - Road attributes (`docs/ROADS.md`): `data/road_attrs.json`, built by `tools/build_road_attrs.js` from `roads.json`, `road_regions.json` (terrain), `road_rules.json` (classes, wear) and `road_dangers.json` (danger areas by period); rebuild after `build_roads.js`. Since 2.0-alpha.16 `travel.js` times each stretch by terrain and class and charges wear; since 2.0-alpha.17 a trip's events come from its road's danger (weather, outlaws, war-year unrest that delays but never fights), and unrest waits push the arrival back. `quote` lists Shortest, Fastest, Easiest and Safest routes, each with wear and a danger word.
  - `src/ui/map_view.js` draws the atlas through MapLibre and puts the game's canvas of towns, wagons and badges on top. The base follows the game date. Streams come from the game's vector tiles in `tiles/streams/`, not the map's GeoJSON; the map draws at most at 2× and the canvas redraws only on change (`docs/MAP.md`, "Performance").
- UI in `src/ui/`: hud, map_view, town_ui, cargo_ui, news_ui, fleet_ui, holdings_ui (Warehouses), saloon_ui, overview_ui, market_ui, dialog, jobs_view.
  - Seven tabs, with Inventory, Fleet and Warehouses nested under Holdings.
  - Three layouts: desktop, phone portrait, phone landscape.
- Tools: `npm test`, `node validate.js`, `node tools/build_roads.js`, `node tools/build_road_attrs.js [--check]` (preview the terrain and danger areas at `tools/regions_preview.html`), `node tools/build_stream_tiles.js [--check]`, `node tools/playtest.js --strategy trader|cautious|fighter|casual`, `tools/verify_files.js`, `tools/ui_smoke.py`.

## To Do
1. **The map's 30 extra settlements.** Make them trading towns: Spokane Falls, Tacoma, Pendleton, Astoria, Butte, Missoula, Lewiston, Virginia City NV, Reno, Ogden, Rawlins, Leadville, Durango, Stockton, San Diego, Fresno, Phoenix, Tombstone, Las Vegas NM, Abilene KS, Kansas City MO, St. Joseph, Houston, Dallas, Laredo, Chihuahua, Paso del Norte, Hermosillo, Guaymas and Monterrey.
   - They need population, economy (`gen_economy.js`), flavor text and terrain. The map deliberately gives them no population.
   - Until then they are road junctions only.
   - Check against the 2.0-alpha.7 swaps: Virginia City NV and Ogden were removed then and are among the 30.
2. **Check the map on a real Android phone.** 2.0-alpha.12 tiled the streams, capped drawing at 2×, switched off hidden terrain and cut overlay redraws (`docs/MAP.md`, "Performance"); this was measured only in a desktop browser at phone size.
   - Measure on the owner's phone over USB (`chrome://inspect`): start-up, panning, battery over a long trip.
   - If still slow: tile `routes.geojson` (6.6 MB) the same way, or a lighter "battery saver" base. Wagons move in steps twice a second (the clock ticks every 0.5 s); smooth motion would cost redraws again.
3. **Recovering from $0.** Roads were rebalanced in 2.0-alpha.11 ($2,000 start; Denver–Pueblo and Pueblo–Las Vegas open in 1860 through `data/road_overrides.json`; numbers in `docs/BALANCE.md`). Still open:
   - A player at $0 with one wagon can only sell a wagon, at a third of its price. Decide whether to add a safety net, such as a small loan in Denver.
   - Teach the bot (`tools/playtest.js`) to sell a spare wagon, so it measures real dead ends rather than its own limit.
   - The first game year still ends about 15% below the straight-line game. Decide whether that is right for the bigger world.
4. **Milestone 4.2 road attributes.** Planned in `docs/ROADS.md` (four releases: terrain, road class and route choice; dangers; seasons; rivers). Release 1 is done in 2.0-alpha.16; its faster early game (`docs/BALANCE.md`) is accepted until the fords in alpha.19, which should slow the roads into river towns again; measure then. Release 2 (dangers, Safest) is done in 2.0-alpha.17; the owner approved its danger areas and asked for fewer fights, so all outlaw danger was halved (`docs/BALANCE.md`). alpha.18 (seasons) and alpha.19 (rivers) are built: 8 passes close January and February, the Carson route November to April (data/road_passes.json; see docs/ROADS.md). alpha.19 is built with placeholder ford and ferry numbers, for the owner to set after playing through. Autoroute takes the shortest road; the player can pick a faster, easier or safer one. Decided: winter closes passes completely; road limits slow big wagons; ferry fees depend on the load; the Buckboard pays no road costs and no wages or feed, and costs scale up by wagon (shares in that file, Stagecoach 0.25). Every wagon wears per mile, the Buckboard included. Events follow the road's danger, tuned so the median trip keeps today's 40%. Only the pass list is open (drafted in alpha.18). Keep the tunable numbers out of `map/`.
5. Rail, river and coastal shipping as paid services; dynamic openings, upgrades and closures that never overwrite source dates.
6. Playwright is not installed on the owner's machine. Install it (`pip install playwright`, `playwright install chromium`) to run `tools/ui_smoke.py`; 2.0-alpha.11 was checked in the desktop app's browser instead.
7. Before any commercial release, review railroad-source redistribution rights (`docs/MAP.md`).

## Suggested next
1. Road attributes (To Do 4): alpha.18 seasons is committed (0199dd8c). alpha.19 rivers is committed on local main (ffd347f3 code, c28a4bad docs) and NOT pushed. Next: the owner plays through and sets the ford hours and ferry rate (data/road_rules.json, placeholders); the owner reviews the pass list; River events stay paused until the owner decides; push when ready.
2. Recovering from $0 (To Do 3).
3. Saloon games to keep players busy on longer routes.
