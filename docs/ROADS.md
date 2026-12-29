# Road attributes (Milestone 4.2): plan

Status: **release 1 (alpha.16) built**, 21 Dec 2026: terrain areas, road classes, speed and wear per stretch, Shortest / Fastest / Easiest routes. Its faster early game (`docs/BALANCE.md`) is accepted by the owner until the fords in alpha.19.

**Release 2 (alpha.17) built**, 21 Dec 2026: danger areas by period (`data/road_dangers.json`, 25 areas: 14 unrest, 11 outlaw), events from the road's danger, unrest delays, the Safest route. The area list was approved by the owner (21 Dec 2026); review it in `tools/regions_preview.html` (Dangers, with a year slider). Releases 3 and 4 are built (see below).

**Release 3 (alpha.18) built**, 21 Dec 2026: 8 passes close in January and February (those that cut a region off), the Carson route in November to April (it has a detour), South Pass never. Route list and trip say "X Pass is snowed in. No road until March." Wagons that reach a shut pass wait there. Owner kept Jan-Feb after measuring (docs/BALANCE.md). The map marks every shut road along its closed length (since 27 Dec 2026 with a red bar at each way in and small x's between them), including a pass that will be shut when the wagon gets there (22 Dec 2026). Passes listed in data/road_passes.json; review the list and the summits in tools/regions_preview.html.

**Release 4 (alpha.19) built**: fords where roads cross mapped rivers (184 on 98 edges, sized by river rank: 1-3 large, 4-6 medium, 7-10 small; `fords` in data/road_attrs.json), two ferries (edges 4276 Galveston Bay and 4328 Columbia, `ferries`), each priced per cwt of cargo. Ford hours, snowmelt and the ferry rate are in data/road_rules.json (approved by the owner, 22 Dec 2026). A closure-forced detour wears half (`wear.detour`). Waits at fords and passes count in the quote and in planned times. Fords are not yet drawn on the map.

**New roads (28 Dec 2026):** the owner's drawn roads replaced the atlas's (`docs/MAP.md`, Roads). Classes come from the drawing. Now 169 fords on 86 edges, and the same two ferries, found by name. `tools/build_roads.js` fills in the edges of each pass from its `sources` and its summit, and a pass now shuts about 5 km of road each way of the summit, not the whole stretch between junctions. Monida Pass shuts road 79, which crosses the divide about 26 km from the listed summit. Raton Pass no longer cuts New Mexico off: another road goes round it. Cattle trails are often shorter but rougher and riskier; what speaks for them besides distance is livestock, which is lost less often there (`docs/FREIGHT.md`).

**Each road's danger and weather (29 Dec 2026):** set by the owner on the drawing page, road by road, and used in travel. The numbers are in `src/road_settings.js`, which the game and the page's Try a trip share; `tests/road_plan.test.js` checks that both give the same routes and figures. `tools/build_road_attrs.js` puts the settings in each edge's class label, `class|danger|weather|hard`.
- **Danger** (outlaws and unrest): patrolled keeps a quarter of what the country has there, usual all of it, risky adds 0.8 a km and notorious 2.
- **Weather** (hot, cold, wet, open plains, or as the land is; mild, usual or severe) goes by the month the wagon leaves. It takes the place of the flat weather danger by terrain. Weather above the usual also slows and wears a wagon, 12% for each step.
- **The Safest route** keeps danger low and counts the weather for 15%. Weather is much the same everywhere and used to drown out the rest.
- The route list has a word for each, "danger high, weather fair", by the chance of it on the whole trip, after trailcraft.
- What happens on the road follows its weather (a road set to cold has mountain weather), and outlaws follow the ground. A weather event is still picked without regard to the month, so a blizzard can come in July on the plains.
- Trips under way in older saves have no settings on their road: usual danger, and the weather of the land.

Owner's decisions for release 2 (21 Dec 2026):
- The Indian Wars appear as **unrest**: in documented war years, roads through contested country bring delays (Army road closures, escort waits, wagons gathering to go on together), **never fights**. Fights stay outlaws only.
- **Fewer fights** (owner, 21 Dec 2026): all outlaw danger was halved after the first measurement (fights rose about 45%), so a trip meets outlaws about as often as in alpha.16.
- **Main roads are safer**: outlaw and unrest danger ×0.7 on the five National Historic Trails (forts, stage stations).
- **River events are still paused** in alpha.19. Fords now sit at real crossings, but re-enabling river events is the owner's call.
- Danger is shown on each route as a **word**: low, fair, high, very high.

How it works:
- Each km of road carries danger: weather by terrain (plains 1, desert 1, mountain 1.3, forest 1.1), outlaws 0.2 everywhere (an outlaw area's level replaces it: 0.65 to 1.25), unrest at an area's level in its years. Outlaw and unrest ×0.7 on main roads.
- Chance of trouble on a trip = 1 − exp(−rate × danger km), rate 0.00125, so the bot's median trip keeps 40% (`docs/BALANCE.md`). Trailcraft takes 7.5% of the chance a level (the old 3 points of 40%), never below a quarter. A second event at a quarter of the chance, as before (10% of 40%).
- What happens: weather, outlaws or unrest in proportion to the road's danger of each; weather and outlaws by a terrain picked in proportion to the road's weather danger.
- Unrest events add a wait (`delay_h`): the wagon stands still and arrives later; a reroute during a wait keeps what is left of it.
- Safest = least danger in all. The network has few real alternatives and the areas are large, so Safest is another road for 65–77% of town pairs but saves only 1–4% of the danger (mostly by keeping to main roads). Leaving weather out of the search, or main roads at ×0.5, changed little.
- Trips saved before alpha.17 roll events as before (flat 40%, by the destination's terrain).

Built differently from the plan below: no per-period danger "plus terrain" table; terrain enters through weather danger. Events still fire at a random point of the trip (25–70% of the way, a second at 72–92%), not at the place on the road whose danger picked them.

Not changed, found while building: weather events' slowdowns (`speed_mult`) never move a trip's arrival; they only slow a reroute quote while they last. Only unrest delays move the arrival.

Built differently from the plan below:
- Terrain areas have no swamp (none of the game's roads needed it); 37 areas: mountain, desert, forest, plains elsewhere.
- Road class: fictional gameplay trails count as wagon roads, not trails (they are drawn as wagon roads on the map); trails are the cattle trails.
- `routes.js` takes a weight function (`find(year, from, to, weight)`); no `src/road_costs.js` module, since time and wear live in `travel.js`.
- Wear is charged on arrival (or at reroute for the stretch travelled), not continuously.

Owner's decisions (20 Dec 2026):
1. Winter **closes mountain passes completely**.
2. Road limits **slow big wagons**; they never forbid a wagon.
3. Ferry fees **depend on the load**.
4. The **Buckboard pays no transportation costs**, and costs scale up with the wagon. That includes daily wages and feed, which are $0 from 2.0-alpha.15 (21 Dec 2026).

## What the map gives, and what it doesn't
- (Before the drawn roads.) Each of the 3,631 road edges in `data/roads.json` has: mode (wagon or cattle), basis (historic or fictional), years, km, a source key.
- Two edges carry a crossing: the Galveston Bay ferry and the Columbia River crossing.
- **No elevation, slope or surface.** Terrain, snow and water depth in `map/` are images. `map/data/rivers.geojson` holds river lines that can be intersected with roads.
- Today a trip's speed uses the **destination town's** terrain for the whole road (`travel.js speedFor`).

So per-road facts have to be built, the same way `data/roads.json` is: from frozen map files plus a small hand-made game file, by a tool, never by hand.

## Data (three files; `map/` stays untouched)
| File | Made by | Holds |
|---|---|---|
| `data/road_regions.json` | hand (reviewed by the owner) | Terrain polygons (mountain, desert, forest, swamp; plains is the default), and named **passes**: a short polygon around each, with the months it is closed. |
| `data/road_attrs.json` | `tools/build_road_attrs.js` (`--check` in `validate.js`) | Per edge: km in each terrain, river crossings (km along, river name, size from the map's river class), pass id if any, road class. |
| `data/road_rules.json` | hand (tunable numbers) | Road-class speed factors by wagon size, ford delays by river size and month, ferry rate, and pass months if they move out of the regions file. |

Each wagon in `data/wagons.json` gets one new number, `road_cost_scale`: the share of every new road cost it pays.

| Wagon | Capacity | `road_cost_scale` (decided) |
|---|---|---|
| Buckboard | 800 | **0** (no road costs, no slowing from road limits, no wages or feed; it still wears like any wagon) |
| Farm wagon | 1,800 | 0.25 |
| Stagecoach | 1,600 | 0.25 (light load, built for roads) |
| Freight wagon | 3,600 | 0.5 |
| Conestoga | 5,200 | 0.75 |
| Twenty-mule team | 7,500 | 1.0 |

The existing `terrain_mult` stays as it is: it is the wagon's own speed over the ground, not a road cost. What changes is that it is applied **per km of each terrain along the road**, not to the destination's terrain.

## Rules
### Road class (capacity)
Three classes, from data the map already has:
- **Trail:** cattle trails and fictional gameplay trails.
- **Wagon road:** historic wagon roads.
- **Main road:** named trunk roads (Santa Fe Trail, Oregon–California Trail, Butterfield/Overland mail, Mullan Road...), picked by source key in `road_rules.json`.

Slowdown = class penalty × `road_cost_scale`. Proposed starting penalty: trail 30%, wagon road 10%, main road 0%. So a twenty-mule team is 30% slower on a trail, a freight wagon 15%, a Buckboard never.

### Seasons (passes close completely)
- Each pass has closed months, for example the Sierra Nevada crossings November to April, the Rockies passes December to March, Raton Pass January to February. The list is drawn up with the regions file for the owner to approve.
- Closures are known in advance, so **the route planner never sends a wagon onto a pass it would reach while closed.** It takes another road if one is open, or says "No road until April" with the month it reopens. No wagon gets stranded on the road.
- A reroute uses the same rule from where the wagon is.
- The map shows closed passes (a mark on the road) in the months they are closed.

### River crossings
- **Ferries** (Galveston Bay, Columbia, and any later): fee = rate × load in hundredweight × `road_cost_scale`, paid from the wagon's purse when the trip starts. It is shown in the trip quote. A Buckboard crosses free; an empty wagon pays nothing.
- **Fords** (roads crossing a mapped river without a ferry): a delay in hours by river size, longer in the snowmelt months (May–June), × `road_cost_scale`. A Buckboard is not delayed.

### Dangers and wear along the road
Today a trip has one flat chance of an event (40%, less with trailcraft), picked by the **destination's** terrain, whatever the road's length; a wagon wears only when an event damages it. For route choice to mean something, both are measured along the road:
- **Danger:** each region in `road_regions.json` gets a danger level by period (for example Comanche country until the mid-1870s, outlaw country later), plus terrain. A trip's event chance grows with the miles it spends in dangerous country, and events are picked by the terrain where they happen, not at the destination.
- **Wear:** every mile costs a little wagon health, by road class and terrain (a mountain trail wears more than a main road on the plains). Ford crossings add wear.
- **Passability:** passes closed for the season, and fords in the snowmelt months.

### Routing (decided 21 Dec 2026)
- **Autoroute takes the shortest open road**, even if it is rougher or more dangerous. That is what a player gets by picking a town, and what hired hands and the bot use.
- **The player can choose another route** before setting off, and again when rerouting on the road. The trip quote lists up to four alternatives next to the shortest, found by the same planner with different weights:
  - **Shortest** (the default).
  - **Fastest:** less time on good roads and easy ground.
  - **Easiest on the wagon:** least wear.
  - **Safest:** least time in dangerous country.
  - **Another way** (23 Dec 2026): a road over different ground, such as round the south of Mount Hood from Portland to The Dalles. Listed only when it is at most 40% longer than the shortest and at least half of it is more than 5 km from every road above (`OTHER_WAY` in `travel.js`). It can be worse on every measure; it is there for the player to choose.

  Routes that are the same choice are merged ("Shortest and safest"): the same road, or roads that stay within 5 km of each other for 90% of the way and differ by no more than 5% in time (or an hour), one point of wear and three points of danger (`SAME_CHOICE`). The map itself still draws both roads. Each option shows miles, days, ferry fees, expected wear, a danger rating, and passes or fords on the way. The map draws the picked option.
- A closed pass is never on any option. If every road is closed, the quote says when the first one reopens.
- The chosen road is saved with the trip, as today, so a route is never changed behind the player's back.
- `routes.js` stays pure: `find(year, month, from, to, weight)`, with the memo keyed on all five.

## Engine changes
- `src/routes.js`: open edges by year **and month**; a weight (distance, time, wear or danger) for each search; returns the edge list so travel can sum segments.
- `src/travel.js`: ETA = sum over the road's segments of km ÷ (wagon speed × terrain × road class) + ford delays. `quote` returns the options; `startTrip` and `reroute` take the chosen one (the shortest if none is given). Ferry fee charged in `startTrip`. Saved trips keep their road, ETA and fees, so old saves load unchanged.
- `src/events.js`: event chance from the trip's danger, and terrain from where the event happens on the road.
- Wear charged as the wagon moves (`repair.js` already heals and repairs).
- New pure module `src/road_costs.js` for the rules, with unit tests in `tests/road_costs.test.js`.
- Bot (`tools/playtest.js`): plans with the same quote, so it sees closures and fees.

## UI
- Trip quote (town panel, map pick): the route options, each with miles, days, ferry fee, wear, danger, "crosses Raton Pass", or "closed until April". The layout is shown to the owner before it is built (visual change).
- Map: the picked option is drawn; the others show faintly while the quote is open.
- Map: closed-pass marks by month; road class shown as line weight is optional and needs the owner's OK (visual change).

## Delivery, in four releases
1. **alpha.16, terrain, road class and route choice:** regions file (terrain), build tool, speed and wear per segment, `road_cost_scale`, shortest autoroute plus the Fastest and Easiest options in the quote.
2. **alpha.17, dangers:** danger regions by period, events along the road, the Safest option.
3. **alpha.18, seasons:** passes, monthly closures, planner and map marks.
4. **alpha.19, rivers (built):** ferry fees, fords, snowmelt. Numbers approved by the owner, 22 Dec 2026.

Each release: bot measurement against `docs/BALANCE.md` (4 strategies × 12 h, seeds 6–15). The goal is that the first game year stays within 10% of alpha.15: if it drops further, the penalties come down before any other number moves.

## Open questions for the owner
1. ~~Buckboard wages and feed~~: decided, free (done in 2.0-alpha.15).
2. ~~Stagecoach share~~: decided, 0.25, with the farm wagon (21 Dec 2026).
3. ~~Fastest or shortest~~: decided, autoroute takes the shortest; the player can pick a faster, easier or safer route.
4. The pass list and months are drawn up in release 3 for your review. Any passes you already want in or out?
5. ~~Wear per mile~~: decided, every wagon wears, the Buckboard included; wear is not scaled by `road_cost_scale` (21 Dec 2026).
6. ~~Events by danger~~: decided, tuned so the median trip (by the bot's trips) keeps today's 40% chance before trailcraft; dangerous roads above it, safe ones below (21 Dec 2026).
