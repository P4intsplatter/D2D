# The map

## Source: the map freeze
`map/` and `vendor/` are the `public/map/` and `public/vendor/` folders of **Dust-to-Dollars-Map-Milestone-4.1-Revision-1.zip**, copied unchanged.
- Archive SHA-256: `3e7cece427af7a35d96731043a2b26c6cacb96d510d954218384be080e7c351d`
- 23,161 files, about 92 MB: terrain and seasonal relief tiles to zoom 10, water, dated borders, the period's roads, fonts, sprites.
- The atlas's own `index.html`, `atlas.js` and `atlas.css` are not used. `src/ui/map_view.js` loads the same style.
- The build pipeline, its sources and its validation reports stay in the ZIP. Keep the ZIP: it is the only rebuild input. Source credits are in `map/attribution.json` and on the Settings screen (`src/ui/settings_ui.js`).

**Do not edit files in `map/`.** One exception, made by the owner: the border scraps cut from `political-boundaries.geojson` (see Border scraps below). If the map changes, a new freeze replaces the folder as a whole. Then run `node tools/build_roads.js`, `node tools/build_stream_tiles.js`, `node tools/build_route_tiles.js` and `npm test`.

## How the game uses it
- **Base map:** MapLibre GL draws the atlas style. The atlas's own town layers are dropped, because the game draws its own towns, wagons and badges on a canvas above it. The base follows the game date:
  - Borders: the snapshot in force on the game day.
  - Snow: the month's winter weight.
  - Roads, rail, rivers and coastal lines: those open in the game year.
- **Towns:** the game's 45 towns use the map's ids, positions and founding years (`validate.js` checks this). The map's other 30 settlements are not markets yet.
- **Roads:** `tools/build_roads.js` builds `data/roads.json` from `map/data/route-graph.json`, `routes.geojson` and `towns.geojson`. `validate.js` fails if it is out of date. `src/routes.js` finds the shortest open road for a given year.
  - **Modes:** wagon roads (historical, plus the fictional freight trails and connectivity corridors) and cattle trails. Rail, river and coastal routes are drawn but not used.
  - **Junctions:** lines join where the graph says so (a shared node of the same mode, or a town), and, since 2.0-alpha.15, where two roads cross. A town is a junction from its founding/reference year, including the 30 the game does not trade at. Virginia City MT and Elko depend on that.
  - **Crossroads (2.0-alpha.15):** where two wagon roads or cattle trails cross on the map, or a road's dead end stops within 1 km of another road, `tools/build_roads.js` joins them at a new node. Wagon roads and cattle trails join each other there too. Rules:
    - Never within 5 km of a settlement: towns are junctions on their own terms, from their founding.
    - Never on a ferry crossing.
    - Crossings closer than 300 m become one junction.
    - Each road is split at the junction, and each piece gets its share of the map's km by its length along the line, so the map's total km per road is unchanged.
    - The new nodes are numbered after the map's own (`roads.firstJunction`), so saved trips keep their junction names.
    - Rail, river and coastal lines are not used by wagons and never join.
    - 333 junctions. No route between game towns got longer. Of 946 town pairs in 1875, 825 got shorter, by a median 5%. Denver–Fort Laramie in 1860 went from 678 to 328 mi (the Denver trail crossed the emigrant road near Julesburg without joining it); Denver–Salt Lake City from 1,463 to 1,112 mi; Denver–Virginia City MT in 1865 from 1,738 to 1,006 mi.
    - Where the Oregon and California trail variants braid along the Platte they cross each other about twenty times, and each crossing is a junction: wagons may switch between parallel ruts.
  - **Years:** an edge is open in `fromYear <= year < toYearExclusive`. A trip keeps the road it started on.
  - **Distance:** the map's km, shown as miles. Shapes in `roads.json` are thinned to about 200 m to keep saves small; distances are not re-measured.
  - **Reroute:** the wagon carries on, or turns back to a junction on its road, then takes the road the player picked (the shortest unless they pick another).
- **Speed, time and wear** (2.0-alpha.16, `docs/ROADS.md`): each stretch of road is timed at the wagon's speed for the terrain it crosses, slowed on wagon roads and trails for heavier wagons, plus skills and trail events. Every road wears the wagon a little, by road class and terrain. The map's terrain, snow and water depth are pictures, not measured slopes, so terrain comes from hand-drawn areas:
  - `data/road_regions.json` (37 areas, reviewed by the owner in `tools/regions_preview.html`): mountain, desert or forest; everywhere else is plains. Where areas overlap, the first terrain in `order` wins.
  - `data/road_rules.json`: road classes (main road: the five National Historic Trails; trail: cattle trails; wagon road: everything else), their slowdown and wear, and wear by terrain.
  - `data/road_dangers.json` (2.0-alpha.17, 25 areas by period, approved by the owner, shown in `tools/regions_preview.html`, Dangers): outlaw country and war-year unrest; see `docs/ROADS.md`.
  - `data/road_attrs.json`, built by `node tools/build_road_attrs.js` from `roads.json`, the areas, the rules and the danger areas: each edge's class, km in each terrain, and km inside each danger area (`zones`; the years apply in play). **Rebuild it after `tools/build_roads.js`.** `validate.js` checks it is up to date.
  - Totals: plains 14,606 mi, desert 3,896, mountain 1,438, forest 456; main roads 9,173 mi, wagon roads 9,722, trails 1,501.
  - There is no river terrain along the road: river towns are slow to reach only through fords and ferries, which come in alpha.19.

## Connectivity (game towns)
| Year | Wagon-connected |
|---|---|
| 1860 | 26 of 27 together (Texas joins by City of Kansas–Dallas, 2.0-alpha.15); Yankton with no road |
| 1861 onward | every founded game town |

## Town icons (27 Dec 2026)
The owner's engravings, `art/town_<name>.webp`, three times their size on the map, with a thin pale edge so that they stand out. `iconOf` in `src/status.js` picks one, by what the player knows of the town:

| Icon | Shown for |
|---|---|
| `camp` | a place not founded yet, and every town tagged `native` (Kettle Falls), which trades like any other: the campfire only shows that it is not built up (owner, 27 Dec 2026) |
| `bust`, `normal`, `boom` | the town's times. A town tagged `boomtown` can go bust, so it gets `boom`, not `city` |
| `city` | booming for good: the hubs, and the home town with every gift. A hub's own booms show only on its Town page |
| `hub` | nothing yet: a city of the Gilded Age, for Milestone 9 |

The map leaves out the game's own trails that lead only to a camp (`trailsOnlyTo` in `src/routes.js`): Cheyenne-Denver before 1867, Fort Benton-Helena before 1864, and Abilene-Wichita before 1863, when it goes on to Fort Worth. Trails that go on to somewhere else stay, and so do documented roads. One branch of the Oregon Trail ends at Boise before Boise is founded.

## Wagons on the map (27 Dec 2026)
The owner's engravings, seven frames in one picture: `art/wagon.webp`, each frame 180 x 111, three times its size on the map. From the side, heading right: standing, a short step, a long step. Then two from the front and two from behind. `src/ui/wagon_sprite.js` picks the frame, `map_view.js` draws it (`onRoad`):
- **View:** a trail within 30 degrees of vertical on screen shows the wagon from the front (going south) or from behind (going north), the owner's rule. Any other shows it from the side, mirrored going west. The direction is taken from 14 px behind the wagon to 14 px ahead, and a view holds for 0.4 s, so that a crooked trail does not make it flicker.
- **Walk:** side frames 1, 2, 3, 2 at 0.15 s each; front and back, two frames at 0.24 s. A wagon that does not move stands on its first frame, and so does every wagon for players who ask their device for less motion.
- **Glide:** the clock still moves twice a second. `mapHour` in `src/main.js` adds the real time since then, for the map only.
- **Parked,** a wagon stands to the right of its town, seen from the side.

## Game overrides (`data/road_overrides.json`)
The game may open a **fictional gameplay trail** (basis `gameplay-corridor`) in another year than the map gives. `tools/build_roads.js` applies the change when it builds `data/roads.json`, moves the town access that opened with the trail, never earlier than the town's founding, and refuses any road that is not a fictional trail. The map view shows the trail from the same year. Documented historical dates are never moved, and `map/` is never edited.

| Trail | Map | Game | Why |
|---|---|---|---|
| Denver–Pueblo | 1861 | 1860 | balance, 2.0-alpha.11 |
| Pueblo–Las Vegas NM | 1862 | 1860 | balance, 2.0-alpha.11 |
| City of Kansas–Dallas | 1861 | 1860 | joins Texas to the 1860 network, 2.0-alpha.15 |

With these, Denver in 1860 reaches Pueblo at 118 mi, Santa Fe at 439 mi and Fort Laramie at 328 mi (678 before the crossroads), and Omaha reaches Fort Worth at 970 mi and Galveston at 1,220 mi. On the map's own dates Denver's only 1860 roads run northeast and Santa Fe is a 3,584-mi detour; `tests/routes.test.js` checks both.

## Performance (2.0-alpha.12)
Phones lagged. Measured in the desktop app's browser at 375×812 and 2× (a mid-range Android is several times slower):

| | Before | After |
|---|---|---|
| Map ready after opening | 2.32 s | 0.50 s |
| Main-thread freeze while the map loads | 0.50 s | none over 0.08 s |
| Overlay redraws while a wagon travels | 60 a second | 2 a second (up to 30 since 27 Dec 2026, when wagons began to glide: 0.4 ms each on the same desktop browser; not yet measured on a phone) |
| Streams loaded at the opening zoom | 29 MB, all of them | the tiles on screen, about 100–200 KB |

What changed, all in `src/ui/map_view.js` unless named:
- **Stream tiles.** `tools/build_stream_tiles.js` turns `map/data/streams.geojson` into vector tiles in `tiles/streams/` (zoom 5–10, 7,980 tiles, 13.8 MB). The map style's streams source is swapped for them when the map loads. They copy what the GeoJSON source did: the same 0.5-px simplification, every point at zoom 10, the properties the filters read, and each stream only from the zoom a layer can draw it. A pixel comparison at zooms 6, 7.2, 8.5 and 9.6 found no difference beyond line smoothing (at most 0.04% of pixels). Missing tiles (no streams there, such as Mexico) are drawn empty.
- **Stream names in two parts.** The same tool splits `stream-name-anchors.geojson` into `labels-major.geojson` (loaded at start, 850 KB) and `labels-minor.geojson` (creek names, 1.9 MB), loaded the first time the map zooms past 9.1 (the creek labels show from 9.4).
- **Hidden terrain off.** Snow is switched off when there is none (July, August), so its tiles are neither loaded nor drawn. Summer stays on all year: the map leaves winter tiles blank where no snow falls, for summer to show through. Alpha.12 to alpha.19 switched summer off in January, which left bare parchment squares.
- **At most 2× resolution** for the map and the overlay (`MAX_DPR`). On 2.6–3.5× phones this draws up to 55% fewer pixels; lines and labels are a little softer there.
- **Overlay redraws only on change:** a map move, a pick, or a wagon moving half a pixel or taking a step, at most 30 times a second; every 0.5 s while wagons travel or work, so the work marks stay current (before, those marks were only refreshed when a wagon was on the road).

`validate.js` checks that `tiles/streams/` was built from the current streams; `node tools/build_stream_tiles.js --check` compares every tile (about 15 s). `.gitattributes` marks `*.pbf` as binary so git never changes them. `tests/stream_tiles.test.js` reads tiles back with its own decoder.

### Route tiles and failed squares (after 2.0-alpha.19)
- **Route tiles.** `tools/build_route_tiles.js` does for `routes.geojson` (6.6 MB) what the stream tiles do: `tiles/routes/`, zoom 4–10, 3,447 tiles, 1.9 MB. The opening view on a phone loads about 100 KB of routes. Compared with the single file at five zooms in 1860 and 1885, at most 0.24% of pixels differ. Wagons do not use these; their roads are `data/roads.json`.
- **Border scraps.** The atlas kept hundreds of loose bits of shoreline as borders, most round Puget Sound and the Gulf. `borders.js` leaves out any loose piece under 60 km, except along the 49th parallel. On 28 Dec 2026 the owner had the same pieces cut from `map/data/political-boundaries.geojson` itself: 349 of 496 lines, the other 147 renumbered, their coordinates unchanged. The clean-up in `borders.js` stays, because a new freeze would bring them back.
- **Tinted borders** (owner, 27 Dec 2026, after hand-tinted maps of the period). The atlas has border lines but not which side is whose. `borders.js` closes them into a network (filling the gaps the atlas left on the 49th parallel), walks its faces and finds each territory by the atlas's own name label inside it. The map then draws a thin ink line and, just inside it, a band in the territory's color. Five colors, chosen so that no two neighbors share one in any of the 23 periods (`tests/borders.test.js`). The atlas files are unchanged.
- **Failed squares.** A square that fails to download is shown blurred from the zoom above. MapLibre never asks for it again, so `map_view.js` does: after 2, 4, 8, 16, then every 30 seconds while it is on screen, and at once when the connection returns.
- `tests/map_tiles.test.js` and `validate.js` guard both.

### Offline cache and tile loading (2.0-alpha.14)
Terrain is about 20,000 small image files, each its own download, so on a phone the squares arrive one by one.
- `sw.js` keeps every file under `map/` and `tiles/` in `MAP_CACHE`, which survives game updates (only `VERSION` changes per release). **Bump `MAP_CACHE` only when a new map freeze replaces `map/`, or `tiles/streams/` or `tiles/routes/` is rebuilt**, or players keep the old files.
- At install the service worker fetches the overview terrain (zooms 4–7 of summer, winter, ocean-depth and lake-depth: 852 files, 1.7 MB), skipping what is already kept.
- `map_view.js`: `maxTileCacheZoomLevels` 7 (MapLibre's default is 5) and `raster-fade-duration` 150 ms on raster layers.

## Not done (Milestone 4.2 and later)
- Passes that close for the season (2.0-alpha.18, `data/road_passes.json`): each lists its road edges and summit; a closed pass is marked with a red bar at each way in (`waysIn` in `src/routes.js`) and small red x's along the road between them.
- Fords (alpha.19, `data/road_attrs.json`): 184 river crossings on 98 roads. They are timed but not drawn on the map yet. Ferries charge a fee per crossing, shown in the route list (`docs/ROADS.md`).
- The Galveston Bay ferry and the Columbia River crossing (`roads.crossings`): priced per cwt of cargo and waited at (alpha.19).
- Rail, river and coastal shipping as paid services; player-built or upgraded roads; closures.
- Railroad source redistribution rights are unverified for commercial release.
