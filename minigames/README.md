# Saloon minigames

Games to play in the Saloon tab while wagons travel. Each one is a separate page that also runs on its own.

## Layout

```
minigames/
  <id>/
    index.html   the whole game: markup, style and script in one page
    art/         its images, loaded by relative path
```

- A game does not import anything from `src/`. It shares only the repo's fonts (`../../fonts/`).
- The Saloon opens `minigames/<id>/index.html` in a full-screen frame over the game, with a "Back to the Saloon" bar. The main game keeps running underneath.
- Open a game straight in the browser to work on it. Serve the repo (`npm run serve`) for a true check: some canvas effects are limited when a page is opened from disk.

## Adding a game

1. Make `minigames/<id>/index.html` and its `art/` folder.
2. Add an entry to `GAMES` in `src/ui/saloon_ui.js` (id, title, blurb).
3. Add the page and its art to `PRECACHE` in `sw.js` so it works offline, and bump `VERSION`.

## Games

| id | Title | Notes |
|---|---|---|
| `packing` | Packing the Wagon | Falling-goods packing on a 9 x 16 wagon bed. Every 5 packed rows makes a bundle; 8 bundles loads the wagon. Item footprints are in `ITEMS` in its `index.html`. |
| `poker` | Poker | Five-Card Stud, Five-Card Draw (limit) and Texas Hold'em (no limit) against three computer players. The table follows the active wagon: the Saloon opens the page with `?where=trail|town&place=<town>` (on the road, the campfire game with `TRAIL` folk; in a town, a green felt saloon table with `TOWN` folk). There is no table choice; opened on its own it plays on the trail. Stakes are in `TABLES`. Cash Out (only inside the game) trades 150 chips for a case of Frontier Whiskey or 250 for a Railroad Watch, loaded on the active wagon: `PRIZES` in the page and in `src/ui/saloon_ui.js` must match. No `art/` folder: cards, chips and faces are SVG drawn in the page. The player's chips are saved in `localStorage` (`d2d.poker.v1`), separate from the main game's money. |
