# Balance measurements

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
Bot: `node tools/playtest.js --strategy trader --hours 12 --seeds 3`. One "hour" = 30 game days at Normal speed. Start Denver, 1860. The bot does not use agents, hired hands or reroute, and economy data is scaled to 1876.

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
