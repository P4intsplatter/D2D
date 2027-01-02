# To do

Items that are agreed but not scheduled. Move an item into the plan when it is picked up.

**Candidates for next projects**

## A. Minigames

- "Packing the Wagon" could use the full goods list, but needs artwork
- Poker needs better art for the tables, and "less-AI" format
- Fix the portraits and names of the poker players
- Frontier dishwashing: dishes pile up and each kind needs its own method (sponge for light, sand scour for heavy, no soap on cast iron)
- Hunting or fishing on the trail, in place of Whack-a-Weevil

## B. Style

- Decorative frames, hand-annotated ledgers
- Town screen
- Continue to develop the "antique parchment" look of the map.
- Close-up vegetation when fully zoomed in: stylized trees, slopes and snow

## C. Game Development

**Crafts** (all seven are in, 2 Jan 2027)

- Art for the 63 pieces, by the owner: `art/craft_<id>.webp`, `"art": true` in `data/crafts.json` and a line in `sw.js`. Inventory and Home then show it

**Suggested order (Milestone 9, Build the Town)**

- First, on its own: make population and economy saved, living values instead of a formula, running to 1890. Measure that before adding anything.
- Then let towns grow and decline because of the player. Done when two playthroughs reach 1880 with visibly different towns.
- The extra settlements, rail shipping and competitors come after, because they need towns that can change.

### 1. Game time engine ideas, not yet built

**Months**

- Seasonal demand for ordinary goods (today only through seasonal events)
- Population that responds to the economy and the player (today a preset curve)
- Migration between towns
- Local businesses that open, grow and fail
- Mining/regional outputs change over time (currently fixed rates, scaled by population)
- Larger infrastructure projects

**Years**

- Population and economy after 1876
- Town decline and abandonment caused by events in the game
- Regional economic shifts
- Railroads that affect play (today only lines on the map)
- Telegraph (today only a headline)
- Historical events with consequences (today only headlines)
- Political changes that affect play (today only borders on the map)
- Technological and industrial change

### 2. Market interface

- more "ledger-like" interaction for the market that also shows loading times, spoil times, how many until the price change, how long until price reset (for planning auto-ship routes), and possibly a supply graph.
- Limit how much money a town can spend
- Decide: should prices keep falling below the 0.6x floor when a town is flooded?

### 3. Infrastructure and map

- Railroads and telegraph
  - Telegraph: faster and more frequent news from distant towns, as a strategic advantage
  - "Railhead": apply only once the railroad arrives
- Rail, river and coastal shipping as paid services. Openings, upgrades and closures never overwrite the source dates
- Turn the map's 30 extra settlements into trading towns: Spokane Falls, Tacoma, Pendleton, Astoria, Butte, Missoula, Lewiston, Virginia City NV, Reno, Ogden, Rawlins, Leadville, Durango, Stockton, San Diego, Fresno, Phoenix, Tombstone, Las Vegas NM, Abilene KS, Kansas City MO, St. Joseph, Houston, Dallas, Laredo, Chihuahua, Paso del Norte, Hermosillo, Guaymas and Monterrey
  - Each needs population, a line in `data/specialties.json`, flavor text and terrain
  - Suggested spacing: at least 40 miles in a straight line. Seven fail: Tacoma, Pendleton, Virginia City NV, Reno, Ogden, Dallas and Paso del Norte. Suggest replacements in empty parts of the map
- Update supply when a new town opens (today a new source of goods never makes older towns cheaper)
- Rail and road access that affects prices
- Fords and ferries, road and ferry congestion
- Player investment in docks, roads or ferries
- "Bushwacking" in a straight line across the map, but bound by terrain
- Let what a town makes, and its type, change over time
- Late-game competition
- Decide: a religious settlement type, or drop the idea

### 4. History and the World

- Conditional historical events, with causes and effects
- Make railroad headlines depend on the game (today "The last spike is driven" always prints in 1869)
- Give major headlines an effect on play (for example, the Panic of 1873)
- Mining discoveries that found or change towns
- Competitors and historical figures (Hearst, Rockefeller), under the same rules as the player
- Player investments that change nearby towns
- A lasting record of how this game's world has diverged
- More headlines for 1874–1890: only 9 of the 27 fall there

### 5. Undeveloped Additions

- More basic goods carried by rails and ferries: Bulk tea, bale tobacco, bale cotton, cannons, stones like marble and limestone.
- Storage and distribution outside the home town
- Historical events
- Competitors
- Carmen-Sandiego-style celebrity bounties
- hunting for food
- Production facilities the player can own
- Banking, loans and insurance
- Long-term supply contracts
- Larger warehouses or distribution centers outside the home town

### 6. Possible balances

- cargo weight or wagon condition slows travel?
- Limit to number of wagons? Management costs for large fleets?
- Currently all guards cost the same. Raise prices/benefits for guards on bigger wagons?
- News triggers to add with their system:
  - Railroad proposed, under construction, opened
  - Town abandoned, or changing type
  - Large rise or fall in population
  - Business opened, closed or bankrupt
  - Competitor's major move
  - Player's gifts to the home town

### 7. Rumors and small fixes

- Rewrite the rumors: more vernacular, and allusions such as "pays well for food" instead of naming goods
  - Decide: what makes a rumor about a kind of goods true? Suggested: at least one good of that kind pays well there
  - Decide: is a round of drinks still worth $10 to $20 when the tip is vaguer?
- The first week: every town opens with overfull shelves, so early hauls rarely pay
- Army supply work says a government agent is "paying well for aid", which reads oddly for rifles (`src/press.js`, `src/ui/contracts_ui.js`)
- Roads that run side by side were drawn twice on the map (noted before the roads were redrawn, so check first)
- Decide: contracts still have level limits, though wagons no longer do

## D. Compatibility and structure

- Cloud sync (`docs/SYNC_PLAN.md`); choose a license.
- Real-device checks: install, offline, phone sizes.
