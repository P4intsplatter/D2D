# What each town is known for

The game reads `data/specialties.json`; this page is the readable copy (after 2.0-alpha.19).

- **To change a town:** edit its line in `data/specialties.json`, run `node data/gen_economy.js` (it rewrites `data/economy.json`), then `node validate.js` and `npm test`. Update this page. Never edit `economy.json` by hand: a test compares the two.
- **Known for** goods are made in the largest amounts (1.5 times normal). **Also makes** goods are made in normal amounts.
- **Bought in:** what else a town uses still comes from its tags. It is cheapest next door to a source and dearest from 600 miles away, in a straight line. Everyday goods cost 25% less where they are made and usually sell at a profit in any town that buys them in; the 12 precious ones (`"precious"` in `data/goods.json`) only after a long haul. Only sources that were there when the town joined the game count (1860 for the first towns).
- The choices are best guesses at the history, not looked up. Wire Spools are plain annealed wire, which homesteads used in 1860 (the id in the data is still `barbed_wire`, so old saves keep working).

## Towns open in 1860
| Town | Known for | Also makes |
|---|---|---|
| Albuquerque | **Dried Beans** | Cornmeal, Wool Blankets, Range Cattle |
| Carson City | **Silver Bullion** | Placer Gold, Lead Galena, Pine Timber, Smelter Charcoal, Assay Balances, Draft Oxen |
| Denver | **Placer Gold, Picks & Shovels** | Silver Bullion, Iron Ore, Assay Balances, Smith Anvils, Frontier Whiskey, Lever Rifles |
| El Paso | **Frontier Whiskey** | Dried Beans, Silver Bullion |
| Eureka | **Redwood Planks** | Cedar Shingles, Pine Timber, Dried Salmon |
| Fort Benton | **Beaver Pelts** | Frontier Whiskey, Breeding Horses |
| Fort Kearny | **Trail Mules** | Draft Oxen, Cartridge Crates |
| Fort Laramie | **Draft Oxen** | Trail Mules, Beaver Pelts |
| Fort Worth | **Range Cattle** | Salt Pork, Breeding Horses, Cornmeal |
| Galveston | **Roasted Coffee, Imported Cigars** | Quinine Tincture, Laudanum Vials, Silk Dry Goods, Field Surgeon Kits, Heavy Canvas, Indigo Denim, Parlor Melodeons, Lamp Kerosene |
| Kettle Falls | **Dried Salmon** | Beaver Pelts, Breeding Horses |
| Los Angeles | **Breeding Horses** | Range Cattle, Canned Peaches, Frontier Whiskey, Dried Beans |
| Olympia | **Cedar Shingles** | Pine Timber, Hickory Spokes, Smelter Charcoal |
| Omaha | **Smith Anvils, Salt Pork** | Cornmeal, Wire Spools, Cartridge Crates, Lamp Kerosene, Service Revolvers, Hickory Spokes, Bituminous Coal, Railroad Watches |
| Portland | **Dried Salmon** | Pine Timber, Roasted Coffee, Heavy Canvas, Hard Tack, Railroad Watches, Lever Rifles, Hickory Spokes |
| Pueblo | **Range Cattle** | Salt Pork, Breeding Horses, Bituminous Coal |
| Sacramento | **Hard Tack** | Canned Peaches, Cornmeal, Hickory Spokes, Picks & Shovels, Wire Spools, Lamp Kerosene, Placer Gold |
| Salt Lake City | **Canned Peaches, Wool Blankets** | Cornmeal, Dried Beans, Hard Tack, Draft Oxen, Iron Ore, Smith Anvils |
| San Antonio | **Trail Mules** | Range Cattle, Wool Blankets, Service Revolvers, Lever Rifles |
| San Francisco | **Silk Dry Goods, Parlor Melodeons** | Railroad Watches, Imported Cigars, Roasted Coffee, Indigo Denim, Field Surgeon Kits, Laudanum Vials, Quinine Tincture, Assay Balances, Service Revolvers |
| Santa Fe | **Wool Blankets** | Trail Mules, Beaver Pelts, Dried Beans |
| Seattle | **Pine Timber** | Cedar Shingles, Bituminous Coal, Smelter Charcoal, Dried Salmon |
| The Dalles | **Breeding Horses** | Dried Salmon, Wool Blankets, Trail Mules |
| Tucson | **Copper Ingots** | Lead Galena, Silver Bullion, Cartridge Crates, Cornmeal |
| Walla Walla | **Cornmeal** | Hard Tack, Dried Beans, Draft Oxen |
| Yankton | **Heavy Canvas** | Lamp Kerosene, Cornmeal, Beaver Pelts |
| Yuma | **Lead Galena** | Heavy Canvas, Quinine Tincture, Dried Beans |

## Towns founded later
| Town | Known for | Also makes |
|---|---|---|
| Virginia City, MT (1863) | **Placer Gold** | Assay Balances, Smelter Charcoal |
| Boise City (1863) | **Dried Beans** | Placer Gold, Hard Tack, Canned Peaches |
| Helena (1864) | **Placer Gold** | Silver Bullion, Lead Galena, Copper Ingots, Assay Balances |
| Silver City, ID (1864) | **Silver Bullion** | Placer Gold |
| Prescott (1864) | **Placer Gold** | Copper Ingots, Pine Timber |
| Baker City (1865) | **Placer Gold** | Copper Ingots, Pine Timber, Range Cattle |
| North Platte (1866) | **Range Cattle** | Trail Mules |
| Cheyenne (1867) | **Range Cattle** | Breeding Horses, Wire Spools, Cartridge Crates, Lever Rifles |
| Laramie (1868) | **Pine Timber** | Hickory Spokes, Smelter Charcoal, Range Cattle |
| Evanston (1868) | **Bituminous Coal** | Smelter Charcoal, Iron Ore |
| Wichita (1868) | **Cornmeal** | Range Cattle, Draft Oxen, Dried Beans |
| Elko (1868) | **Breeding Horses** | Silver Bullion, Lead Galena, Range Cattle |
| Silver City, NM (1870) | **Silver Bullion** | Copper Ingots |
| Fargo (1871) | **Cornmeal** | Hard Tack, Draft Oxen |
| Bismarck (1872) | **Bituminous Coal** | Cartridge Crates, Wire Spools |
| Dodge City (1872) | **Range Cattle** | Salt Pork, Trail Mules |
| Redding (1872) | **Copper Ingots** | Iron Ore, Pine Timber, Cedar Shingles |
| Deadwood (1876) | **Placer Gold** | Silver Bullion, Pine Timber |

## Where each good comes from in 1860, rarest first
| Good | Made in |
|---|---|
| Copper Ingots | Tucson |
| Redwood Planks | Eureka |
| Iron Ore | Denver, Salt Lake City |
| Indigo Denim | Galveston, San Francisco |
| Silk Dry Goods | Galveston, San Francisco |
| Picks & Shovels | Denver, Sacramento |
| Wire Spools | Omaha, Sacramento |
| Imported Cigars | Galveston, San Francisco |
| Parlor Melodeons | Galveston, San Francisco |
| Laudanum Vials | Galveston, San Francisco |
| Field Surgeon Kits | Galveston, San Francisco |
| Salt Pork | Fort Worth, Omaha, Pueblo |
| Roasted Coffee | Galveston, Portland, San Francisco |
| Canned Peaches | Los Angeles, Sacramento, Salt Lake City |
| Lead Galena | Carson City, Tucson, Yuma |
| Placer Gold | Carson City, Denver, Sacramento |
| Cedar Shingles | Eureka, Olympia, Seattle |
| Smith Anvils | Denver, Omaha, Salt Lake City |
| Assay Balances | Carson City, Denver, San Francisco |
| Service Revolvers | Omaha, San Antonio, San Francisco |
| Lever Rifles | Denver, Portland, San Antonio |
| Cartridge Crates | Fort Kearny, Omaha, Tucson |
| Railroad Watches | Omaha, Portland, San Francisco |
| Bituminous Coal | Omaha, Pueblo, Seattle |
| Smelter Charcoal | Carson City, Olympia, Seattle |
| Quinine Tincture | Galveston, San Francisco, Yuma |
| Hard Tack | Portland, Sacramento, Salt Lake City, Walla Walla |
| Draft Oxen | Carson City, Fort Kearny, Fort Laramie, Salt Lake City, Walla Walla |
| Silver Bullion | Carson City, Denver, El Paso, Tucson |
| Hickory Spokes | Olympia, Omaha, Portland, Sacramento |
| Heavy Canvas | Galveston, Portland, Yankton, Yuma |
| Frontier Whiskey | Denver, El Paso, Fort Benton, Los Angeles |
| Lamp Kerosene | Galveston, Omaha, Sacramento, Yankton |
| Dried Salmon | Eureka, Kettle Falls, Portland, Seattle, The Dalles |
| Trail Mules | Fort Kearny, Fort Laramie, San Antonio, Santa Fe, The Dalles |
| Range Cattle | Albuquerque, Fort Worth, Los Angeles, Pueblo, San Antonio |
| Pine Timber | Carson City, Eureka, Olympia, Portland, Seattle |
| Wool Blankets | Albuquerque, Salt Lake City, San Antonio, Santa Fe, The Dalles |
| Beaver Pelts | Fort Benton, Fort Laramie, Kettle Falls, Santa Fe, Yankton |
| Dried Beans | Albuquerque, El Paso, Los Angeles, Salt Lake City, Santa Fe, Walla Walla, Yuma |
| Breeding Horses | Fort Benton, Fort Worth, Kettle Falls, Los Angeles, Pueblo, The Dalles |
| Cornmeal | Albuquerque, Fort Worth, Omaha, Sacramento, Salt Lake City, Tucson, Walla Walla, Yankton |
