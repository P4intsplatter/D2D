# Dev Tools

A panel inside the game for showing what should change. It is not part of the game: `src/main.js` loads `tools/devtools.js` only when the address has `?dev`, and it is not in the offline cache.

**Open it:** add `?dev` to the address, e.g. `http://localhost:8000/?dev`. It works the same on a phone.

| Button | What it does |
|---|---|
| Pause | Holds the game clock until pressed again |
| Pick something | The panel steps aside; tap anything. Greyed-out buttons can be picked too. Cancel or Escape leaves it |
| Select its box | Moves the pick outward, from a word to its button, to its row, and so on |
| All like this / Only this one | Whether a change applies to every one of its kind or just the one picked |
| Sliders, font, colors | Text size, padding, border, corners, font, and text, background and border color. Pictures get one size slider. The nine color squares are the game's own palette |
| Tags and comment | A quick note on the thing picked, or on the whole screen if nothing is picked |
| Whole-game colors | Recolors the palette everywhere |
| Show original look | Switches the changes off and on, to compare |
| Copy report / Download | All changes and notes as text, to paste to Claude |

**Good to know**
- Changes are a preview in this browser only. They last until **Clear all**, and never touch the game's files or the save. Claude makes them real from the report.
- The map is a drawing, so it has no sliders. Picking it records the place, zoom and what is drawn there, for a note.
- "Pause" does not stop a Saloon game, and things inside a Saloon game cannot be picked one by one: leave a note on the game instead.
- `tests/devtools.test.js` checks the report and that players never load the tools.
