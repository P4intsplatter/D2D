# The game clock (Dust to Dollars 2.0)

One simulation clock drives everything. Nothing in `src/` except `main.js` reads real time.

- **Unit:** whole game hours since 00:00 on 1 January 1860 (`state.clock.hour`). `src/clock.js` turns an hour into a calendar date (leap years included).
- **Speeds:** 0 Paused, 1 Normal (1 game day = 120 real seconds), 2 Fast (1 game day = 5 real seconds). Set in `CLOCK` in `src/config.js`. Speed only changes how fast real time is converted to game hours; it never changes results.
- **Queue:** `state.queue` holds pending events `{id, at, type, data}`, saved with the game. `src/scheduler.js` runs everything due up to a target hour, in order (ties in the order scheduled).
- **Handlers** live in `src/sim.js`: `day` (every midnight: market step, spoilage, free healing, contract refresh, price snapshot), `trip_event` (things on the road), `arrive`.
- **Notices:** `sim.advance()` returns what the UI must react to (`arrival`, `event`, `mishap`, `combat`, `desertion`). A `combat` notice stops the clock at that hour until the fight is settled.
- **Determinism:** random numbers come from `rngFor(seed, ...keys)` keyed by what is happening and when, never by page load. Advancing 120 days in one call gives exactly the same world as advancing hour by hour (`tests/sim.test.js`).
- **No offline progress:** a hidden or closed tab does not advance time. The driver (`createDriver`) caps a frame at 0.5 s.
- **Adding something that happens at a date:** `scheduler.register('my_type', handler)` in `sim.js`, then `schedule(state, 'my_type', hour, data)`. Handlers must be pure functions of `state`, the event and `ctx.rngFor(...)`.
- **Saves:** key `dtd_save_v2`, version 2. Frontier Freight saves are not read.

**Stopping the clock.** A fight always halts it. When a wagon arrives it also halts, if the player's "Pause when a wagon arrives" setting is on (default on; `sim.advance(state, hour, {stopOnArrival: true})`). Timed handling un-pauses the clock and re-pauses it when the work is done.
