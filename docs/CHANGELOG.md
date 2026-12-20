# Changelog

## Unreleased
- The Saloon's first minigame, Packing the Wagon: fit falling goods into the wagon bed, pack full rows into bundles, and stow eight bundles to load the wagon. It opens full screen from the Saloon tab while the game keeps running.
- A second Saloon minigame, Poker: Five-Card Stud, Five-Card Draw or Texas Hold'em against three computer players, on the trail or at a town table. It uses its own chips, kept between visits, not the game's money.
- Minigames live in `minigames/<id>/` (see `minigames/README.md`) and are cached for offline play.

## 2.0-alpha.10
- Pop-up messages over the map are gone. Choices (hiring hands, fights) still appear, and the rest is in News, now including level-ups and finished loading and sales.
- In the Town panel, "Send wagon here" becomes "Wagons ho!" in the same place, so leaving is two taps.
- The Town panel goes back to the top when a wagon arrives or another town is opened.

## 2.0-alpha.9
- The original town icons (normal, boom, bust) are back on the map, replacing the marks drawn in alpha.7.
- Pause and play are replaced by one button: "Wagons ho!" sets off and time runs until a wagon arrives; with no wagon on a route it reads "Wait a day" and passes 24 hours.
- Arrivals always stop the clock; the setting for it is gone.
- The sound switch moved from the map into Settings.

## 2.0-alpha.8 (navigation)
- Settings moved from the status bar to the end of the tab bar.
- Holdings now contains Inventory (opens first), Fleet and Warehouses. Picking a wagon in Fleet shows its inventory.
- New Saloon tab, empty for now: the home for minigames to play while wagons travel.
- One running speed (the old Fast); Normal is gone. New games open paused.
- The empty band above the status bar on phones is removed.

## 2.0-alpha.7 (the 1849 map)
- New map: the 1849 Cowperthwait "New Map of Texas, Oregon and California" (`art/map.jpg`, credit in `art/MAP_CREDIT.txt`), whole sheet, deeper zoom, no paper wash.
- Towns are placed by the map's own rivers, coasts and ranges (`node tools/place_towns.js --write` sets `x` and `y` in `data/towns.json`). Distances follow the map: 1.03 miles per pixel.
- Kettle Falls replaces Ogden, Fort Kearny replaces Central City, Eureka replaces Virginia City NV. Carson City is the silver boomtown.
- Native settlements (tag `native`): own goods and demand, no whiskey or laudanum trade, same market rules. New goods: dried salmon, beaver pelts.
- Town marks and names drawn in the map's style; names move aside for each other and for town marks.
- Denver opening: $800 to start (was 500), towns pay 0.50 of their buy price (was 0.48). See `docs/BALANCE.md`.
- Save version 3: older saves are refused and a new game starts.

## 2.0-alpha.6 (docs and tidy-up)
- Bible and Style Guide v1.1; new handoff; `docs/BALANCE.md` replaces `PLAYTEST.md`.
- `validate.js` checks `art/nav_*.svg` and the EB Garamond fonts; package renamed `dust-to-dollars`.
- Sync plan keys renamed `dtd_`.

## 2.0-alpha.5
Tap the open map to put the panel away on phones; Ledger opens from a book icon by the town name; empty rows trimmed.

## 2.0-alpha.4
Queued orders and reorder, reroute in transit, slow moods, hub towns immune to bust, hired-hands popup, hub tags in `towns.json`.

## 2.0-alpha.3
Order queue, agents (2%), start in Denver.

## 2.0-alpha.2
Layout and theme: status bar, seven tabs, EB Garamond, nav icons.

## 2.0-alpha.1
Economy and freight: jobs, world founding and growth, upkeep, volume.

## 2.0-alpha.0
Clock refactor: game hours, saved event queue, deterministic advance.
