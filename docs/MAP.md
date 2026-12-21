# The map

## Source: the map freeze
`map/` and `vendor/` are the `public/map/` and `public/vendor/` folders of **Dust-to-Dollars-Map-Milestone-4.1-Revision-1.zip**, copied unchanged.
- Archive SHA-256: `3e7cece427af7a35d96731043a2b26c6cacb96d510d954218384be080e7c351d`
- 23,161 files, about 92 MB: terrain and seasonal relief tiles to zoom 10, water, dated borders, the period's roads, fonts, sprites.
- The atlas's own `index.html`, `atlas.js` and `atlas.css` are not used. `src/ui/map_view.js` loads the same style.
- The build pipeline, its sources and its validation reports stay in the ZIP. Keep the ZIP: it is the only rebuild input. Source credits are in `map/attribution.json` and in the map's (i) button.

**Do not edit files in `map/`.** If the map changes, a new freeze replaces the folder as a whole. Then run `node tools/build_roads.js` and `npm test`.

## How the game uses it
- **Base map:** MapLibre GL draws the atlas style. The atlas's own town layers are dropped, because the game draws its own towns, wagons and badges on a canvas above it. The base follows the game date:
  - Borders: the snapshot in force on the game day.
  - Snow: the month's winter weight.
  - Roads, rail, rivers and coastal lines: those open in the game year.
- **Towns:** the game's 45 towns use the map's ids, positions and founding years (`validate.js` checks this). The map's other 30 settlements are not markets yet.
- **Roads:** `tools/build_roads.js` builds `data/roads.json` from `map/data/route-graph.json`, `routes.geojson` and `towns.geojson`. `validate.js` fails if it is out of date. `src/routes.js` finds the shortest open road for a given year.
  - **Modes:** wagon roads (historical, plus the fictional freight trails and connectivity corridors) and cattle trails. Rail, river and coastal routes are drawn but not used.
  - **Junctions:** lines join only where the graph says so: a shared node of the same mode, or a town. Wagons change between a wagon road and a cattle trail only at a town. A town is a junction from its founding/reference year, including the 30 the game does not trade at. Virginia City MT and Elko depend on that.
  - **Years:** an edge is open in `fromYear <= year < toYearExclusive`. A trip keeps the road it started on.
  - **Distance:** the map's km, shown as miles. Shapes in `roads.json` are thinned to about 200 m to keep saves small; distances are not re-measured.
  - **Reroute:** the wagon carries on, or turns back to a junction on its road, then takes the shortest open road.
- **Speed and time** are unchanged: wagon speed, the destination's terrain, skills and trail events. The map's terrain, snow and water depth are pictures, not measured slopes or speeds.

## Connectivity (game towns)
| Year | Wagon-connected |
|---|---|
| 1860 | 23 of 27 together; Fort Worth, San Antonio and Galveston as their own group; Yankton with no road |
| 1861 onward | every founded game town |

## Game overrides (`data/road_overrides.json`)
The game may open a **fictional gameplay trail** (basis `gameplay-corridor`) in another year than the map gives. `tools/build_roads.js` applies the change when it builds `data/roads.json`, moves the town access that opened with the trail, never earlier than the town's founding, and refuses any road that is not a fictional trail. The map view shows the trail from the same year. Documented historical dates are never moved, and `map/` is never edited.

| Trail | Map | Game | Why |
|---|---|---|---|
| Denver–Pueblo | 1861 | 1860 | balance, 2.0-alpha.11 |
| Pueblo–Las Vegas NM | 1862 | 1860 | balance, 2.0-alpha.11 |

With these, Denver in 1860 reaches Pueblo at 118 mi, Santa Fe at 439 mi and Fort Laramie at 678 mi. On the map's own dates Denver's only 1860 roads run northeast and Santa Fe is a 3,584-mi detour; `tests/routes.test.js` checks both.

## Not done (Milestone 4.2 and later)
- Road attributes: grades, seasonal closures, capacity, cost.
- The Galveston Bay ferry and the Columbia River crossing (`roads.crossings`): marked but not yet priced or slowed.
- Rail, river and coastal shipping as paid services; player-built or upgraded roads; closures.
- Railroad source redistribution rights are unverified for commercial release.
