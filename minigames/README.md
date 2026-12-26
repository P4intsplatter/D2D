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
| `packing` | Packing the Wagon | Falling-goods packing on a 9 x 16 wagon bed. Every 5 packed rows makes a bundle; 8 bundles loads the wagon. Item footprints are in `ITEMS` in its `index.html`: 21 items, art at 68 px a cell. The town panel also opens it for a real load, with `?load=N` (N bundles, one try, no Repack); it answers once with `{ type: 'd2d-packed', won }`, and `packWagon()` in `src/ui/saloon_ui.js` passes that on. See `docs/FREIGHT.md`. |
| `poker` | Poker | Five-Card Stud, Five-Card Draw (limit) and Texas Hold'em (no limit) against three computer players. The table follows the active wagon: the Saloon opens the page with `?where=trail|town&place=<town>` (on the road, the campfire game with `TRAIL` folk; in a town, a green felt saloon table with `TOWN` folk). There is no table choice; opened on its own it plays on the trail. Stakes are in `TABLES`. Cash Out (only inside the game) trades 150 chips for a case of Frontier Whiskey or 250 for a Railroad Watch, loaded on the active wagon: `PRIZES` in the page and in `src/ui/saloon_ui.js` must match. The ten computer players' portraits in `art/` are the owner's engravings: 256 px square, black ink on clear, named by `art` in `TRAIL` and `TOWN` (the page gives them their parchment). `side` is the side of the table where a portrait looks at the cards; on the other side it is drawn mirrored, so anyone can take either. The far end is only for those marked `front` (`seating()`). When someone goes broke, a player may change chairs or buy back in to keep it so. The table (`drawTable()`, shapes in `TABLE_SHAPE`; the trail's blanket is `drawBlanket()`, its wrinkles in `FOLDS`), cards, chips and the player's own picture are drawn in the page. The odds (`updateOdds()`) come from 2,000 random deals of the cards the player cannot see. The player's chips are saved in `localStorage` (`d2d.poker.v1`), separate from the main game's money. |
| `weevil` | Whack-a-Weevil | Whack-a-mole in a general store's storeroom (`art/storeroom.webp`, 864 x 1152, the stage size). Pests peek from behind sacks (`SPOTS`: each sack's outline is drawn again over the pest) or scurry across the floor between `DENS`. Endless: `pace()` speeds it up; `LIVES` (10) escapes end the round. Two extra hiding spots: `flourSpill`, on the top shelf by the spilling sack, which comes up on `TOP_CHANCE` (15%) when free. Its rat or weevil stays up until hit; a scorpion leaves after 3 seconds (no life lost). Top-shelf pests don't count toward the pest cap, so the sacks below keep going, and `rifles`, where a rat or scorpion stands in front of the rifles with no sack in front of it (weevils never pop up there: `noWeevil`). Each sack's peek point sits on its outline's top edge, found from the outline at load. Pests and their poses are in `PESTS`, each cut from a four-pose sheet on black, all drawn at `SPRITE_SIZE` (0.625): weevil (6 in 10 spawns, 5 points, drawn at 0.63 of the rat), rat (1 in 10, 10 points) and scorpion (3 in 10, harmful: a whack takes 25 off the score and the bounty, and one left alone costs no life). Harmless pests have sit, run, dizzy and out poses; the scorpion has sit, run, angry and lash. Open with `?debug` to see the grid and the traced spots. Every point scored also goes into a saved bounty; Cash Out (only inside the game, on the title and game-over cards) trades 400 for a case of Canned Peaches or 500 for a sack of Roasted Coffee, loaded on the active wagon the same way as Poker's: `PRIZES` in the page and in `src/ui/saloon_ui.js` must match, and the Saloon accepts a prize only from the game it belongs to. Best score and bounty in `localStorage` (`d2d.weevil.v1`). |
| `weaving` | Atłʼóóh | Weaving puzzles: copy a rug row by row on an upright loom. Thread groups are mirrored left and right; a throw lays the yarn on every lifted thread still bare in the row, and a row ends when none is bare. Rugs are in `RUGS` (`half`: rows from the bottom edge to the middle, one yarn letter per group; the rest is mirrored), five to each of `SETS`, opened in order. `solve()` finds each rug's fewest moves when it opens, so a new rug needs no score set by hand; it also gives the hints. The loom frame, title box frame, two number key borders and four yarn pictures in `art/` are the owner's woodcuts (the poles are colored as wood in the files). The yarn pictures are grey and printed over each yarn's `tint` in `YARNS`, where `art` says which picture a colour always uses. The wool (`woolFor`), warp threads, boards and sounds are made in code. Finishing a set earns a bale of Wool Blankets once (only inside the game), loaded on the active wagon the same way as Poker's prizes: the ids in `PRIZES` in the page and in `src/ui/saloon_ui.js` must match. Stars, half-woven rugs, prizes taken and the sound switch in `localStorage` (`d2d.weaving.v1`); sound follows the main game's setting until changed here. The bundled EB Garamond has no ł, so the title draws the stroke over an l (`.lstroke` in the page, `.l-stroke` in `style.css`). |
