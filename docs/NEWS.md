# News, rumors and the Journal (Milestone 7)

The tab is **Journal** (the Notebook until 27 Dec 2026), the page is **Due Diligence** (`src/ui/news_ui.js`). Everything here follows the seed: the same choices give the same news. What has been read or heard about a town also shows on its Town page until the player has seen its prices (`heardOf`).

| Section | What it holds | Engine |
|---|---|---|
| Headlines | Always true: booms, busts, economic events, passes, towns founded, 27 dated events of history (`data/history.json`) | `press.js` |
| Rumors | Hearsay, with "proved true" or "proved false" once the player can know | `rumors.js`, `data/rumors.json` |
| Almanac | When each pass is snowed in and opens again, and when the rivers run high | `travel.almanac` |
| Fame | Levels, wagons bought and sold, great sights | `news.js` |
| Daybook | Arrivals, sales, trouble and meetings on the trail | `news.js` |

Fame and the Daybook keep 100 entries each, so daily business never pushes out a big moment.

## Rules
- **The paper is read on arrival** (owner, 29 Dec 2026), when any wagon pulls into a town, and at no other time: not while a wagon waits in town. A parked wagon still shows how its own town is doing (`press.look`). Otherwise the player has only what they last read, and the map icons and Town panel show the fortunes they last read about, not the live ones. The ledger shows how a town was when a wagon was last there.
- **A thin paper** (owner, 29 Dec 2026: half as many headlines). It leaves out half of the economic events, booms and busts (`THIN` in `src/press.js`); history, passes and new towns are always in it. What it leaves out still happens, posts its notices and proves rumors true. About 60 headlines a year, from 112.
- **The last to know** (owner, 22 Dec 2026). When a wagon arrives and the town is booming, struggling or normal against what the map showed, a one-second message says so, after the arrival message. During a minigame it waits until the game is closed. About 7% of arrivals on random trips.
- **Rumors are paid for** (owner, 22 Dec 2026). One is free on arrival. A round of drinks buys another: $10, then $15, then $20, three per town per week, from the wagon's cash. The button is in the Journal and in Idle Pursuits.
- **How often a rumor is true:** 65%, whatever it is about (owner, 22 Dec 2026). Gossip is of no use. A camp's word is 95%.
- **Economic events** (`src/happenings.js`, `data/happenings.json`): 12 kinds, one planned about every six days, 5 to 15 days ahead, lasting 15 to 30 days. Goods cost 1.5 to 1.6 times the usual in a shortage and 0.65 in a glut. A rumor can run before the headline.
- **Work from the news** (owner, 23 Dec 2026). A shortage posts one notice in each of the three nearest towns, within 700 miles, that make the goods and have some to spare. The headline ends with where to look: "A government agent is paying well for aid: see the board in Pueblo or Omaha."
  - *Government agents:* food shortage, fever, hard winter, fort contract. *Local merchants:* ore strike, town fire, emigrant train. Set by `wanted` in `data/happenings.json`, titles included, and so is the line the player reads on delivering (`thanks`). The two sentences are in `src/press.js` (paper) and `src/ui/contracts_ui.js` (board).
  - A notice hangs for 14 days or until the shortage ends, needs no level, and does not take one of the board's three ordinary places. Time to deliver is the ride at 50 miles a day plus 2 days.
  - It pays 1.4 times the goods' base price and $0.40 a mile. Typical: $405 for goods that cost $104. The load fits the smallest wagon that may buy the goods; a Buckboard can take 84% of them.
  - About 43 shortages and 62 notices a year. A third of shortages (46 of 129) post none, because no town in reach makes the goods or can spare them. The headline then names no board.
- **Meetings on the road** (`src/encounters.js`, `data/encounters.json`): at most one a trip, 18% a day, peaceful, and on top of the dangers. A wagon train or a camp passes on a rumor; a few sights with nobody to talk to do not (`quiet` in the data). A landmark gives 15 trailcraft the first time.

## Nations
A camp is named for the nation living there in that year. None is met inside a war area (`data/road_dangers.json`) unless the nation was at peace there. Each entry has a `check` note saying what its place and years rest on. The places are circles, so their edges are rough. The owner rewrote the texts on 22 Dec 2026.

Sources: NPS Sand Creek timeline and Oklahoma Historical Society (Cheyenne and Arapaho), History Nebraska (Pawnee), NPS Santa Fe Trail and Kansas Historical Society (Kaw, Osage), WyoHistory (Eastern Shoshone), Oklahoma State treaties collection and Denver Public Library (Ute), National Museum of the American Indian (Navajo, 1868), Santo Domingo Pueblo and NPS (Kewa), Salt River and Gila River communities (Akimel O'odham), CTUIR and HistoryLink (Cayuse, Umatilla, Walla Walla), Northwest Power and Conservation Council and HistoryLink (Kettle Falls).

## Does it pay?
See `docs/BALANCE.md`. Tests: `tests/press.test.js`, `tests/wanted.test.js`. `validate.js` checks the data files.
