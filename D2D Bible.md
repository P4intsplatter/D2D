# **DUST TO DOLLARS**

## **Game Design Bible & Development Specification**

**Version 1.1 — Updated for 2.0-alpha.8**

**Starting project:** Frontier Freight  
**Setting:** American West, beginning around 1860  
**Genre:** Economic simulation, merchant trading, freight logistics, and alternate-history sandbox  
**Platform:** Browser-based (installable PWA), single-player; desktop and phone layouts

---

# **1\. Purpose of This Document**

This document establishes the design vision, technical direction, and development priorities for **Dust to Dollars**.

Dust to Dollars is an evolution of the existing browser game **Frontier Freight**. The existing game is the foundation of the project. Its working systems, code, content, and technical architecture should be examined, preserved, and expanded wherever practical.

This is not a greenfield development project.

The goal is not to discard Frontier Freight and build a new game from scratch. The goal is to transform its existing trading and freight simulation into a deeper economic and historical sandbox.

This document replaces the previous development specifications, `SPEC.md` and `NEXT.md`, as the primary design and development reference. Before those files are deleted, their useful technical information, unfinished work, and unique requirements must be reviewed and incorporated into this document or the appropriate project documentation.

## **Source of Truth**

Development should follow this order of authority:

1. **The running application and existing source code** establish what is currently implemented.  
2. **This document** establishes the intended game design, technical direction, and future development goals.  
3. **Tests and documented behavior** establish what existing systems are expected to do.  
4. **Project notes and historical specifications** provide useful context but should not override the current implementation or this document.

If the code and this document disagree, do not silently change either one. Identify the discrepancy, explain its implications, and determine whether the code or specification needs updating.

The development assistant must distinguish between:

* Features already implemented.  
* Features that are partially implemented.  
* Features that exist but need improvement.  
* Features that are planned but have not been implemented.

Do not describe a planned feature as though it already exists.

---

# **2\. Game Overview**

## **Core Concept**

The player begins as a small independent merchant operating freight wagons across the American Midwest and West.

The objective is to build a successful trading and transportation business by purchasing or acquiring goods where they are plentiful and selling them where demand and prices are higher.

The world evolves over time. Towns grow, mining discoveries create boomtowns, droughts disrupt agriculture, railroads change transportation economics, and settlements rise and decline.

The player must anticipate these changes while managing freight operations, identifying commercial opportunities, and adapting to a changing frontier.

The larger objective is to create a world that feels historically grounded but is not restricted to the actual historical sequence of events.

The player should be able to influence the economic development of the West and create an alternate history through commercial decisions, investments, infrastructure, and competition.

## **Central Gameplay Loop**

1. The player hears news or reads newspaper announcements about developments in other towns. This helps them research markets and identify opportunities as an entrepreneur would. Later game development may include telegraphs and other communication systems.  
2. Purchase merchandise.  
3. Organize and load freight wagons.  
4. Select a destination and transportation route.  
5. Transport cargo across established routes, difficult terrain, or faster and more dangerous alternatives.  
6. Deal with transportation risks, including outlaws, weather, damaged equipment, and difficult terrain.  
7. Arrive, unload, store, distribute, and sell merchandise.  
8. Reinvest profits in equipment, employees, businesses, and infrastructure.  
9. Repeat while the economic and historical landscape changes.

The central challenge is not simply making money. It is making money efficiently while managing time, transportation capacity, market demand, capital, and risk under the real constraints of the period.

## **Long-Term Vision**

Dust to Dollars should grow beyond a simple buy-low/sell-high trading game.

The player may eventually become:

* A regional merchant.  
* A large freight operator.  
* A warehouse and distribution owner.  
* A supplier to mines, ranches, settlements, and governments.  
* An investor in businesses and infrastructure.  
* A railroad developer.  
* A major economic influence in the developing West.

The game should support different approaches to building wealth rather than requiring every player to follow the same progression.

---

# **3\. Core Design Principles**

The following principles should guide all development decisions.

## **A. A Living Economy**

Markets must respond to supply, demand, population, production, consumption, transportation, and world events.

Prices should not be permanently fixed.

The economy should create opportunities and problems through the interaction of its systems rather than relying exclusively on scripted price changes.

## **B. Freight Has Real Costs**

Larger shipments require more time, labor, animals, equipment, storage, and capital.

Increasing transportation capacity must not create unlimited economic growth.

A larger operation should offer greater potential revenue but also introduce greater operating expenses, logistical complexity, and financial risk.

## **C. Markets Have Finite Capacity**

Towns cannot purchase unlimited quantities of merchandise.

Large shipments may saturate local demand, reducing prices and requiring extended selling periods or distribution plans.

The player should consider a market's ability to absorb a shipment before committing capital and transportation resources.

## **D. Time Is a Strategic Resource**

Players experience days, plan around months, and build their businesses over years.

Travel, loading, unloading, production, sales, and construction all consume time.

Time should be a meaningful economic constraint, not merely a display feature.

## **E. History Changes the World**

The game should feature recognizable historical conditions and developments between approximately 1860 and 1890\.

However, actual historical outcomes should not be guaranteed.

The player and the simulation must be able to create a different economic and historical future.

## **F. Player Freedom**

Players should be able to pursue different commercial strategies rather than being forced into one optimal trading route.

There should be multiple viable ways to build a business, manage risk, and respond to changing conditions.

## **G. Build on What Works**

Existing Frontier Freight systems are valuable project assets.

New development should preserve working functionality whenever practical.

A feature should not be rewritten merely because a developer prefers a different implementation or framework.

Changes to existing systems should have a clear purpose and be tested against their previous behavior.

## **H. Complexity Must Serve Gameplay**

The simulation should be detailed enough to create meaningful decisions without attempting to simulate every person, business, or activity in the historical world.

Only simulate details at a finer level when they can meaningfully affect gameplay.

---

# **4\. Existing Project and Development Strategy**

## **Frontier Freight as the Foundation**

Frontier Freight already provides a playable foundation for Dust to Dollars.

The existing application should be treated as the starting implementation, not as a disposable prototype.

The current project includes systems and content for areas such as:

* Towns and regional markets.  
* Tradable goods.  
* Wagon freight and transportation.  
* Dynamic pricing and market inventory.  
* Weather and travel risks.  
* Outlaw encounters and guards.  
* Contracts and commercial opportunities.  
* Player progression and skills.  
* Wagon condition, repairs, and cargo.  
* Financial records and business management.  
* Saving and loading game progress.  
* Browser installation and offline functionality.  
* Automated testing and development tools.

The precise implementation and status of each feature must be verified by inspecting the current repository.

The existing project has been developed in plain JavaScript using a browser-based application architecture. Do not assume that it uses React, TypeScript, Vite, or another framework.

## **Initial Development Audit**

Before making substantial changes, inspect the complete project.

Identify:

1. The existing application entry point.  
2. The current directory and module structure.  
3. The rendering and interface architecture.  
4. The simulation and game-state architecture.  
5. The existing town and commodity data.  
6. The market and pricing systems.  
7. The freight and travel systems.  
8. The time advancement system.  
9. The save/load implementation.  
10. Existing automated tests.  
11. Existing balancing and configuration files.  
12. Known bugs, incomplete features, and outstanding development work.

Create an accurate inventory of existing functionality.

Do not replace existing systems before understanding how they work and how other systems depend on them.

## **Development Approach**

Development should proceed incrementally.

For each major change:

1. Inspect the existing implementation.  
2. Identify the systems and data affected.  
3. Determine whether existing functionality can be extended.  
4. Make the smallest sensible architectural change.  
5. Add or update tests.  
6. Run the existing test suite.  
7. Verify that previously working features still function.  
8. Document any important changes.

Refactoring is appropriate when it improves maintainability, reliability, or the ability to implement the intended game systems. It should not become an end in itself.

---

# **5\. Time and Simulation Model**

Use a player-controlled simulation clock.

The player can pause, advance at normal speed, or accelerate time.

Initial suggested clock settings:

* Normal speed: 1 game day per 2 real-world minutes.  
* Fast speed: 1 game day per 15 real-world seconds.  
* Pausing: Always available.

These values must be configurable and may change during balancing.

The simulation should use a central clock rather than independent timers for individual wagons or towns.

## **Different Time Horizons**

**Days:**

* Wagon travel.  
* Loading and unloading.  
* Market transactions.  
* Weather.  
* Contracts and encounters.  
* Local production and consumption.  
* Immediate business operations.

**Months:**

* Seasonal demand.  
* Population changes.  
* Temporary town booms and busts.  
* Business development, creation, and upgrades.  
* Mining production and other regional industries.  
* Larger infrastructure projects.  
* Migration and changes in commercial activity.

**Years:**

* Major historical developments.  
* Railroad and telegraph expansion.  
* Regional economic changes.  
* Political and institutional changes.  
* Town creation, development, and decline.  
* Long-term technological and industrial changes.

## **Campaign**

Initial target: approximately 1860–1890.

The player should be able to continue in an endless sandbox after the main historical period.

The passage of time should feel meaningful. The campaign should not compress decades into a few days of play, nor make individual years take so long that long-term planning becomes tedious.

The exact relationship between real time and game time should be tested through play.

## **Important Technical Requirement**

The simulation must support advancing multiple game days in one operation without changing the outcome compared with advancing one day at a time, assuming the same initial state, random seed, and player decisions.

Use a consistent internal simulation time unit. A game hour is a reasonable starting point, but the existing time architecture should be evaluated before changing it.

The interface may present time primarily in days while the simulation tracks more precise intervals.

## **Event Processing**

Events should be processed according to their scheduled game time.

Examples include:

* Shipment arrival.  
* Contract expiration.  
* Weather changes.  
* Market update.  
* Production milestone.  
* Railroad construction milestone.  
* Business opening or closure.

Do not continuously calculate every wagon's position or every market's status on every animation frame when an event-based calculation is sufficient.

---

# **6\. Freight and Transportation System**

Freight is one of the most important game systems.

Freight capacity must not be a simple multiplier for generating wealth.

Every shipment consumes time and resources throughout its entire lifecycle.

## **Shipment Lifecycle**

1. Loading.  
2. Transportation.  
3. Arrival and unloading.  
4. Market storage.  
5. Selling or distribution.

Each stage has independent throughput limitations.

The player should experience the practical consequences of moving large quantities of goods.

## **Wagon Characteristics**

Every wagon should eventually account for:

* Maximum weight capacity.  
* Maximum cargo volume.  
* Base travel speed.  
* Maintenance requirements.  
* Current condition.

Additional future attributes may include:

* Loading rate.  
* Unloading rate.  
* Crew size.  
* Animal pulling capacity.  
* Operating expenses.  
* Specialized cargo handling.

The existing wagon system should be extended where possible rather than replaced without reason.

## **Cargo Characteristics**

Every commodity should eventually have its own economic and physical characteristics:

* Weight per unit.  
* Volume per unit.  
* Base price.  
* Perishability, where applicable.  
* Storage requirements, where applicable.  
* Handling requirements, where applicable.  
* Production and consumption characteristics.

Weight and volume constrain wagon capacity.

## **Travel Time**

Travel duration should account for:

* Distance.  
* Cargo weight.  
* Equipment condition.  
* Wagon type.

Additional factors should be incorporated where supported by the existing systems:

* Terrain.  
* Road and trail quality.  
* Weather.  
* Animal team.  
* Route congestion.  
* Elevation and difficult crossings.

Larger or heavier shipments should generally require more transportation resources.

Technology and upgrades should improve efficiency but must not eliminate physical limitations.

## **Freight Scaling**

Adding wagons increases potential throughput but also creates additional expenses:

* Animals.  
* Drivers.  
* Feed.  
* Maintenance.  
* Warehousing.  
* Capital tied up in inventory.  
* Insurance or security, where applicable.  
* Management and coordination.

Large freight operations should make more money in absolute terms but should not automatically produce better returns on invested capital.

A larger operation should introduce new logistical challenges and financial exposure.

## **Freight Congestion**

Routes and towns may have finite handling capacity.

Examples:

* Limited warehouse space in smaller settlements.  
* Congested roads during certain seasons or events.  
* Limited ferry capacity across rivers.  
* Narrow mountain passes.  
* Limited loading and unloading labor.  
* Insufficient storage or distribution facilities.

Multiple arriving shipments may create queues for unloading.

Infrastructure investment can increase throughput.

## **Freight Balancing Principle**

A shipment is not complete when a wagon reaches its destination.

Its economic success depends on the entire process of purchasing, loading, transporting, unloading, storing, and selling the goods.

The player must always account for freight capacity, handling time, market demand, storage, and the effect of additional supply on prices.

---

# **7\. Market and Economic System**

Every town should have its own independent market.

The existing market and pricing systems should be preserved and expanded wherever possible.

## **Town Market Characteristics**

Each town should eventually track:

* Population.  
* Daily consumption of staple goods.  
* Local production of tradable goods, including perishables.  
* Current inventory.  
* Warehouse capacity.  
* Purchasing capacity.  
* Commodity prices.  
* Economic specialization.  
* Access to transportation.  
* Commercial competition.

Economic specialization may include food production, mining, hardware, animal husbandry, manufacturing, or other historically appropriate sources of wealth.

## **Market Mechanics**

Prices should respond to:

* Supply.  
* Demand.  
* Current inventory.  
* Population.  
* Local production.  
* Historical and simulated events.  
* Competing merchants.  
* Transportation access.  
* Shipment quantities.

Large shipments should influence the market price rather than being treated as an unlimited number of identical transactions at a fixed price.

## **Market Absorption**

Towns must have finite demand.

A merchant cannot arrive with unlimited flour and sell it all instantly. For example, a large shipment of flour to Deadwood may be profitable, but the player cannot expect to unload and sell unlimited quantities immediately.

Instead, the player may need to:

* Sell gradually as demand allows.  
* Store merchandise in a local warehouse.  
* Create a distribution plan for goods to nearby settlements.  
* Establish supply relationships with businesses.  
* Invest in additional storage or distribution infrastructure.

Long-term storage comes with risks, including spoilage, theft, deterioration, and capital tied up in unsold inventory.

The market should purchase goods gradually based on available demand and purchasing capacity.

As large quantities enter a market:

* Inventory increases.  
* Prices decline.  
* Selling takes longer.  
* Additional storage may be required.  
* Competing merchants may respond.

Markets should recover naturally as goods are consumed, population increases, and production changes.

## **Example**

Deadwood might have:

* 2,000 residents.  
* Daily flour consumption of 1,000 pounds.  
* Local production of 200 pounds per day.  
* Existing flour inventory of 3,000 pounds.

A merchant arriving with 25,000 pounds of flour cannot expect to sell everything immediately.

The player must consider the town's actual ability to absorb the shipment.

Only the largest population centers, or locations with access to outside markets through major transportation connections, should be capable of absorbing extremely large trades.

## **Important Balancing Principle**

Never allow a market to function as an infinite buyer at a fixed price.

---

# **8\. Towns and Regional Economies**

Towns should have distinct economic identities.

Examples:

| Settlement type | Economic characteristics |
| ----- | ----- |
| Mining town | Strong demand for food, tools, lumber, clothing, and equipment |
| Ranching community | Produces livestock, hides, and meat |
| Railroad town | Transportation and distribution hub with a broad economic portfolio |
| Agricultural settlement | Produces grain and livestock, with more limited demand for outside goods |
| Religious settlement | Distinct production and consumption patterns based on its community and economic organization |
| Military fort | Predictable supply requirements, including food, equipment, and other contracted goods |
| Native community or tribal trading center | Distinct economic needs, production, trade relationships, and cultural and political context |
| Boomtown | High demand, rapid population changes, and volatile prices |
| Established city (late game) | The closest to an ideal market for exchange of large quantities of goods, making large profits on minor differences or arbitrage |

These are broad economic categories, not rigid templates. Individual towns should have their own characteristics.

## **Town Development**

Town identities should change over time.

A mining camp might eventually become a substantial city. A railroad bypass might turn a prosperous settlement into a ghost town. A new transportation hub might create a major commercial center in a place that was historically insignificant.

In the late game, it should become harder to find isolated frontier settlements, and the player should face more established commercial competition.

Population, production, and consumption should evolve gradually and in response to economic conditions and world events.

## **Regional Relationships**

Towns should not function as isolated economic containers.

Their fortunes should be connected through:

* Trade routes.  
* Transportation infrastructure.  
* Labor and migration.  
* Production and consumption.  
* Competition for investment.  
* Access to resources.  
* Regional supply chains.

The success of one town may benefit neighboring communities while drawing commerce away from others.

A new railroad hub, for example, might help nearby agricultural producers while damaging the fortunes of an older freight stop.

## **Player progression developing a town**

The player will eventually settle on a hub for operations. this should be a formal decision to "Settle".

Once settled, a player will
* Build a Shop, where they can store materials without spoilage
* Build a Bedroom over the shop, where they can safeguard cash (cannot be stolen off wagons during transit)
* Build a small plot to produce food and staples for free
* Build a small saloon to offload goods automatically.
* Upgrade to a Mansion, becoming a key player in the local community
* Upgrade their community through establishment of historically accurate wealthy investments: a local bank, a theater, a main street, etc

Original text: "I picture this progression: 1) player picks a town as their "home". They build a homestead there, they can store wealth ("under the mattress" at first), they can grow the basic goods like salt pork and cornmeal. With enough capital they upgrade to a home above a freight office/livery, build a separate warehouse and eventually build a mansion in this town. Once they've built a mansion they invest in the community, and these investments create "buffs" for that town: a bank means more goods are available, a theatre means occasional excess parlor melodeons (a "big money" item)"


---

# **9\. Commodities**

Each commodity eventually needs its own economic and physical characteristics.

The existing commodity list and data structures should be retained as the starting point.

Do not replace or expand the commodity catalog without considering the effect on existing markets, saved games, and balancing.

Commodity data should be centralized rather than hardcoded throughout the simulation.

Commodities should have meaningful differences in weight, volume, value, handling, storage, production, and demand.

---

# **10\. Historical Events and World Simulation**

## **Alternate History and Historical Simulation Philosophy**

### **Core Principle**

Dust to Dollars is an alternate-history economic sandbox grounded in the geography, technology, people, institutions, and economic conditions of the American West during the late 19th century.

**History establishes the starting conditions, but not the predetermined outcome.**

The game should create a believable historical setting without attempting to recreate the exact sequence of events that occurred in real history.

Historical accuracy should provide context, constraints, and plausibility, but must never prevent the player or simulation from creating a different historical outcome.

### **Historical Foundations**

Use real historical information to establish:

* Geography, terrain, rivers, mountains, and natural resources.  
* The locations and approximate starting conditions of historical towns.  
* Existing railroads, roads, telegraph lines, and infrastructure at the outset.  
* Geographic, financial, and engineering constraints on new infrastructure.  
* Regional industries, agricultural conditions, and economic specialization.  
* Available technologies, transportation methods, and construction capabilities.  
* Historical businesses, organizations, and notable individuals such as economic competitors or outlaws.  
* The general political, social, and economic conditions of the period.

These foundations should be historically researched and internally consistent.

Historical information should not be used to force events to follow the actual historical timeline.

### **Mutable History**

The following should be capable of changing through simulation:

* Town growth, decline, and economic specialization.  
* Mining discoveries and the success or failure of mining operations.  
* Railroad construction, expansion, and route selection.  
* Business formation, competition, investment, and bankruptcy.  
* Population growth and migration.  
* Regional trade patterns and economic centers.  
* The success, failure, influence, and fortunes of historical individuals.  
* The development of settlements that were historically insignificant or never became important.

The player should be able to create historically plausible developments that did not occur in reality.

Normal history may unfold if the player takes no action and conditions support it, but the game must not force the historical outcome.

For example, a player may establish a railroad hub in a settlement that never became a major railroad center historically.

This investment should influence transportation costs, migration, population, commerce, nearby industries, land values, and the economic fortunes of surrounding towns.

The simulation should calculate these consequences rather than referencing a predetermined historical outcome.

### **Historical Figures and Organizations**

Important historical individuals and organizations should be represented as competitors, investors, business owners, political actors, or other simulated agents.

They may begin with historically informed attributes, including:

* Starting wealth and resources.  
* Business interests and regional preferences.  
* Skills, knowledge, and experience.  
* Relationships and business connections.  
* Investment tendencies and risk tolerance.  
* Long-term objectives.

Historical figures must not have guaranteed historical outcomes.

A historically successful individual may fail. A relatively unknown competitor may become powerful. The player may outperform, cooperate with, or undermine historical businesses and individuals.

Their behavior should follow the same economic and logistical rules that govern the player.

Historical figures should have historical identities, not scripted destinies.

### **Historical Events and Alternate Outcomes**

Historical events should generally be modeled as conditional developments rather than mandatory scripted outcomes.

Use the following event categories:

1. **Historical Anchors:** Established conditions at the beginning of the campaign, including major geographic, economic, and political circumstances.  
2. **Conditional Historical Events:** Developments that may occur when appropriate economic, geographic, or political conditions exist.  
3. **Random Opportunities:** Discoveries, investment opportunities, economic disruptions, and unexpected developments.  
4. **Player-Created Events:** Consequences of player investments, construction, business decisions, and expansion.  
5. **Emergent Events:** Developments resulting from interactions between the economy, population, infrastructure, competitors, and environment.

Some historical events may have approximate expected dates, but their occurrence, magnitude, location, and consequences should remain subject to simulation.

For example, a mineral rush should emerge from mineral availability, exploration, investment, transportation access, and the decisions of competing individuals and organizations.

### **Historical Plausibility**

The simulation should distinguish between common, plausible, unusual, and exceptional outcomes.

Events should be influenced by geographic, economic, technological, financial, and social conditions.

The goal is not to prevent alternate outcomes, but to ensure that significant developments have believable causes.

The player should be able to accomplish extraordinary things, but large accomplishments should require appropriate resources, time, planning, and investment.

### **Simulation Granularity**

Use different levels of simulation detail depending on the importance of the subject.

* Geography and major terrain features should be relatively fixed.  
* Towns should be simulated as individual economic and population centers.  
* Important businesses should be individually simulated.  
* Minor businesses and general economic activity may be represented through aggregate production and demand.  
* Important historical individuals and competitors should be individually simulated.  
* Commodity prices, inventories, and freight operations should operate at the town level.  
* Major regional developments should emerge from interactions between towns, businesses, infrastructure, and population.

Do not simulate every individual resident or small business unless doing so creates a meaningful gameplay benefit.

### **Simulation Time Scales**

**Daily:**

* Transportation.  
* Freight handling.  
* Inventory.  
* Sales.  
* Immediate events.  
* Local market activity.

**Monthly:**

* Population changes.  
* Business performance.  
* Market demand.  
* Investment.  
* Production.  
* Construction progress.

**Annual:**

* Regional development.  
* Major infrastructure.  
* Political changes.  
* Long-term historical trends.

Only simulate details at a finer level when they meaningfully affect gameplay.

### **Historical Divergence and World Continuity**

The simulation should maintain a coherent record of major developments and their consequences.

If a player establishes a new railroad hub, the world should respond consistently. Nearby towns may grow or decline, businesses may relocate, competitors may change their plans, and trade routes may shift.

Historical divergence should propagate through the simulation rather than simply changing a town's name or population.

The world should never silently revert to historical outcomes simply because the actual historical timeline followed a different path.

**The ultimate objective is a believable alternate history: a world that feels like the American West of the 1870s, but whose future is determined by the player and the simulation rather than by a history book.**

---

# **11\. World History and Information Systems**

The game should eventually maintain a record of important events that occur during each playthrough.

This is important because Dust to Dollars is intended to create a different history in each campaign.

The player should be able to learn about the world through newspapers, rumors, announcements, and other period-appropriate communication systems.

## **World History Record**

Track important developments such as:

* Mining discoveries.  
* Town founding and abandonment.  
* Railroad proposals and construction.  
* Business openings, closures, and bankruptcies.  
* Major investments.  
* Significant changes in ownership.  
* Population booms and declines.  
* Major weather events and economic disruptions.  
* Player accomplishments.  
* Important competitor actions.

The record should describe what actually happened in the current game, not simply repeat historical events from real life.

## **Newspapers and Rumors**

Newspapers and rumors should provide useful information about the world.

Examples:

* A new mineral discovery may create demand for tools and supplies.  
* A town may be experiencing a food shortage.  
* A railroad company may be considering a new route.  
* A competitor may be opening a business.  
* A major employer may be expanding or closing.  
* A regional drought may threaten agricultural production.

Information should be useful but not necessarily complete or perfectly accurate.

The player should have opportunities to interpret information, anticipate changes, and take commercial risks.

## **Communication Technology**

Communication should evolve with the period.

Early game information may rely on:

* Newspapers.  
* Travelers.  
* Merchants.  
* Local rumors.  
* Contracts and personal relationships.

Later technologies may include:

* Telegraph networks.  
* More frequent commercial reports.  
* Improved access to distant market information.

Communication infrastructure may become a strategic advantage.

---

# **12\. Business Development and Progression**

Players should progress from independent merchants to major freight operators and business owners.

Potential progression:

1. Purchase or acquire an initial wagon.  
2. Accumulate wealth through advantageous trades.  
3. Expand wagon capacity.  
4. Hire employees and drivers.  
5. Establish warehouses and distribution arrangements.  
6. Purchase additional wagons.  
7. Develop advantageous infrastructure for trade routes.  
8. Create and fulfill supply relationships and contracts.  
9. Invest in production and other businesses.  
10. Establish a major freight or trading company.  
11. Participate in larger infrastructure and regional development.

Progression should create new opportunities rather than simply increasing numerical bonuses.

## **Different Commercial Strategies**

Different approaches should remain viable.

**Speculator:** Anticipates price changes by buying early and holding inventory.

**Merchant:** Specializes in local trading, identifying needs, shortages, and profitable opportunities.

**Freight operator:** Builds transportation capacity to deliver goods and adapt to changing markets.

**Contractor:** Fulfills large supply contracts for governments, businesses, settlements, and other organizations.

**Entrepreneur:** Invests in production, businesses, and infrastructure to secure supply and generate income.

The player should be able to combine these strategies.

---

# **13\. Existing Technical Architecture and Development Direction**

## **Guiding Principle**

**Extend the existing architecture before considering a replacement.**

Frontier Freight was built as a browser-based JavaScript game. The current application and its code conventions should remain the default technical foundation unless there is a specific reason to change them.

Do not migrate the project to React, TypeScript, Vite, or another framework simply because those technologies are common in game development.

The existing architecture should be evaluated on its merits.

## **Existing Technology**

The current project uses a browser-based application architecture built around JavaScript.

The existing implementation includes:

* JavaScript modules.  
* Browser DOM-based interface elements.  
* Canvas-based map rendering.  
* Data-driven game content.  
* Browser-based saving and loading.  
* Offline and installable application support.  
* Automated tests and development tools.

The exact architecture, dependencies, and module responsibilities must be verified against the current source code.

## **Technical Direction**

Continue using the existing technology unless a change provides a clear, measurable benefit.

Potential future improvements may include:

* More explicit module boundaries.  
* Improved simulation-state management.  
* Centralized configuration and balancing data.  
* Stronger validation of game data.  
* Improved save compatibility and migration.  
* Better automated simulation testing.  
* More efficient rendering.  
* Background simulation processing if performance requires it.

These are possible improvements, not instructions to rewrite existing systems.

## **User Interface**

Continue using the existing interface and rendering architecture.

The map, town panels, market interfaces, freight management, and other screens should evolve alongside the game systems.

The interface should prioritize information clarity over visual complexity.

New interface components should use the project's existing conventions unless there is a compelling reason to introduce a different approach.

## **Simulation Architecture**

The simulation should remain as independent from the interface as the existing architecture reasonably allows.

The interface should display game state and communicate player decisions.

The simulation should determine the consequences of those decisions.

A clear separation makes it easier to:

* Test economic systems without running the interface.  
* Advance time efficiently.  
* Run automated playthroughs.  
* Debug economic behavior.  
* Improve individual systems without rewriting the entire application.

If the current code already provides this separation, preserve and strengthen it.

## **Background Processing**

A Web Worker may eventually be useful for intensive simulation calculations.

However, do not introduce one prematurely.

First determine whether the existing simulation causes measurable performance problems.

If background processing becomes necessary, design the interface and simulation communication carefully so that the game remains deterministic and save-compatible.

## **Data and Configuration**

Economic values, commodity properties, town characteristics, and balancing variables should be centralized in appropriate data and configuration files.

Avoid hardcoding economic assumptions throughout the code.

This makes it easier to balance the game, add content, and test alternate economic conditions.

## **Save Compatibility**

The existing save system is an important part of the project.

New development must preserve existing player progress whenever practical.

When changes to the game-state structure are necessary:

* Provide a migration path for older saves.  
* Validate imported save data.  
* Handle missing or outdated fields safely.  
* Avoid silently discarding player progress.  
* Test loading and saving across versions.

Do not replace the save system without a clear technical justification.

## **Deterministic Simulation**

Use seeded random number generation for simulation events wherever practical.

Given the same initial state, random seed, and player decisions, the simulation should produce the same results.

This makes balancing, debugging, and testing much easier.

If the existing implementation does not provide deterministic behavior throughout, improve it incrementally.

---

# **14\. User Interface and Player Information**

The existing interface should be the starting point for future development.

Do not rebuild the entire interface merely to conform to a new design preference.

The long-term interface should provide access to the following information and activities.

## **Main Screen**

**Top HUD navigation:**

* Current date.  
* Current money and financial status.  
* Pause/play.  
* Simulation speed.  
* Notifications.

**Main view:**

* Regional map.  
* Town locations.  
* Roads and trails.  
* Railroad lines, where available.  
* Wagon locations.  
* Active shipments.  
* Important regional developments.

**Town information:**

* Selected town.  
* Local market.  
* General available commodities.  
* Prices and inventory (based on the player’s last reliable information).  
* General Production and consumption.  
* Population and economic status.  
* Available businesses and services.

**Freight management:**

* Available wagons.  
* Cargo loading.  
* Shipment destinations.  
* Estimated travel time.  
* Current shipment status.  
* Freight expenses.  
* Loading and unloading progress.

**Business management:**

* Assets.  
* Finances.  
* Holdings by location.  
* Infrastructure.  
* Warehouse inventory.  
* Employees.  
* Contracts.  
* Business investments.

**World information:**

* News.  
* Rumors.  
* Historical developments.  
* Competitor activity.  
* Regional economic conditions.

The interface should reveal more information as the game develops, without overwhelming the player at the beginning.

---

# **15\. Development Priorities and Expansion Roadmap**

Dust to Dollars should be developed in stages.

The existing game already has a playable foundation. Development should focus on improving and expanding it rather than recreating its initial features.

## **Stage 1: Stabilize and Document the Existing Game**

Before major expansion:

* Audit the existing project.  
* Document the actual architecture.  
* Identify implemented and incomplete systems.  
* Review and preserve existing tests.  
* Identify known bugs.  
* Consolidate useful information from `SPEC.md` and `NEXT.md`.  
* Establish this document as the primary development specification.  
* Verify existing save compatibility.

The result should be a reliable, documented starting point.

## **Stage 2: Strengthen the Economic Simulation**

Focus on the economic systems that support the central gameplay loop.

Priorities:

* More realistic market absorption.  
* Finite purchasing capacity.  
* Gradual/scheduled selling.  
* Improved inventory and storage behavior.  
* Supply and demand relationships.  
* Production and consumption.  
* Better economic feedback from population and local industry.  
* Competitor influence on markets.

The objective is to make trade decisions more meaningful and prevent runaway economic scaling.

## **Stage 3: Deepen Freight and Logistics**

Improve the physical and economic limitations of freight operations.

Priorities:

* Loading and unloading throughput.  
* Freight handling costs.  
* Weight and volume limitations.  
* Storage capacity.  
* Route congestion.  
* More meaningful travel costs.  
* Improved transportation infrastructure.  
* Better management of multiple wagons and shipments.

The objective is to make freight a strategic system rather than simply a way to move inventory between markets.

## **Stage 4: Develop Towns and Businesses**

Expand the economic simulation beyond individual market prices.

Priorities:

* Town growth and decline.  
* Population changes.  
* Local production.  
* Business creation and failure.  
* Warehousing and distribution.  
* Regional supply chains.  
* Commercial competition.  
* Investment opportunities.

The objective is to make towns feel like developing economic communities rather than static trading locations.

## **Stage 5: Introduce Alternate-History Development**

Begin expanding the world simulation.

Priorities:

* Conditional historical events.  
* Mining discoveries.  
* Business competitors.  
* Major historical figures and organizations.  
* Railroad development.  
* New settlements.  
* Regional investment.  
* Emergent economic and historical events.  
* Persistent world-history records.

The objective is to let the player influence the development of the West.

## **Stage 6: Expand Infrastructure and Long-Term Business**

Potential systems:

* Telegraph networks.  
* Railroad construction and ownership.  
* Larger warehouses and distribution centers.  
* Production facilities.  
* Banking and financing.  
* Insurance.  
* Long-term commercial contracts.  
* More sophisticated business ownership.

These features should be introduced only when the existing economy and freight systems can support them.

---

# **16\. Development and Testing Priorities**

Every major system should have appropriate tests.

The simulation should be testable independently of the browser interface.

## **Freight Testing**

* Larger shipments require greater handling time.  
* Overloaded wagons cannot operate normally.  
* Heavier cargo affects transportation efficiency.  
* Equipment upgrades improve efficiency without removing constraints.  
* Freight expenses scale meaningfully with operation size.  
* Multiple shipments can create congestion.  
* Unloading and storage capacity are finite.

## **Economic Testing**

* Markets cannot purchase unlimited quantities.  
* Oversupply reduces prices.  
* Town consumption gradually reduces inventory.  
* Local production affects supply.  
* Population affects demand.  
* Large merchants incur meaningful operating expenses.  
* Profitable routes do not generate unlimited wealth through repeated instantaneous transactions.  
* Market conditions recover over time when consumption exceeds incoming supply.

## **Time Testing**

* The simulation can advance multiple days in one operation.  
* Events occur at the correct game dates.  
* Pausing prevents world-state changes.  
* Fast-forwarding produces consistent results.  
* Time advancement does not skip important events.  
* Saving and loading preserve the current simulation date and pending events.

## **Scaling Testing**

Run automated simulations over extended periods, including a 20-game-year test.

Monitor:

* Player wealth accumulation.  
* Commodity prices.  
* Town inventories.  
* Freight throughput.  
* Business profitability.  
* Town population.  
* Market saturation.  
* Competitor development.  
* Infrastructure investment.

Identify strategies that produce runaway profits or cause the economy to collapse.

The objective is not to prevent players from becoming wealthy. It is to ensure that wealth is earned through meaningful decisions and that the economy continues to function as the player grows.

## **Regression Testing**

New development must not unnecessarily break existing functionality.

Test:

* Existing wagon operations.  
* Existing trading.  
* Existing contracts.  
* Existing progression.  
* Existing encounters.  
* Existing saves.  
* Existing map and interface functionality.

A new feature is not complete simply because it works in isolation.

---

# **17\. Features to Avoid or Defer**

Do not attempt to build the entire vision immediately.

The game should remain focused on economic development, commerce, freight, and the changing frontier.

Features that should be deferred unless they become essential to the core game include:

* Multiplayer support.  
* Detailed individual citizen simulation.  
* Complex political systems.  
* Elaborate character or profile development.  
* Fully simulated military campaigns.  
* Detailed tactical combat.  
* Excessive crafting systems.  
* Large numbers of unrelated minigames.

Potential future features include:

* Town pages with individual locations such as general stores, saloons, churches, warehouses, and homesteads.  
* Banking and insurance.  
* More elaborate wagon and travel animations.  
* More detailed business ownership.  
* Railroad construction and management.  
* Telegraph networks.  
* More sophisticated contracts and supply relationships.

Future features should support the central economic simulation rather than distract from it.

---

# **18\. Instructions to the Development LLM**

Act as the lead developer for **Dust to Dollars**.

You are continuing development of an existing browser game called Frontier Freight.

Your job is to evolve the existing project into the game described in this document.

## **Primary Responsibilities**

1. Treat this document as the primary design specification.  
2. Treat the existing Frontier Freight source code as the starting implementation.  
3. Inspect the project before making substantial changes.  
4. Preserve working functionality whenever practical.  
5. Extend existing systems before considering replacements.  
6. Keep game systems modular and understandable.  
7. Avoid hardcoding economic assumptions throughout the code.  
8. Put balancing variables in centralized configuration files.  
9. Maintain compatibility with existing player saves whenever practical.  
10. Build automated tests for important economic, freight, and time systems.  
11. Avoid implementing future features prematurely.  
12. Explain major architectural decisions and document important changes.

## **Before Writing Substantial Code**

* Inspect the existing project structure.  
* Identify the current framework, libraries, and dependencies.  
* Identify the existing simulation architecture.  
* Identify how game state is stored and updated.  
* Identify existing data structures and configuration files.  
* Identify existing automated tests.  
* Review the current save system.  
* Determine which parts of the intended feature already exist.  
* Identify dependencies and potential conflicts.

Do not assume that a feature is missing simply because it is not described in an older specification.

Do not assume that a system needs to be rewritten because its implementation differs from a preferred architecture.

## **When Implementing a Feature**

1. Explain what the feature is intended to accomplish.  
2. Identify the existing systems it will affect.  
3. Determine whether existing code can be extended.  
4. Make changes in manageable stages.  
5. Test the new functionality.  
6. Run relevant existing tests.  
7. Check for regressions.  
8. Update documentation when appropriate.

## **Architectural Decisions**

Do not introduce a new framework, build system, database, or major dependency without explaining why it is needed.

In particular:

* Do not migrate to React simply because it is a popular UI framework.  
* Do not migrate to TypeScript simply because it provides static typing.  
* Do not introduce a Web Worker before there is a demonstrated performance need.  
* Do not replace the existing map or rendering system without a clear benefit.  
* Do not replace the save system without a migration plan.

The existing technology is the default until a specific problem justifies a change.

## **Development Discipline**

Build incrementally.

After each development stage:

* Ensure the application runs.  
* Verify the new functionality.  
* Run the relevant tests.  
* Ensure existing systems still work.  
* Document important changes.

Do not attempt to build the entire game in one enormous implementation.

If a requested feature is too large, break it into smaller, testable steps.

If the existing code has a problem that prevents a feature from being implemented safely, explain the problem and propose a limited solution before undertaking a major rewrite.

## **Historical and Economic Simulation**

Do not hardcode historical outcomes as mandatory events.

Historical information should establish plausible starting conditions and constraints.

The simulation should determine what happens next.

Economic systems should respond to supply, demand, transportation, investment, production, consumption, and competition.

The player and competitors must operate under consistent economic and logistical rules.

The world should remember what actually happened in the current playthrough.

---

# **19\. First Development Milestone**

**Milestone 1: Establish Dust to Dollars as a stable continuation of Frontier Freight.**

Before adding major new gameplay systems:

1. Inspect and document the current codebase.  
2. Verify the existing game can be built, run, and tested.  
3. Identify the actual status of existing features.  
4. Review `SPEC.md` and `NEXT.md` for useful information not already captured here.  
5. Consolidate any remaining relevant technical details into this document or appropriate supporting documentation.  
6. Establish this document as the primary design specification.  
7. Confirm that existing player saves remain usable.  
8. Identify the first set of improvements to the existing economy and freight systems.

The first major gameplay development milestone after this audit should be:

**A more realistic freight and market system in which shipment size, handling time, transportation capacity, storage, and market demand meaningfully constrain profitability.**

This is the foundation for the larger economic simulation.

---

# **20\. Project Identity and Guiding Philosophy**

Dust to Dollars is a game about commerce, opportunity, logistics, and the development of the American West.

The player begins with limited resources and must identify opportunities that others may overlook.

A town's fortunes may change overnight. A mining discovery may create a market for supplies. A railroad may transform a remote settlement into a commercial center. A competitor may build a business that threatens the player's livelihood. A decision made years earlier may shape the economic future of an entire region.

The game should reward planning, observation, investment, and adaptation.

It should not simply reward the player for accumulating the largest number of wagons or moving the greatest quantity of goods.

The world should be historically recognizable, economically believable, and capable of surprising the player.

**The world begins with history, but it is not obligated to repeat it.**

**The player isn't just making money in history. They're making history.**

---

# **21\. Implementation Status (2.0-alpha.8)**

Live build: https://p4intsplatter.github.io/D2D/ · Repo: https://github.com/P4intsplatter/D2D (Frontier Freight repo is obsolete). Details: `docs/CHANGELOG.md`, `docs/CLOCK.md`, `docs/FREIGHT.md`, `docs/BALANCE.md`, `docs/TODO.md`.

## Built
* **Time (§5):** whole game hours since 1 Jan 1860; one clock button, "Wagons ho!" on a route or "Wait a day" (1 game day per 5 real seconds), no pause button. Saved event queue (`src/scheduler.js`), deterministic whatever the advance granularity. Arrivals always stop the clock.
* **Freight (§6):** wagons with capacity and volume, wages and feed upkeep, guards (rudimentary combat and skills kept), trip events, reroute in transit, cash stays on wagons.
* **Orders:** small deals (up to $50, or the first 3 items) are instant; larger ones are timed jobs. Hired hands (3%, minimum $5) work 4x faster. Stuck jobs do not block the queue; queued orders can be reordered. Agents take 2% commission, no storage fees, and hold goods for sale or recall.
* **Markets (§7):** finite stock per town, price by quantity (`quoteLot`), sell multiplier 0.50, towns produce and store goods.
* **Towns (§8):** 45 towns appear in their founding year; population grows from founding to 1876; slow booms and busts (30–60 days); hubs (San Francisco, Salt Lake City, Denver) never go bust. Start in Denver, 1860.
* **Information (§11):** News logbook of the player's own journeys and events.
* **Interface (§14):** status bar, map, and seven tabs (Map, Town, Holdings, News, Saloon, Schedule, Settings); Holdings contains Inventory, Fleet and Warehouses; the Saloon is an empty page awaiting minigames. Three layouts: desktop two-column, phone portrait (bottom tab bar, slide-up panel, tap map to put panel away), phone landscape (icon-only tabs). Ledger opens from a book icon beside the town name.
* **Saves:** key `dtd_save_v2`, version 2; Frontier Freight saves are refused; transfer codes prefix `DD2`.
* **Tooling:** `npm test` (26 suites), `validate.js`, balance bot `tools/playtest.js`, `tools/verify_files.js`, Playwright smoke `tools/ui_smoke.py`.

## Not built
* Wagon unlock by capital and infrastructure (decided; `wagons.json` still uses `unlock_level`).
* World history and alternate-history events (§10), news and rumors fed by the world, competitors, railroads and telegraph (§11).
* Holdings (warehouses and buildings): tab is a placeholder. Settlement and Schedule are minimal.
* Population growth stops at 1876 although the campaign runs to 1890; economy data is scaled to 1876.
* A sharper scan of the 1849 map, if one is found (the map and town positions were done in alpha.7).
* Money sinks (theatre, bank, mansion, rail-station commission); cloud sync (`docs/SYNC_PLAN.md`).

## Known limits
* Balance bot does not use agents, hired hands or reroute.
* Real-device install and offline use have not been confirmed.

---

# **22\. Decisions Log**

1. Targets are desktop and phone (480 px was prototype only).
2. Start in 1860; towns appear in their founding year.
3. Time model rewritten around game hours and a saved event queue.
4. Frontier Freight saves are ignored; saving stays possible.
5. Combat, skills and guards are kept, rudimentary.
6. Wagon unlock by capital and infrastructure, not level (not yet built).
7. Cash stays on wagons.
8. Goods and wagons have volume.
9. Upkeep is wages plus feed.
10. Agents charge 2% commission and no storage fees.
11. Start in Denver.
12. Small deals instant; larger deals timed, with hired hands (3%, min $5, 4x faster).
13. Reroute in transit is allowed; arrivals always stop the clock and there is no pause button (replaces "Pausing: Always available" in §5).
14. Fast speed = 1 game day per 5 real seconds.
15. Booms and busts are slow (30–60 days, 0.6% per day); hub towns never go bust.
16. Map art and town placement are redone together as a separate step.
17. Tea, Carmen-Sandiego-style hunts and hunting stay out as ideas only.

---

**DUST TO DOLLARS**  
**Game Design Bible & Development Specification**  
**Version 1.1 — Updated for 2.0-alpha.8**
