# The game clock (Dust to Dollars 2.0)

One simulation clock drives everything. Nothing in `src/` except `main.js` reads real time.

- **Unit:** whole game hours since 00:00 on 1 January 1860 (`state.clock.hour`). `src/clock.js` turns an hour into a calendar date (leap years included).
- **Speeds:** 0 Paused, 1 (1 game day = 120 real seconds): a game of Idle Pursuits is open and no wagon is on the road, 2 (1 game day = 5 real seconds): a day whiled away or goods being handled, with no wagon on the road, 3 (1 game day = 20 real seconds): a wagon is on the road or being loaded (owner, 27 Dec 2026: travel is to take four times as long as it did). `pace()` in `main.js` picks between 2 and 3. Set in `CLOCK` in `src/config.js`. Speed only changes how fast real time is converted to game hours; it never changes results.
- **Queue:** `state.queue` holds pending events `{id, at, type, data}`, saved with the game. `src/scheduler.js` runs everything due up to a target hour, in order (ties in the order scheduled).
- **Handlers** live in `src/sim.js`: `day` (every midnight: market step, spoilage, free healing, contract refresh, price snapshot), `trip_event` (things on the road), `arrive`.
- **Notices:** `sim.advance()` returns what the UI must react to (`arrival`, `event`, `mishap`, `combat`, `desertion`, `stock_lost`). A `combat` notice stops the clock at that hour until the fight is settled.
- **Determinism:** random numbers come from `rngFor(seed, ...keys)` keyed by what is happening and when, never by page load. Advancing 120 days in one call gives exactly the same world as advancing hour by hour (`tests/sim.test.js`).
- **A journey goes on while you are away** (owner, 29 Dec 2026). With a wagon on the road or being loaded and the clock running, real time counts while the page is hidden, closed or behind the title screen. `tick()` in `main.js` catches up on all of it when the player is back, an hour at a time, and stops where it would have on screen: at the first arrival, or at a fight. What was left when a fight came passes once it is over. The save keeps the real time the clock has run up to (`state.clock.at_ms`). Nothing else progresses: a day whiled away, handling, or a game of Idle Pursuits in town is capped at 0.5 s a frame, and an imported save goes on from where it was.
- **Adding something that happens at a date:** `scheduler.register('my_type', handler)` in `sim.js`, then `schedule(state, 'my_type', hour, data)`. Handlers must be pure functions of `state`, the event and `ctx.rngFor(...)`.
- **Saves:** key `dtd_save_v2`, version 2. Frontier Freight saves are not read.

**Stopping the clock.** A fight always halts it. A wagon's arrival always halts it (`sim.advance(state, hour, {stopOnArrival: true})`). Timed handling starts the clock and stops it when the work is done. `settleClock()` in `main.js` stops a clock that has no reason to run.

**Starting the clock.** There is no clock button and no pause button (owner, 27 Dec 2026). Time runs:
- from the moment a wagon is sent or rerouted until one arrives (`setOff()` in `main.js`), loading included;
- when the player presses "Just while away some hours..." at Idle Pursuits (`api.whileAway()`): until a wagon arrives, or 24 hours if none is on the road;
- while a game of Idle Pursuits is open (`api.playing()`): at speed 1 in town, at speed 3 with a wagon on the road. After an arrival it stays stopped until the player does something. Packing a wagon holds the clock;
- when a save opens with every wagon on the road.

**Waiting for a trip.** `holdUp()` in `main.js` says why a parked wagon cannot leave: a pass is snowed in, the wagon is too damaged (one night in town is always enough), it is being loaded for somewhere else, or there is no road yet. The first two are remembered (`waiting`), shown at Idle Pursuits, and checked every midnight: once the trip can start, the clock stops and the player is told.

**Snowed-in towns.** In January and February these have no way out at all until 1 March (checked for eight years between 1860 and 1885): Eureka, Virginia City MT, Fort Benton, Boise and Evanston, some of them only until a neighbour is founded. Time can always be passed there, so it is a long wait (up to 59 presses, about 5 minutes) and not a dead end. The player is warned before sending a wagon there: `travel.snowedIn(town, arrival hour)` gives the last day it can leave and the day it can leave again, when snow shuts the town in within `SNOW_NOTICE` (14) days of arriving. The warning (`snowNote` in `src/ui/town_ui.js`) is on the route strip and in the Town page's routes. The wait itself was left as it is (owner, 27 Dec 2026).
