# Balance measurements

## Crafts (2 Jan 2027)
Two weeks on the road for a piece (owner), 10 days with Quick Hands full. `playtest.js --craft`, 10 games each (seeds 101 to 1010). The bot learns Carving at level 5, gives about every other point to it until it is full, works at it on every wagon and sells everything in the next town. It never uses goods from a warehouse. `--craft=songs` picks another craft; ordinary and plain rare pieces are worth the same in all seven.

| Bot | Without | With Carving | From the pieces |
|---|---|---|---|
| Casual, net after 24 h | $21.7k ($20.0k to $32.0k) | $21.0k ($14.1k to $25.4k) | $1.1k, 23 pieces, 1 rare |
| Trader, net after 12 h | $38.4k ($34.4k to $53.5k) | $41.9k ($31.9k to $48.2k) | $2.1k, 37 pieces, 2 rare |

- Aim: 5 to 10% of income. It is about 5%, and about makes up for the points not spent on the trades.
- Worth: ordinary pieces $30, $45 and $70; plain rare ones $140, $150 and $185; those from warehouse goods $190 to $490.
- **Goods from the warehouse**, worked out and not played: what two weeks of work bring on average, less the usual price of the good.

| | Without a good | With one |
|---|---|---|
| Craft just learned | $54 | $58 to $94, cheap goods best |
| All branches full | $221 | $367 to $639, dear goods best |

- Tried first: 12 days and $8 to $20 for ordinary pieces earned 2%. Then 6 days and $12 to $30 earned 5%, but pieces came too often for the owner.

## Skills bought with points (2 Jan 2027)
`playtest.js`, 15 games each (seeds 101 to 1515), before, with points, and with points and faster early levels (what the game has). The bot buys Vaquero and Shrewd Operator by turns, then the other two. Medians, with the range.

| Bot | Before | Points | Points, levels 2 to 10 faster |
|---|---|---|---|
| Casual, net after 12 h | $10.4k ($4.9k to $15.7k) | $7.1k ($3.9k to $9.7k) | $8.7k ($6.3k to $14.4k) |
| Casual, net after 24 h | $36.5k ($30.7k to $42.7k) | $15.5k ($12.0k to $23.2k) | $21.7k ($12.5k to $32.0k) |
| Casual, level after 24 h | 11 | 8 | 10 |
| Casual, Farm Wagon | 5.9 h | 7.4 h | 6.3 h |
| Trader (pays for hands), net after 4 h | $9.6k ($4.8k to $12.1k) | $5.9k ($3.9k to $9.0k) | $7.2k ($3.9k to $9.4k) |
| Trader, net after 12 h | $82.5k ($53.3k to $105.6k) | $32.4k ($16.4k to $39.0k) | $43.2k ($34.4k to $53.5k) |
| Trader, Freight Wagon | 5.3 h | 8.5 h | 7.4 h |

- The start is almost as fast as before; the gap opens after about ten hours, when Bargaining and Trailcraft used to be near level 10. With points alone a player had 14 of them after 24 hours; with faster early levels, 18.
- **Faster early levels** (owner, 2 Jan 2027): levels 2 to 10 take 60% of the experience (`EARLY` in `src/progression.js`); from 11 on, as before. Also tried, casual after 24 h: 45% $24.1k, level 11; 30% $27.2k, level 12.
- Level comes from sales, so less money also means fewer points.
- The bot does not play Take Cover, so the extra shot is not in these numbers.

## Shootouts (30 Dec 2026)
`playtest.js`, 10 games of 12 hours, before and after Fight became a shootout. Whether a shot hits is now up to the player, so the bot was run at three levels of aim (`combat.TUNING.hitBase`).

| Bot | Rules | Net worth | Fights | Won | Lost | Paid off |
|---|---|---|---|---|---|---|
| trader | before | $45,335 | 10 | 4 | 0 | 5 |
| trader | hits 51% / 70% / 85% | $53,609 / $50,954 / $50,954 | 9 / 11 / 11 | 6 / 6 / 7 | 0 | 3 |
| fighter | before | $42,384 | 9 | 5 | 3 | 0 |
| fighter | hits 51% / 70% / 85% | $44,094 / $43,445 / $45,014 | 9 / 10 / 9 | 5 / 7 / 7 | 4 / 3 / 2 | 0 |

About ten fights in 12 hours, so aim hardly moves the economy. The level reached is 11 in every row.
## Danger and weather by road (29 Dec 2026)
The same games on the drawn roads, without and with the owner's danger and weather settings.

| One game year (12 h) | Without | With |
|---|---|---|
| Trader (5 games) | $104k median, mean $105k | $88k median, mean $102k |
| Casual (10 games) | $14.1k median, mean $14.2k | $14.4k median, mean $15.0k |
| Fights per 100 trips, trader | 1.8 | 4.4 (3.2 on the atlas's roads) |
| Fights per 100 trips, casual | 6.3 | 8.4 (4.5 on the atlas's roads) |

| First four months (4 h, 20 games each) | Without | With |
|---|---|---|
| Trader, net | $9.8k median | $8.3k median |
| Casual, net | $3.3k median | $3.2k median |
| Fights in all, trader and casual | 48 and 31 | 97 and 65 |

- Over a year pay is level within what these games can show. The trader starts about 15% slower.
- **More fights,** because wagons take the shortest road unless told otherwise, and some of those are notorious: Denver to Santa Fe has a 62% chance of outlaws or unrest, where it was 12%. The bot never picks the Safest route.
- A second way to go on trips of up to 500 miles: 53 of 149 in July 1882 (38 without), 34 of 114 in January 1889 (23).

## The drawn roads (28 Dec 2026)
One game year (12 h), the same seeds on the old roads and the new.

| | Old roads | New roads |
|---|---|---|
| Trader (5 games) | $95k median, mean $97k | $104k median, mean $105k |
| Casual (10 games) | $16.7k median, mean $17.6k | $14.1k median, mean $14.2k |

- Single games vary by half or more, so the casual figure is "perhaps somewhat less", no finer.
- 6,924 trips compared, at five dates. No trip in July is over 25% longer; by 1882 465 of 990 are over 25% shorter. Trips of up to 500 miles are about as long as before (median).
- A second way to go is rarer on those short trips: 26 of 112 in July 1882, where the old parallel lines gave 44. Danger and weather by road, which should bring real choices, are not in yet.
- January 1889: 44 of 990 trips have no road (all of them Eureka's); it was 614.

## Hats (24 Dec 2026)
One game year (12 h), the same games with and without the bot buying hats. It buys each helpful hat when it costs at most a tenth of a wagon's money, and picks one for what it carries.

| | No hats | Hats | Ahead with hats |
|---|---|---|---|
| Casual (10 games) | $12.7k, mean $13.3k | $14.1k, mean $15.4k | 7 of 10 |
| Trader (6 games) | $92.2k, mean $92.1k | $105.9k, mean $100.0k | 4 of 6 |

- Single games range from $9k to $25k (casual) and $77k to $113k (trader), so read this as "about 10 to 15% more", no finer.
- The straw hat and the 10 Galón Hat are bought in the first days, the felt hat in the first month, the top hat around September (casual).
- The bot wears a helpful hat on 60 of about 85 visits.
- **Small prices move in whole dollars.** At 5% about two thirds of a Buckboard's General Store prices change on screen, at 3% half.
- Not measured: the livestock trade by itself (1 to 2% of what the bot trades), and more than one year.

## Work from the news (23 Dec 2026)
Shortages in the paper post well-paid contracts (`docs/NEWS.md`). One game year (12 h), medians, cautious buyer.

| 16 games | Net worth | Farm Wagon | Freight Wagon in the year | News jobs, paid |
|---|---|---|---|---|
| Ignores the news | $13.2k | 5.6 h | 5 of 16 | 3, $1.5k |
| **Reads the headlines** | **$16.1k** | 4.8 h | 10 of 16 | 4, $2.4k |

- The reader ends ahead in 12 of 16 games. Means: $16.1k against $13.1k. After four months there is no edge yet (7 of 16); after eight, 12 of 16.
- One who ignores the paper still finds some of this work by chance, on the board of the town they are in.

The same games with these notices off and on:

| | Off | On |
|---|---|---|
| Casual (12 games) | $11.3k | $12.3k |
| Reads the headlines (8) | $11.6k | $15.6k |
| Trader (4) | $81.7k | $92.2k |

- **Tried** (8 games; pay times base price, dollars a mile, most the goods are worth): 1.2, $0.30, $350 gave reader $13.4k, ignorer $11.5k; **1.4, $0.40, $450 (chosen)** $18.6k and $13.1k; 1.7, $0.50, $600 $17.6k and $13.5k. The highest pay helped those who ignore the paper as much as those who read it.
- The bot reads which boards the paper names and plans for them. Not measured: the second year, and rumors.

## Moving Up: goods by wagon, wagons for money (23 Dec 2026)
One game year (12 h), medians. The bot buys a wagon when it costs at most 60% of its money ("cautious"); "bolder" is 80%.

| | Casual net worth | Farm Wagon | Freight Wagon in the year | Contracts done, paid |
|---|---|---|---|---|
| Before (8 games) | $12.6k | 2.1 h | 6 of 8 | 3, $1.7k |
| **Now, cautious (16 fresh games)** | **$11.2k** | 6.6 h | 4 of 16 | 23, $6.2k |
| Now, bolder (the same 16) | $15.8k | 3.8 h | 9 of 16 | 25, $7.1k |

- One hour is a game month: 3.8 h is late April, 6.6 h the middle of July. The target was 2 to 4 h, so only the bolder buyer meets it. The Farm Wagon cannot go under the $2,000 a player starts with, or it is bought on the first day.
- Trader (2 games): $81.7k cautious, $100.9k bolder, against $88.8k before. No game went broke.
- **Contracts are now about half of a casual player's first year.** They have to be: without the 19 new kinds a casual year ends near $6k, and 5 of 14 games never buy the Farm Wagon.
- **Tried** (casual, 8 games): new contracts paying 1.4 to 1.6 times the base price $13.5k to $19.8k, now 1.2 to 1.35 (cattle 1.7); 75% of the first rewards $9.4k to $11.2k; Farm Wagon at $2,400 7.5 h; at $2,100 6.1 h.
- **Side effect: the news is worth much less.** Reading the headlines against ignoring them: $11.6k against $11.2k (14 games) and $13.8k against $12.3k (12 other games) after one year, level at $41.0k after two. On the prices before this it was $17.1k against $10.0k. Without the new contracts it is $6.7k against $5.5k. So steady paid work takes about half of the edge, and the closed goods the rest.
- Not measured: a player who sells the Buckboard, or who saves up for the Freight Wagon and skips the Farm Wagon.

## Everyday goods pay on any haul (23 Dec 2026)
From the owner's note: cornmeal sold near its source for less than it cost there. Before, the median good paid 65% of its cost within 100 miles of its source and broke even only from about 450 miles, so 0 to 2% of hauls under 300 miles made a profit.

- **Everyday goods** (30 of 42) cost 25% less where they are made (`makerMult`), and distance changes their price less (`EVERYDAY_NEAR`). They now pay 1.14 times their cost under 100 miles and about 1.35 from 450.
- **Precious goods** (12, marked `"precious"` in `data/goods.json`: $3 a pound and up, against $1.70 and under for the rest) keep the old rule and pay only on long hauls.
- **Dealer's cut 55%, was 50%** (`sellMult` 0.45), to take back the extra income, and that of the bulletin boards. It also makes precious goods pay 10% less.

One game year (12 h), medians:

| | Casual, 20 games | Trader, 4 games |
|---|---|---|
| Before the bulletin boards | $13.0k (16 games) | $84.8k |
| With them, old prices | $8.8k and $17.1k | $101.9k and $97.5k |
| **New prices, 55% cut (chosen)** | $12.6k and $12.0k | $88.8k and $81.3k |

- Two figures: 8 casual and 2 trader games used for tuning, then 12 and 2 fresh ones. The old prices were played on the same games. They range from $8.8k to $17.1k, so a single median is only good to a few thousand dollars.
- **Tried** (casual 8 games, trader 2): the same rule for every good $45k to $61k and $196k to $226k, from short hauls of watches and silk; a 50% cut $18.3k and $130.2k (with a 20% maker's discount); 53% $18.0k and $110.0k; 54% $15.8k and $96.3k.
- **Shelves:** bought-in shelves are a little thinner, makers' shelves are unchanged. The median floor in `tests/economy.test.js` went from 7 to 6.5.
- **Four game years** (casual, 4 games): $66.5k, against $87.8k with the old prices and the boards.
- **In live markets** (12 games, with moods and shocks): an everyday good carried under 300 miles sells at a profit 73% of the time on day 130, was 8%.
- **Not solved: the first week.** Every town opens with overfull shelves (`world.freshStock`), so the same hauls pay 4% of the time on day 0, 48% on day 5 and 75% from day 10.
- Not measured: the years after most later towns open.

## Bulletin boards (23 Dec 2026)
One game year (12 h), the same games before and after contracts moved to town boards (`src/contracts.js` TUNING). Medians:

| Bot | Net worth before | after | Contracts done | Paid by contracts |
|---|---|---|---|---|
| Trader (4 games) | $84.8k | $101.9k | 3 to 12.5 | $1.7k to $19.6k |
| Casual (16 games) | $13.0k | $17.1k | 1 to 2.5 | $0.6k to $1.3k |

- Likely cause: the work can now be done in time. Before, many contracts were too far for their deadline (46% of the possible ones for a buckboard, 75% for a freight wagon).
- All 4 trader games ended richer. Casual games vary widely, and 10 of 16 did better.
- In 1860 about 24 notices hang at any time, 3 of them open to level 1 and 11 to level 5.

## After 2.0-alpha.19: the news (Milestone 7)
Same casual trader, 24 games of one year (12 h), differing only in what it knows. Unlike the older "casual", the first four do not see live prices in distant towns.

| | Median | Mean | Beats ignoring the news |
|---|---|---|---|
| Ignores the news | $13.7k | $14.2k | |
| **Reads the headlines** | **$18.4k** | $18.6k | 16 of 24 |
| Headlines and free rumors | $16.8k | $17.1k | 15 of 24 |
| Headlines, and buys rounds (about 118 a year) | $15.8k | $15.2k | 14 of 24 |
| Casual (sees every price) | $11.8k | $12.9k | |

- Headlines are worth about a third more. Rumors cost a little: false leads, and the price of the drinks.
- The casual bot sees every live price and still earns less than the one that ignores the news. The cause was not looked into, so compare casual only with older casual runs ($12.7k median over five seeds before this work).
- Trader, five seeds: $83.4k ($76.9k to $92.1k), against $83.6k before.
- Rumors are true 65% of the time here. With the first odds (events 60%, prices 70%, specialties 85%) the two rumor rows were $16.8k and $15.2k: no real difference.
- 24 games are enough to say headlines help, not to tell the two rumor rows apart.
- Not measured: a player who waits for a rumor to be confirmed before acting on it.

## After 2.0-alpha.19: town specialties, prices that rise with distance
Each town makes a short list (`docs/TOWNS.md`); a good is dearest `REACH_MILES` (600, `data/gen_economy.js`) from its source. Bot waits for its crew to load. Medians.

| | Today's towns | Specialized |
|---|---|---|
| Casual, 1 year, 12 seeds | $10.6k ($3.6k to $22.8k) | $12.3k ($5.9k to $25.4k) |
| Casual, 4 years, 3 seeds | $48.8k | $55.8k |
| Trader, 1 year, 5 seeds | $75.6k ($55.5k to $120.5k) | $83.6k ($67.9k to $113.3k) |
| Trader, 3 years, 2 seeds | $194k and $270k | $177k and $296k |
| Casual, share of trips on the three busiest routes, 1 year | 48% | 25% |
| Casual, average trip, 1 year | 306 miles | 420 miles |
| Best possible first trip, Denver to Pueblo (300 new games) | $151 | $174 |

- **Specialties alone broke the balance:** casual $46.0k after a year, from shuttling between Sacramento and San Francisco. A bigger dealer's cut (0.44) only brought it to about $32k. Prices by distance fixed it.
- **Distance tried** (casual, 1 year, 12 seeds): 550 miles $19.2k, **600 $12.3k**, 650 $7.5k. Money is very sensitive to this number: rerun the bot after changing it, or after moving a common good to another town.
- **Shelves:** 37% of markets hold under 5 units (the test allows 40%). Makers' shelves are a little bigger, bought-in shelves the same, but there are more bought-in goods. The median floor in `tests/economy.test.js` went from 8 to 7.
- Not measured: after 1864, when most of the later towns open.

## After 2.0-alpha.19: loading at departure, Sundries
Hire fee 3% of the goods' cost (owner, 22 Dec 2026). Sundries $15 a bundle. 12 h, bot; "pack" packs every load well, which no player will.

Casual, median of five seeds (101 to 505):

| | Net at 12 h | Range | Sundries sold |
|---|---|---|---|
| Old rules (timed buying) | $11.9k | $6.7k to $14.7k | |
| Always wait for the crew | $10.6k | $8.3k to $22.8k | |
| Always pack, Sundries $0 | $13.2k | $11.9k to $13.9k | |
| **Always pack, $15 (chosen)** | $13.0k | $8.6k to $19.4k | $1.7k |
| Always pack, $25 | $17.6k | $16.4k to $22.1k | $3.3k |

- $25 made packing rival trading: $50 on a full Buckboard, against a casual trade profit of about $97 a trip. At $15 the gain is mostly the hours saved.
- Trader, two seeds: old rules $84k to $86k, wait $76k to $80k, always hire $59k to $77k ($23.6k in fees), always pack at $25 $109k to $112k. Not measured at $15.
- Few seeds and wide ranges: differences of 10 to 15% are within the noise.
- Packing takes the test packer about 30 items for two bundles, 43 for three, 56 for four; it never jammed in 60 tries each.

## 2.0-alpha.19: fords and ferries
12 h, trader, seeds 101, 303, 505, 707, 909 (five seeds), the bot on the shortest road:

| | With fords and ferries | Without (`playtest --no-crossings`) |
|---|---|---|
| Median net worth at 12 h | $93.9k | $97.7k (-3.9%) |
| Median net at 8 h | $59.5k | $57.4k |
| Trips (12 h median) | 448 | 443 |
| Fights (12 h) | 13 | 18 |
| Final net range across seeds | $84k to $103k | $65k to $105k |

- Ford hours 2 / 6 / 12 (small / medium / large), doubled in May and June; ferries $0.20 per cwt per crossing. Set: approved by the owner, 22 Dec 2026.
- The cost is about 4% of median net at 12 h, inside the seed spread. Fights fell in this sample; five seeds are too few to read that as an effect.
- The "without" build is not comparable to the alpha.18 table below: it already has the half-wear detours and pass waits in the planned times.

## 2.0-alpha.18: seasons (passes close January and February)
12 h, trader, seeds 101, 303, 505, 707, 909 (one game year):

| Passes | Mean net worth | vs no closures | Trips |
|---|---|---|---|
| None | $112.2k | | 453 to 549 |
| January and February (shipped) | $106.0k | -5.5% | 435 to 473 |
| January only | $98.4k | -12% | 425 to 512 |

The first four game hours are all in January and February, so a 4 h run shows the closures at full strength: median net $13.3k without, $6.9k with (seed 707: 54 trips, the playtest floor is now 50). The owner accepted the full-year figure as the measure ("keep Jan-Feb", 21 Dec 2026).

Side effect: long detours wear more. Denver to Tucson by the easiest route in 1870: 2,509 to 2,841 km, wear 0.82 to 0.90 of durability.

## 2.0-alpha.17: dangers along the road
Events now come from each road's danger (`docs/ROADS.md`). The bot takes the shortest road. "Without" = the same build with `road_dangers` left out (flat 40% by destination terrain).

**As shipped** (all outlaw danger halved, rate 0.00125), 30 seeds (101–3030), 12 h:

| Strategy | 12 h mean | 12 h median | 12 h lowest | 4 h median | Fights a game | Repairs |
|---|---|---|---|---|---|---|
| Trader | $114.9k → $117.8k | $115.1k → $118.4k | $95.7k → $66.7k | $13.0k → $12.9k | 17 → 16 | $65 → $74 |
| Cautious | $112.9k → $110.5k | $112.9k → $107.3k | $73.1k → $63.8k | $15.2k → $13.5k | 18 → 16 | $56 → $76 |
| Fighter | $112.1k → $112.2k | $113.0k → $111.1k | $78.4k → $76.0k | $11.5k → $11.0k | 17 → 15 | $126 → $138 |
| Casual | $15.2k → $14.8k | $15.3k → $14.8k | $4.6k → $5.6k | $2.4k → $2.5k | 6 → 7 | $1 → $0 |

- **Calibration:** rate 0.00125 gives the median bot trip (15,883 trips, all in 1860) a 40% chance before trailcraft. Spread: 13% (10th percentile) to 77% (90th). Of the danger: weather 76%, outlaws 22%, unrest 2%.
- **Fights:** the first draft (outlaws 0.4 everywhere, area levels 1.3–2.5, rate 0.00096) raised fights about 45% (18 → 26 a game, 10 seeds) with income unchanged. The owner asked for fewer (21 Dec 2026). Expected outlaw events per bot trip were 0.187 against alpha.16's 0.122; the California gold country alone carried 36% of the outlaw danger. Halving every outlaw number (0.2 everywhere, areas 0.65–1.25, same contrasts) gives 0.120, and fights measure back at alpha.16 levels.
- **Events overall:** about 0.52 events a trip, against 0.44 in alpha.16. Long hauls meet more trouble, short hops less; weather fills the place of the outlaws taken out.
- **Lowest games:** the trader's worst of 30 fell ($95.7k → $66.7k) and the cautious one too ($73.1k → $63.8k); single seeds, within the spread seen before.
- **Long hauls:** across all town pairs the median chance is 96–99% (first draft), because a typical pair is over 1,000 miles apart. A trip still has at most two events.
- **Later years** (not reached by the 12 h bot; first draft): unrest is 12–15% of all danger in 1864–1868, 5–6% in 1876–1878, under 3% otherwise.
- Status: fights tuned down at the owner's request.
## 2.0-alpha.16: terrain along the road, road class, wear
Trips are timed stretch by stretch (terrain areas, road class × `road_cost_scale`) instead of the destination's terrain for the whole road, and every road wears the wagon. The bot takes the shortest road, like autoroute. Net worth, "without" = alpha.15 timing and no wear (same code, `road_attrs` left out).

| Strategy | 4 h mean, 30 seeds | 4 h median, 30 seeds | 12 h mean, 10 seeds | 12 h median, 10 seeds | 12 h lowest |
|---|---|---|---|---|---|
| Trader | $10.5k → $14.4k | $9.5k → $13.0k | $120.0k → $117.9k | $110.8k → $119.0k | $89.9k → $108.3k |
| Cautious | $10.3k → $13.6k | $9.2k → $15.2k | $111.4k → $114.1k | $107.2k → $114.5k | $73.7k → $95.7k |
| Fighter | $9.6k → $12.7k | $8.5k → $11.5k | $108.1k → $117.3k | $103.0k → $113.5k | $84.5k → $86.6k |
| Casual | $2.6k → $2.6k | $2.6k → $2.4k | $13.2k → $15.3k | $12.9k → $14.3k | $3.7k → $4.6k |

- **Why faster:** trips are 7–8% shorter in time on average (all 1860 town pairs). "River" was the slowest destination terrain (Buckboard 0.85, freight wagon 0.70), and there is no river terrain along the road, so trips to river towns are 17–20% quicker; trips to mountain towns 17–25% quicker (only the mountain stretch is slow); trips to plains towns 6–13% slower when the road crosses mountains or desert. The bot makes about 9% more trips.
- **Wear** is small in money: repairs $6 → $66 a trader game (12 h), fighter $62 → $136. The Buckboard heals in town between most trips.
- **Tried and rejected:** slowing every wagon 7.5% to bring average trip time back to alpha.15. 12 h means fell 4–12% below alpha.15 (cautious $98.0k), while the 4 h median stayed 25–56% above it. The early lead comes from which routes got faster, not only from speed.
- **Expected:** fords in alpha.19 slow the roads into river towns again.
- Status: **accepted by the owner** (21 Dec 2026), until the fords in alpha.19; measure again then.

## 2.0-alpha.15: crossroads
Trails that cross now join (333 junctions). Free Buckboard in both runs. Bot, net worth over 30 seeds (101–3030):

| Strategy | 4 h median, without → with | 12 h median | 12 h mean | 12 h lowest |
|---|---|---|---|---|
| Trader | $10.1k → $10.1k | $122.5k → $108.0k | $117.4k → $113.0k | $80.5k → $70.0k |
| Cautious | $11.9k → $9.3k | $115.9k → $107.9k | $115.5k → $111.0k | $79.3k → $73.7k |

About 4% less after a game year on average (accepted by the owner, 21 Dec 2026), although trade margins rose (trader, 10 seeds: bought-and-sold margin $132k → $145k). It is not because of more trips or events: their counts barely changed. A likely cause is the bot: it scores trips by profit per hour, and shorter roads let it take more short hops with thinner margins. Not proven. Freight wagon: median 3.9 h (3.7 h without), over 15 seeds. Seed 101 idles about 500 game hours early and ends 4 h at $4.3k, so `tests/playtest.test.js` now holds each 4 h game to a $3k floor and the median of five seeds to $8k, and the freight-wagon bound is 6 h (was 5).

## 2.0-alpha.15: free Buckboard
The Buckboard's wages and feed ($1.40 a day, about $510 a game year) went to $0, with Texas joined in 1860 in both runs. Bot: `node tools/playtest.js --strategy trader,cautious,fighter,casual --hours 12 --seeds 10`, median net worth (seeds 101–1010).

| Strategy | 4 h before | 4 h after | 12 h before | 12 h after | 12 h range after |
|---|---|---|---|---|---|
| Trader | $14.1k | $12.0k | $115.2k | $124.6k | $86.1k–$146.6k |
| Cautious | $11.8k | $11.9k | $109.1k | $119.5k | $88.4k–$141.8k |
| Fighter | $9.4k | $10.2k | $100.3k | $120.5k | $88.2k–$135.4k |
| Casual | $2.2k | $2.4k | $13.7k | $14.8k | $4.7k–$23.6k |

The farm wagon comes at the same time (0.88 h; casual 1.8 h). The direct saving is small; most of the 8–20% at 12 h is the games taking different turns, since one changed dollar changes later choices. No game went broke. The lowest casual game fell ($7.8k to $4.7k), within the casual spread seen before.

## 2.0-alpha.11: roads
Wagons now follow roads. Between towns less than 500 miles apart the median road is 1.5× the straight line in 1862 and 1.8× from 1870, and in 1860 Denver's roads on the map's dates ran northeast only. Bot: 4 strategies × 12 h (about one game year each), medians over seeds 6–15; worst = lowest 12 h net across trader, cautious and fighter games.

| Setting | Trader 12 h | Cautious | Fighter | Casual | Worst | Trader 4 h |
|---|---|---|---|---|---|---|
| alpha.10 (straight lines, $800) | $146k | $140k | $142k | $6.6k | $110k | $16.7k |
| Roads, $800 | $92k | $88k | $80k | $4.1k | $17k | $3.5k |
| Roads, trails open 1860, $1,200 | $119k | $112k | $119k | $8.9k | $93k | $8.3k |
| **Roads, trails open 1860, $2,000 (chosen)** | $121k | $123k | $114k | $11.1k | $70k | $11.8k |

Also measured and rejected: $1,600 alone (worst game $20k), wagons 20% faster (changes every year, not just the start), trails 1860 plus faster wagons (one fighter went broke), starting in 1862 (worse at every point). On seeds 1–5 the chosen setting gives trader $128k, cautious $112k, fighter $119k, casual $9.1k, with the farm wagon at about 1 h (alpha.10: 1.8 h). No game went broke in 15 seeds per strategy; a few sat idle for a while (at most 1,932 game hours) before recovering. The chosen setting finishes the first game year about 15% below alpha.10 and reaches the first wagons sooner. Casual play is above alpha.10.

Not solved: a game at $0 with one wagon can only recover by selling a wagon (a third of its price), and the bot never sells one.

## 2.0-alpha.7: the 1849 map
Pueblo is now Denver's nearest town (89 miles; Central City was 28), which slowed the opening. Median net worth:

| Setting | Casual 8 h | Casual 12 h | Casual 2nd wagon | Trader 12 h | Trader 48 h |
|---|---|---|---|---|---|
| alpha.6 (old map) | $5.7k | $14.0k | 4.5 h | $133k | $170k |
| $500, sell 0.48 | $0.9k | $4.8k | 10.1 h | $100k | $185k |
| $500, sell 0.52 | $3.8k | $13.9k | 5.5 h | $186k | $531k |
| **$800, sell 0.50 (chosen)** | $4.8k | $11.9k | 3.9 h | $148k | $325k |

Casual: 8 seeds (alpha.6: 3). Trader: 3 seeds; results vary widely between seeds ($259k to $607k at 48 h for the chosen setting). 0.52 was rejected because late wealth runs away. The chosen setting still ends richer than alpha.6, so money sinks matter more now.

## 2.0-alpha.6 (old map)
Bot: `node tools/playtest.js --strategy trader --hours 12 --seeds 3`. One "hour" = 30 game days at Normal speed. Start Denver, 1860. The bot does not use hired hands or reroute, and economy data is scaled to 1876.

## Trader (1 seed)
| Bot hours | Net worth | Note |
|---|---|---|
| 1 | $1.2k | |
| 4 | $24k | 3 wagons |
| 12 | $133k | 6 wagons |
| 24 | $206k | |
| 48 | $261k | peak |
| 72 | $156k | decline (growth stops at 1876) |

About 20 game years ends near $200k leveled. Second wagon bought about game day 41.

## Casual
12 h $3.8k; 24 h $31k; second wagon about day 135.

## Cautious and fighter
Within about 10% of the trader at one game year.

## Guards
Balance guards live in `tests/playtest.test.js`. Rerun the bot after any change to prices, upkeep, tax or order timing, and record the numbers here.
