# Dust to Dollars: handoff (state at 2.0-alpha.10)

Paste this into a new conversation. Details are in `D2D Bible.md` (§21 status, §22 decisions) and `docs/` (CLOCK, FREIGHT, BALANCE, CHANGELOG, TODO, SYNC_PLAN).

## What it is
A freight and trading economic simulation of the American West, 1860 to 1890, as an installable PWA for desktop and phone. Vanilla JS ES modules. Start in Denver, 1860, with $800.
- Repo: https://github.com/P4intsplatter/D2D
- Live: https://p4intsplatter.github.io/D2D/
- Owner builds on Windows, downloads files, places them, and pushes with GitHub Desktop.

## How we work (the owner's rules)
1. Before delivering files or updates, tell the owner what he has not told you (gaps, conflicts, assumptions) and ask the decisions.
2. If providing individual files, name every file with its full path (`path: root/src/...`) in the reply; attachments show only file names.
3. Be concise. Explain decisions and numbers, not process. Give an honest opinion on fairness; measure with the bot before recommending numbers; flag side effects.
4. Every delivery: bump `VERSION` in `sw.js` and `GAME_VERSION` in `src/config.js`; add new files to `PRECACHE`; run `node tools/verify_files.js --write`, `npm test`, `node validate.js`. 
5. Test UI in headless Chromium (Playwright) at desktop and phone sizes (`tools/ui_smoke.py`), including console errors and sideways overflow.
6. New unit tests go in `tests/*.test.js`. Keep `src/` engine modules pure: no DOM, no real time.

## Architecture
- Clock: whole game hours since 1 Jan 1860 (`state.clock.hour`), paused (0) or playing (2, 1 game day per 5 real seconds); speed 1 is only the bot's unit. `src/clock.js`, saved event queue `src/scheduler.js`, handlers in `src/sim.js` (`day`, `work`, `trip_event`, `arrive`). Deterministic via `rngFor(seed, ...keys)`. `sim.advance(state, hour, {stopOnArrival})`.
- Economy: `economy.js` (quoteLot, priceAt, buy/sell), `status.js` (moods, hubs), `world.js` (founding, population, marketScale), `jobs.js` (orders, hired hands, reorder), `agent.js` (2% commission), `upkeep.js`, `travel.js` (reroute), `news.js`.
- UI in `src/ui/`: hud, map_view, town_ui, cargo_ui, news_ui, fleet_ui, holdings_ui (Warehouses), saloon_ui, overview_ui, market_ui, dialog, jobs_view. Seven tabs, with Inventory, Fleet and Warehouses nested under Holdings; three layouts (desktop, phone portrait, phone landscape).
- Tools: `npm test`, `node validate.js`, `node tools/playtest.js --strategy trader|cautious|fighter|casual`, `tools/verify_files.js`, `tools/ui_smoke.py`.


## Suggested next
1. Integration of new map assets showing routes, political boundaries and water features.
2. Create route following mechanisms for the player's wagon
3. Create variability in routes that accounts for water, weather, and elevation.
4. Begin incorporating Saloon games to keep players busy during longer routes.