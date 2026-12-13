# To do

Items that are agreed but not scheduled. Move an item into the plan when it is picked up.

## Map art and town placement (do as its own step)
The map image (`art/map.jpg`) is a placeholder look. Replace it with art in the style guide's muted palette, **together with a review of every town's position**, so geography and city locations match: rivers, coasts, passes and rail routes must agree with `lat`/`lon` in `data/towns.json` (`config.js` `toPixel` and the `CAL` offsets convert them). Do the art and the town positions in the same pass. Until then the game draws a light paper wash over the current image (`map_view.js`).

## Clean-up the owner can do now
- Delete `art/tab_*.svg` (replaced by `art/nav_*.svg`), `fonts/Rye-Regular.woff2`, `fonts/LICENSE-Rye.txt`, `fonts/placeholder.txt`.
- Delete the stale root `file_hashes.json` if `tools/file_hashes.json` is the one `tools/verify_files.js` writes.

## Next candidates
- Stage 3 of the style guide: engraved icons and illustrations, decorative frames, hand-annotated ledgers.
- News and rumors fed by the world (the News panel currently logs the player's own journeys).
- Holdings: warehouses and buildings (the panel is a placeholder).
- Railroads and telegraph; historical events; competitors.
