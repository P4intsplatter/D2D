# Handoff: making a minigame

"The Saloon" below is the Idle Pursuits tab (renamed 26 Dec 2026; still `saloon` in the code).

Lessons from building the first two, Packing the Wagon (`minigames/packing/`, commit f5440b5) and Poker (`minigames/poker/`, commits ed98f2f and 52ef091e). Read `minigames/README.md` first: it has the folder layout and the three steps for adding a game.

## Working with the owner
- **Ask before you build.** List what you still need to know, and offer a sensible default for each question. The owner answers well and often just accepts the defaults.
- **Ask before any change they did not request, especially a visual one.** Offer it as a question instead.
- **The owner supplies the art and fixes problems by sending new art.** Build in small steps and show each one in the browser.
- **Look and feel:** American West, 1860–1890. Subdued, antique colours: gold #cfa938, dusty orange #ad7550, green #5a8a5e, blue #52879e, gunmetal grey and black. Text in EB Garamond.

## Art
- Item icons come as square sheets with magenta lines dividing them into a 3 x 3 grid (510 px, so 170 px per cell). An item's shape is the cells its art touches. Confirm each shape with the owner: the silver bars turned out to differ from the gold and copper ones.
- Early icons had solid white backgrounds and later ones were transparent, so check each new delivery.
- Draw item art at 2x the game cell size, fitted to its footprint. A little stretching is fine (the owner asked for "compressed" denim). Long items such as the rifle and shovel were rotated to lie straight.
- Editing details out of artwork (we painted the wagon's crossbeams out) took several rounds and left small marks. Asking the owner for clean source art is faster.
- The scripts that cleaned and fitted the art were temporary and are gone. If you need them again, consider keeping yours in the repo; ask the owner first.

## Fitting into the game
- The Saloon opens `minigames/<id>/index.html` in a frame below a roughly 48 px bar, so your game gets less height than the window. Test it inside the frame: Packing's side panel had to hide its key list when the window is short.
- Inside the frame, Escape belongs to the Saloon and closes the game. Use P for your own pause key.
- The main game keeps running while a minigame is open. A wagon arriving is not shown over the minigame (still open, see `docs/TODO.md`).
- Feeding back into the main game goes through `postMessage` to the parent, and needs the owner's agreement. Poker's cash-out is the one example: the page sends `{ type: 'd2d-cashout', id, prize }`, `src/ui/saloon_ui.js` checks the message came from its own frame, looks the prize up in its own `PRIZES` (the page never names the good), loads it with `api.grantPrize` and answers `d2d-cashout-result`. The page takes the chips only on `ok`, so a full wagon costs nothing.
- Passing the game's state in goes the other way, in the frame's address: Poker gets `?where=trail|town&place=<town>` from the active wagon.
- When testing anything that touches the main game, don't let it save over the owner's game: stub `Storage.prototype.setItem` in the page before pressing Continue, then reload.
- **Reuse goods the game already has.** Look in `data/goods.json` before inventing a prize: Frontier Whiskey (`gateway_whiskey`) and Railroad Watches (`pocket_watches`) already had prices and markets. Compare a prize's cost with the good's `base_price` and point out to the owner when two prizes are worth very different amounts per chip.
- **A purchase price of $0 means "unknown" to the game.** `state.js` drops stored prices of zero when it loads a save, and the market panel shows "bought at ?". A free prize therefore has no price on record (`economy.grantUnit`); showing an actual $0 would mean changing both.

## Building a page
- **A card or board game doesn't need a canvas.** Poker draws HTML and inline SVG on a fixed-size stage (960 x 640, or 560 x 900 on an upright screen) and scales the whole stage to the window with one CSS transform. That fits the Saloon frame and phones without separate layouts, and it has none of the canvas trouble Packing has when opened from disk.
- **Shared SVG pieces go in one hidden `<defs>`** (suits, the card-back pattern) and are reused with `<use href="#id">`, which keeps the page small.
- **Give each game its own storage key** (Poker uses `d2d.poker.v1`). Minigames share browser storage with the main game's save.

## Testing
- **Serve the repo.** Use `npm run serve`, or the `d2d` entry in `.claude/launch.json`. Opened straight from disk, canvas `getImageData` is blocked, so Packing falls back to a plain wash over the wagon bed.
- **Get past the title screen with a script.** It redraws constantly, so clicks by ref fail. Click "Continue" with script instead.
- **Reach the game's state through `eval`.** A top-level `let` in the game is not on `window`. From the parent page, use `frame.contentWindow.eval('S')`.
- **The test suites don't cover minigames.** Still run `npm test` and `node validate.js`, because the Saloon touches `src/`.
- **A hidden Browser pane slows the page's timers to about one a second,** and the script tool gives up after 45 s. Don't drive a game through its own timers. Replace its delay function from the console (Poker: `sleep = () => Promise.resolve()`; a top-level `function` can be reassigned, a `const` can't) and make the player's moves in the same loop, awaiting `Promise.resolve()` between steps. 650 poker hands took about 12 s. If a script runs away, reload the page.
- **For a game with money or chips, test that nothing appears or disappears.** Play hundreds of automatic rounds and check after each one that the total is unchanged and no stack is negative. That found more than playing by hand would (side pots, split pots, players going broke).
- **Name the tab in browser scripts.** Editing a page can open a second "file preview" tab and bring it to the front; a script with no tab id then runs against the wrong page.
- **Testing changes the owner's minigame data too.** Note a game's stored values (e.g. Poker's chips) before you test and put them back afterwards.

## Repo and tools (Windows, PowerShell 5.1)
- **git:** it isn't on PATH. Use GitHub Desktop's copy: `%LOCALAPPDATA%\GitHubDesktop\app-<version>\resources\app\git\cmd\git.exe`.
- **Commit messages:** a here-string piped to `git commit -F -` fails. Write the message to a file and use `-F <file>`.
- **Script names:** don't name a PowerShell helper `R`, which is a built-in alias.
- **Encoding:** `Set-Content -Encoding utf8` writes a byte-order mark at the start of the file. Use the Edit tool, or strip the mark (`EF BB BF`) afterwards.
- **The owner works in parallel.** Expect their uncommitted changes in the files you touch (`src/main.js` and `sw.js` both had road work in them). Commit only your own lines:
  - `git add -p` is interactive and can't be used. Instead build the file as the last commit plus your edits, write it with `git hash-object -w --path <file> <tmpfile>`, and stage it with `git update-index --cacheinfo <mode>,<sha>,<file>`.
  - Then test exactly what is staged: `git checkout-index -a --prefix=<folder>/`, and run `npm test` and `node validate.js` in that folder. Use forward slashes in the prefix: with backslashes it quietly writes nothing.
  - Bump `sw.js` `VERSION` from the last committed value (`git show HEAD:sw.js`), not from the working copy.
- **Files to leave alone:**
  - `D2D Bible.md` and `Dust to Dollars HANDOFF.md`: the owner edits them locally. Commit only your own files.
  - `tools/file_hashes.json`: don't run `node tools/verify_files.js --write`. It would record the owner's unsaved edits.
- **Bookkeeping per game:**
  - `GAMES` in `src/ui/saloon_ui.js`.
  - `PRECACHE` in `sw.js`, with its `VERSION` bumped.
  - The table in `minigames/README.md`.
  - An "Unreleased" entry in `docs/CHANGELOG.md`.
