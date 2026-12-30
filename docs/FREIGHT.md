# Markets, freight and towns (Dust to Dollars 2.0)

**Finite markets.** Every unit bought or sold moves the town's shelf and so the next unit's price (`economy.quoteLot` shows a whole lot's cost unit by unit). A town's warehouse holds `world.TUNING.storageBase + storageMult x its normal shelves` (cubic feet); a full warehouse refuses goods. The old sell-price hold, dealing tax and bank run are gone.

**Specialties (`data/specialties.json`, `docs/TOWNS.md`, after 2.0-alpha.19).** Each town makes a short list of goods, 5 on average in 1860 (it was 17), and buys in the rest. A good is cheap where it is made and dearer the farther away it is, up to 600 miles: the `near` rate in `economy.json` is the part of a town's demand met by sources close by.

**Loading and Sundries (`src/loading.js`, after 2.0-alpha.19).** Buying is instant. What was bought in a town is loaded when the wagon leaves it, unless it cost $50 or less. The player chooses:
- **Let the crew load it:** `load_hours` (data/wagons.json, for a full wagon: 6 for the Buckboard to 11 for the mule team) x `loading.TUNING.slow` (7.5: owner, 29 Dec 2026, 400% more than before; a full Buckboard takes about 45 hours, 40 real seconds) x the share of the wagon it fills, by weight or space, rounded up. The clock starts by itself, and the wagon leaves when it is loaded. Trading is off meanwhile, and loading can be stopped.
- **Hire hands:** 3% of what the goods cost, at least $5. It leaves at once, and the clock starts by itself.
- **Pack it:** the Packing the Wagon game with `bundles` (2 to 4 for a full wagon, fewer for a part load) to stow. The clock is held. Packed well, the wagon leaves at once with that many bundles of Sundries, and the clock starts by itself. Jammed or given up, the crew loads it. One try for each departure, kept in the save.

Sundries weigh nothing, take no room and are not on any market. Every town pays `loading.TUNING.sundriesPrice` a bundle, except the one they were packed in.

**Livestock alongside (`src/herd.js`, owner, 27 Dec 2026).** Animals ride on the wagon and take up room. When there is no room for the next one and there is livestock aboard already, the game offers to run it alongside: at most `herd.TUNING.max` (4) a wagon, all kinds together. They are in `w.cargo` like the rest, and `w.herd` says how many of them walk. Those weigh nothing on the wagon (`economy.cargoLoad`) and need no loading; the ferry still charges for them. They are sold first, and one goes aboard as soon as there is room (`economy.settleHerd`). At the end of each trip there is a chance of `herd.TUNING.risk` (20%) that one is lost, told in one of three stories after the arrival message and in the Daybook. Animals on the wagon are safe. **On cattle trails** (owner, 28 Dec 2026) that chance shrinks by the share of the trip's miles on them, all legs counted (`travel.trailShare`): 10% for a trip half on trails, none for one wholly on them.

**Timed handling (`src/jobs.js`).** Since loading moved to departure, this is for selling; a purchase that hits its price limit also waits here. Buying and selling are jobs queued on a parked wagon and worked one game hour at a time by the scheduler's `work` event. Each hour a wagon moves at most its `load_rate` (lb/h, `data/wagons.json`), and every wagon working in a town shares that town's `world.dockRate` (500 lb/h + 0.12 per resident), first come first served. A job with a price limit that is not met, a broke wagon, an empty shelf, a full wagon or a full warehouse waits and retries each hour. Leaving town cancels unfinished jobs (goods stay on the wagon). The map shows your wagons working (green), queued for dock room (orange) or stuck (grey) at each town.

**Cargo space.** Goods have `weight` (lb) and `volume` (cu ft); wagons have `capacity` (lb) and `volume` (cu ft). Both limits apply.

**Running costs (`src/upkeep.js`).** Each midnight every wagon pays its `wages` + `feed` (data/wagons.json) plus $0.75 per guard, from its own purse. What it cannot pay is `owed` and is settled first from the next money it earns (`purse.earn`).

**Towns and population (`src/world.js`).** Towns appear on 1 January of `founded` (data/towns.json); 27 exist in 1860. Population runs from `pop0` to the 1876 figure `pop` by a steady yearly rate and stays flat after 1876. A town's market (production, consumption, shelves) scales with population against its 1876 economy data, clamped to `world.TUNING.scaleFloor..scaleCeiling`, and its docks grow with it. Founding is announced with a `town_founded` notice.

**Tuning knobs:** `economy.TUNING` (price curve, `volume`), `world.TUNING` (scale clamp, docks, storage), wagon `load_rate`/`wages`/`feed`, `upkeep.GUARD_WAGE`. Measured with the perfect-play bot (`npm run playtest -- --hours 243`): second wagon about day 30, 80k net after one game year, levelling off near 150-170k and staying flat for 20 game years.

## Update: queue, Denver start (2.0-alpha.3)

**Stuck jobs no longer block.** A job waiting on its price, money, stock or space is skipped; the crew works the next job that can move, and the stuck one retries every hour. Jobs can be moved up or down the queue (Town and Inventory panels).

**Local agents are gone** (owner, 24 Dec 2026). A sale that cannot reach its price waits, and the goods stay on the wagon. A save that still had goods or money with an agent is paid out when it is loaded: the money, plus what the goods cost (`owedByAgents` in `src/state.js`).

**Start town.** New games begin in Denver (`START_TOWN` in `config.js`). By road in 1860: Pueblo 118 miles, Santa Fe 439, Fort Laramie 678. Since alpha.7 the dealer's cut (`sellMult`) is 0.50; since alpha.11 a game starts with $2,000 (was $800); see `docs/BALANCE.md`. On the old map (alpha.3) the perfect-play bot from Denver: second wagon about day 46, about 215k net at the peak (game year 2), settling to 140-190k for the rest of 20 game-years.

## Update: orders, rerouting, moods (2.0-alpha.4)

**Small sales are instant** (`jobs.HANDLING`; purchases always are, see Loading above). A sale worth $50 or less happens at once. A bigger one handles its first 3 items at once and puts the rest on the clock. For that rest the game asks whether to **hire hands** (3% of the order's value, minimum $5, crew about 4 times faster; offered only when it saves time) or use the wagon's own crew. Starting timed work un-pauses the clock; it pauses again when the work is finished. While the crew is working, Buy and Sell are switched off; an order stuck on its price does not lock anything.

**Quantities.** Each good has a small - n + stepper and a Max button (as many as you could buy, or all you carry). **Current Freight**, beside Contracts, holds the parked wagon's details (load, docks, warehouse, sundries, condition and repairs) and lists goods from every place at once: either "On my wagon" or "Made here", one at a time.

**Rerouting.** A wagon on the road can be sent to any founded town from where it stands (`sim.reroute`). Events already suffered stay; the rest are re-rolled for the new leg. Experience counts every leg (`travel.tripMiles`).

**Moods are slow.** Booms and busts start at 0.6% per town per day and last 30-60 game days (`economy.TUNING`). The Town panel shows it as a prosperity line, as last read in the paper (`docs/NEWS.md`). Sales never change a town's mood. Boomtown-tagged towns show Boom whenever they are not in a bust, which is why a boomtown's bust ending looks like a flip to boom. **Hub towns** (San Francisco, Salt Lake City, Denver; tag `hub` in data/towns.json) never go bust: normal or booming only.
