# Dust to Dollars: handoff (state at 2.0-alpha.10)

Paste this into a new conversation. Frontier Freight (old repo) is obsolete. Orientation only; details are in `D2D Bible.md` (§21 status, §22 decisions), `D2D - Visual Style Guide.docx`, and `docs/` (CLOCK, FREIGHT, BALANCE, CHANGELOG, TODO, SYNC_PLAN).

## What it is
A freight and trading economic simulation of the American West, 1860 to 1890, as an installable PWA for desktop and phone. Vanilla JS ES modules, no build step. 45 towns appear in their founding years. Start in Denver, 1860, with $800.
- Repo: https://github.com/P4intsplatter/D2D
- Live: https://p4intsplatter.github.io/D2D/
- Owner builds on Windows, downloads files, places them, and pushes with GitHub Desktop.

## How we work (the owner's rules)
1. Before delivering files or updates, tell the owner what he has not told you (gaps, conflicts, assumptions) and ask the decisions.
2. Deliver individual files, no zips. Name every file with its full path (`path: root/src/...`) in the reply; attachments show only file names.
3. Be concise. Explain decisions and numbers, not process. Give an honest opinion on fairness; measure with the bot before recommending numbers; flag side effects.
4. Every delivery: bump `VERSION` in `sw.js` and `GAME_VERSION` in `src/config.js`; add new files to `PRECACHE`; run `node tools/verify_files.js --write`, `npm test`, `node validate.js`. Tell the owner to run `node tools/verify_files.js` after copying.
5. Test UI in headless Chromium (Playwright) at desktop and phone sizes (`tools/ui_smoke.py`), including console errors and sideways overflow.
6. New unit tests go in `tests/*.test.js`. Keep `src/` engine modules pure: no DOM, no real time.
7. NEXT.md and SPEC.md are retired; `docs/TODO.md` and the Bible replace them.

## Lessons
- Read a file before writing it in Python; `open(p,'w')` truncates.
- Files land in wrong folders or case-clash on Windows: always give full paths; the hash list is `tools/file_hashes.json`.
- Elements refreshed every tick wipe text inputs; use buttons or steppers.
- Hidden modals exist; check `:not([hidden])`.
- The sandbox resets between conversations: clone the repo from GitHub first.

## Architecture
- Clock: whole game hours since 1 Jan 1860 (`state.clock.hour`), paused (0) or playing (2, 1 game day per 5 real seconds); speed 1 is only the bot's unit. `src/clock.js`, saved event queue `src/scheduler.js`, handlers in `src/sim.js` (`day`, `work`, `trip_event`, `arrive`). Deterministic via `rngFor(seed, ...keys)`. `sim.advance(state, hour, {stopOnArrival})`.
- Economy: `economy.js` (quoteLot, priceAt, buy/sell), `status.js` (moods, hubs), `world.js` (founding, population, marketScale), `jobs.js` (orders, hired hands, reorder), `agent.js` (2% commission), `upkeep.js`, `travel.js` (reroute), `news.js`.
- UI in `src/ui/`: hud, map_view, town_ui, cargo_ui, news_ui, fleet_ui, holdings_ui (Warehouses), saloon_ui, overview_ui, market_ui, dialog, jobs_view. Seven tabs, with Inventory, Fleet and Warehouses nested under Holdings; three layouts (desktop, phone portrait, phone landscape).
- Save key `dtd_save_v3` (version 3); saves from before the 1849 map are refused; transfer prefix `DD3`.
- Tools: `npm test`, `node validate.js`, `node tools/playtest.js --strategy trader|cautious|fighter|casual`, `tools/verify_files.js`, `tools/ui_smoke.py`.

## Decisions to remember
See Bible §22. Key: cash on wagons; small deals instant, larger timed; hired hands 3% (min $5); agents 2%; hubs (SF, Salt Lake City, Denver) never bust; arrivals always stop the clock; one clock button ("Wagons ho!" / "Wait a day"), no pause.

## Suggested next
1. World growth and history after 1876, then news and rumors from the world, then Holdings and settlement.
2. Wagon unlock by capital and infrastructure (decided, unbuilt).
3. Optional: a sharper scan of the 1849 map (map and town placement were done in alpha.7; town `x`,`y` come from `tools/place_towns.js`).
Real-device install and offline use are still unconfirmed by the owner.
