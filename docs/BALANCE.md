# Balance measurements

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
