# Changelog

## Next version (Milestone 8, Hang Your Hat)
- **Skills are bought with points.** Each level brings 2 skill points, spent under Freight on four skills of ten levels. They no longer grow by themselves: traveling, trading, contracts and fights only raise your level. Levels 2 to 10 take 40% less experience than before, so the first points come soon. At skill level 10:
  - **Pioneer** (was Trailcraft): 40% faster, half the trouble on the road, half the repair costs and road wear.
  - **Vaquero** (was Animal Handling): 40% faster, half the risk of losing animals alongside, livestock prices 30% better and General Store prices 15% better, buying and selling.
  - **Shrewd Operator** (was Bargaining): towns pay 65% of their price (it was 75%) and charge 20% less, and outlaws take half as much to let you pass. Cheaper rail and ferry freight comes with the railroads.
  - **Sharpshooter** (was Marksmanship): sights half as slow again in a shootout, 60 more crew health, guns and cartridges 30% cheaper, and in **Take Cover** a 30% chance each turn of an extra shot before they answer.
  - A town never pays more than 95% of what it charges you. A good hat helps up to that line.
  - Older saves get their points: two for each level, or one for each skill level they had if that is more. The Journal says how many.
- **Crafts.** From level 5 you can learn crafts with skill points, and make things while you travel: Needlework, Carving, Tinkering, Photography, Sketching, Trail Writing and Songs.
  - Three branches, 3 levels each: **Quick Hands** (each piece 10% faster), **Artistry** (each worth 40% more) and **Rare Finds** (5% more chance of a rare piece).
  - The craft is a setting of each wagon, under Freight. It is changed in town and stays until then. A piece takes two weeks on the road and is unpacked on arrival.
  - With a warehouse, a wagon can use goods from it, three kinds for each craft (cedar for Carving, kerosene for Photography, whiskey for Songs): one for each piece, with a better chance of a rare one.
  - Pieces take no room. Inventory sells them, each of a kind for less than the last in that town, or keeps them in the **Collection**, which Home lists. There are 63 kinds.
- **Saves:** `state.skills` is gone; `state.ranks`, `state.extraPoints`, `state.crafts`, `state.trunk`, `state.collection`, `state.craftSold` and `craft`, `craftMat`, `craftWork` on a wagon are new.
- **The Journal reads like your own notes.** Over each entry is only the day and the town, written once for all that belongs there, and a rumor says who told it: "Barkeep says they're paying extra for Picks & Shovels in Pueblo." The words are in `data/rumors.json` and `data/journal.json`.
- **Rumors say what proved them.** Only your own visit or a printed headline proves a rumor of an event: "Saw it myself." or "The paper confirmed it." It could be marked true although the paper had left the event out. If you visit and find nothing yet, the day is noted.
- **Rumors worth riding after.** What a rumor tells of begins within 5 days (it was up to 15) and lasts about 16, so it is usually on when you get there. Talk can also be of something that has begun and that you have not read about. A true tip that a town pays extra is for a price that will last another week at least.
- **The screen stays put.** A finger can no longer slide the whole page about, on the map, on the bars or in the games; only lists and pages that scroll still do.
- **Take Cover:** pieces can be dragged out of the tray at once, and nobody is placed on the face or edge of a cliff any more.
- **Town wealth:** the figures are solid, so the glow no longer shows through them, and the glow is a little wider.
- **Endless Load** in Idle Pursuits: Packing the Wagon without an end. Each bundle brings the goods in faster and is worth more than the last, and a full front box is sent off to make room. It lasts until the wagon jams, and your best score is kept.
- **Buying a round in the Journal** shows the new rumor at once. On a phone the money was taken, but the page stayed as it was until it was opened again.
- **Ribbons in the Journal.** The ribbon you are in stops at the edge of the top page instead of covering it. The one that leads back is longer, with BACK written down it.
- **Parchment and leather, the first part.** The bars at the top and bottom are leather, with each tab's icon on a parchment medallion. On the Town page the town's name is on its picture, faint creases part the sections and the places are lines on the page. The town's card, popup and roads on the map, all popups, short messages and most buttons match, and all of them are in a serif letter. Under Freight, Fleet, Inventory and Home are paper index tabs on the same bound page, with each wagon and each building on a slip of cleaner paper; on the road from a shop to an opera house, what you have built is brass and the next step is leather. Every page inside the bars, the Player page, Transfer $ and Idle Pursuits too, is a page of one large logbook: browned paper with the ragged edges of the pages under it, and leather only as a rim. The book lies still while its page scrolls. A fight is a page of the logbook too. Its choices have colors and icons: russet with crossed pistols to fight, brown with boulders for cover and a wagon to flee, and a money bag, with no color, to pay them off. Each says what it means, with the chance to get away and the price. The gang's photo and story come first. In place of the two bars there is a face for each outlaw, and your own head in the hat you wear with a vest for each hit you can still take; after Take Cover, what you hid behind. It also says how often they hit and what losing costs. The photo is beside the words on a phone held sideways, and the shootout and Take Cover have the same buttons and paper. The Mercantile Ledger is a ruled page of the logbook, still handwritten with red rules. The title screen stays as it was. The other minigames follow.
- **Smoother on phones.** The edges of the logbook lie still under the page instead of being drawn again as it scrolls, and the paper and leather are pictures (`art/paper_grain.webp`, `art/paper_mottle.webp`, `art/leather.webp`) instead of noise worked out on the phone. Two fingers zoom the map only, never the whole screen.
- **Move money** no longer loses a click now and then: the page is drawn again only when something on it has changed.
- **The Journal is an open book.** It opens on its ribbon bookmarks, drawn as engravings, at the edge of the book. Pick one and the view moves in to a full page. A tap on the right or left side, a swipe or an arrow key turns the page, through the whole book. The ribbon sewn into the binding, or the Journal tab, leads back. Wide screens show both pages, as wide as the screen allows, with short ribbons at the edge and the tabs in one row above. Contracts you have taken have a ribbon of their own. (`look.css`, laid over `style.css`; the sheet it was chosen on is `tools/look_sheet/`)
- **Inventory finds your goods.** One line for each good you own, with how many you have in all and a button for each place they are in. A wagon's button opens that wagon in Fleet with the good picked out; the warehouse and the barn open Home.
- **A shorter Fleet.** Each wagon's cargo is folded away until you tap it. The buttons are now Sell Wagon, Transfer $ and Repair, in that order, and Switch (it was Use) picks the wagon to look after and stays in Fleet.
- **Idle Pursuits in two parts.** Poker, Atłʼóóh and Checkers come first. Whack-a-Weevil, Soap with a Prize Inside!, Rumors and "Just while away some hours..." are under "Only available in town". The button that leaves a game says just "Back".
- **You at the poker table.** Your portrait is your own figure, in the clothes and hat you have on.
- **Packing the Wagon** has a box to tick to stop showing the instructions. Untick it to have them back.
- **Soap with a Prize Inside!** With ten bars left, a gold "Walk away..." button goes straight to the last page. On The odds, "Let it go by" starts its paragraph like the others.
- **Shootouts.** Choose Fight in an ambush and you face the gang yourself, in a slot canyon engraved by the owner, with the phone turned sideways. On forest roads the fight is in a forest, on the plains around a wrecked wagon and in the mountains on a snowy pass, where the outlaws wear furs, all by the owner. Outlaws, men and women, rise from behind whatever hides them. One tap stops the slider along the bottom, the next the one up the side, and you shoot where they cross. Six rounds to a cylinder; every hit drops one. Take too long and they fire first. **Duck!** calls off a hopeless shot and saves the round, for about a third of the damage. **Flee** still works, at half the chance, because they chase you. (`minigames/shootout/`)
- **Take Cover** is a game of its own, on canyon, forest, prairie and mountain maps and with pieces drawn by the owner. You have 60 seconds to hide your wagon, barrels, crates and guards on the ground: drag to move, tap to turn. Then you and the outlaws shoot by turns, each looking for the other: you name a square with a letter and a number, and a gold square means one is close by. They hide in pairs behind crates; a full pair fires twice, half a pair or one alone once, never more than four shots a turn. Each hired guard is one more piece they must find. Hit all of theirs to win; lose all of yours and they take what they would after a lost fight. **Flee** works at half the chance, and asks first. Once you are in cover there is no going back to fighting or paying. Closing the game keeps your place. The mountain map is a snowy pass with a frozen river: the ice holds everything but the wagon. The prairie has a river bend that nothing can cross. In the forest, the big trees, logs and stumps block everything but guards. (`minigames/cover/`, `src/cover.js`)
- **Know who is robbing you.** An ambush now names the gang and tells how they came at you, with a photograph of them (`art/gangs/`).
- **Big gangs want big wagons.** A Buckboard never meets more than four outlaws. Gangs of five and six come only for larger wagons, whatever your level, so moving up too soon makes the road harder.
- **What helps in a shootout:** Buckskins move the sights a third slower (they used to make 75% of shots hit), and each level of Marksmanship 3% slower. Each guard adds health as before and may drop an outlaw every round, half as well while you duck.
- **Closing the game no longer ends an ambush.** The fight is saved after every shot and waits for you.
- **Journeys go on while you are away.** Switch tabs, lock the phone or close the game with a wagon on the road, and its time keeps running. Come back early and the wagon is where it should be by then; come back late and it has arrived. If outlaws struck meanwhile, the fight waits for you.
- **Give up a contract** you cannot fill, with a small button beside it in Contracts and in the Journal. It costs nothing for now. It asks first, and the notice does not go back on the board.
- **Loading takes five times as long** when your crew does it: about 45 hours, or 40 seconds, for a full Buckboard.
- **Half as many headlines,** and you read the paper only when a wagon pulls into a town, never on the trail.
- **Town icons grow** as you zoom in, up to half as large again, where the pictures are at their full size.
- **Resume Trail** is only as wide as its words, which are a little larger.
- **Quicker ways around.** The button back to Main Street or the Thoroughfare is gold, with an arrow. Each wagon under Freight has a **Sell Goods** button, which opens Current Freight for that wagon (greyed out on the road). At Idle Pursuits the games come first, then Rumors, and "Just while away some hours..." is last. When a wagon cannot leave and you are sent there to wait, the page opens at that button.
- **More map on phones.** The status bar is one line: the date, where the wagon is, and money. With a town picked, about 520 of the screen's 815 points are map (was 240); with none, about 720 (was 660).
- **A town's card.** On a phone held upright, a town picked on the map shows along the bottom: a strip of its picture, its name, people, founding and a line about it. The two routes to choose from take its place while you choose. A tap on open map puts it away (the first tap closes the popup, if it is open).
- **The Town tab is a whole page** on a phone held upright, with everything the panel had.
- **The Town page, laid out again.** Under the picture, all of it centred: a box for the town's wealth, the town's name and a line about it, then founding and population. The box has an engraving by the owner of the people you meet there (`art/folk/*.webp`): a barefoot couple in hard times, a working couple in ordinary times and a couple in fine clothes in a boom. A mining town with fewer than 2,000 people shows a miner instead, except in hard times. Under the box it says "Hard times", "Prospering" or "Gilded Age" ("Boomtown" for the miner), and the box is cream, grey-green or green to match. The line from "Destitute Sharecroppers" to "Gilded Gentry" is now only on the Home page. The line with the size of the town, its region and terrain is gone.
- **One line for each place in town,** with a larger picture and what you carry for it at the right. The place the town is known for is still first. Contracts, Current Freight and the Mercantile Ledger are lines too, and the ledger's button by the town's name is gone. Everything on the page scrolls.
- **Tailor's Togs** sells hats, all of them in every town. The other places no longer do. Beside it is the hat you have on (tap it to change), the clothes you have on (tap them to change), and your Character Profile: the owner's engraving of a young man or a young woman, who wears the hat you have on, whichever of the seven it is. Choose Male or Female on the Player page.
- **Clothes for the road.** Tailor's Togs has seven outfits. Buckskins: three shots in four hit. Gentleman's Coat: nine rumors in ten are true, but 50% more outlaws. Furs: a quarter less trouble from winter weather. Drover's Outfit: 15% faster on cattle trails, and half the risk of losing animals alongside. Bib Overalls: your crew loads at once, but only a third of rumors are true. Threadbare Coat: half the outlaws. Leather Duster: for looks. You leave town in what you have on, and the next town has seen you arrive in it. Every outfit shows on your Character Profile. They cost from $300 to $1,500. There is an eighth outfit that no shop sells.
- **Hats cost three times as much,** from $60 for the Knit Hat to $1,200 for the Top Hat, so that dressing up, a better wagon and a home are a real choice.
- **Sharper pictures** of the goods, Contracts and Current Freight, by the owner (200 x 200, `art/*.webp`). The old SVG drawings of the goods and the wagons are gone, and so is every mention of them in the code.
- **New town icons on the map,** engraved by the owner (`art/town_*.webp`): a tent for hard times, clapboard fronts for an ordinary town, a stone front and a carriage for a boom, and a flag for a town that booms for good (San Francisco, Salt Lake City, Denver, and your home town once you have given it everything). A bigger town has a bigger icon, and all of them shrink as you zoom out. A sixth, for a city of the Gilded Age, waits for Milestone 9.
- **Camps.** A place that is not a town yet shows as a campfire, with its name in lighter letters. No trail made for the game leads there until it is founded; the old overland roads still pass by. A tap says that it is not a town yet.
- **Kettle Falls** has the campfire too, because it is not built up. It trades as before.
- **A frame around the map,** engraved by the owner, tight against its edge. It gets three times as wide from the farthest zoom to the closest, far less than the map does. The map no longer slides far past it when you are zoomed in. Around it lies the worn, folded edge of an old sheet of paper.
- **Cleaner territory borders.** The colored bands meet in clean corners. They used to overlap and spill into the neighbors where borders met or a river bent.
- **The map comes back by itself.** If the phone took back its graphics memory while the game was in the background, the map could stay blank until you reloaded. It now redraws where you left it.
- **Your wagons walk.** The wagon on the map is now an engraving by the owner (`art/wagon.webp`): an ox and covered wagon, seen from the side going east or west, from the front going south and from behind going north. The ox walks while the wagon moves and stands while it waits at a pass or a ford, or while time stands still. Wagons glide along the trail; they used to hop twice a second.
- The wagon you are looking after has its gold ring on the ground around it, and the number for wagons being loaded floats above them.
- **New pictures on the six tabs,** engraved by the owner (`art/nav_*.webp`): a map, two shop fronts, a covered wagon, a bound book, a checkerboard and a wagon wheel. They are larger than the old drawings: 36 x 30 on a phone, 43 x 36 on a wide screen. Inside Freight, Fleet has the owner's stagecoach, Inventory their luggage and Home their log cabin.
- **The Mercantile Ledger** has an engraving by the owner too (`art/ledger.webp`).
- **A new app icon** for the phone's home screen: the owner's covered wagon in front of a gold sun. The old 80 x 80 pictures of the goods, Contracts and Current Freight are gone from `art/`.
- **A new title picture:** an old photograph of a trader with a wagon and two mules in a mission plaza, by the owner (`art/title.webp`, 1080 x 1108), in place of the drawn wagon. It is nearly square, and as large as the screen has room for. With a phone on its side the title screen now scrolls from its top.
- **Money button.** A bundle of notes shows the cash on this wagon, a pile of bundles all you have (every wagon and the safe at home). One button switches between them, and the choice is remembered. The bundle is an engraving by the owner, and the pile is made from it (`art/purse_hand.webp`, `art/purse_total.webp`).
- **No more clock buttons.** "Wagons ho!" and "Wait a day" are gone, and so is the space bar. Sending a wagon starts the journey at once, and time runs until a wagon arrives. If the wagon cannot leave, Route Here says what it is waiting for (snow in a pass, damage, a load going elsewhere) and leads to Idle Pursuits.
- **Waiting is at Idle Pursuits:** "Just while away some hours..." passes a day, or the time until a wagon arrives if one is on the road. Playing a game passes time too, about a day every two minutes in town. When the trip you were waiting for can start, the clock stops and the game says so.
- An ambush while you play one of the games is announced in the bar above it. The fight used to wait unseen behind the game, with time stopped.
- A wagon that was loaded but could not leave, because a pass closed meanwhile, now says so on screen as well as in the Daybook.
- **Snowed-in passes** have a red bar at each way in and small red x's along the trail between them.
- **Choosing a road, as in a map app.** Route Here sends the wagon at once if there is only one road. If there is a choice, the top two stand side by side in the bottom third of the screen, with Send above them: the fastest and the safest or, if those are one road, the fastest and the next best. The map zooms until both are whole in view, with the picked one in bold red. A trail right beside a road counts as the same road, and the safer of the two is taken. The Town page still lists every route.
- **A warning before you get snowed in.** If snow will leave a wagon no way out of the town you are sending it to, within two weeks of arriving, the routes say so before you press Send: the last day to leave, and the day the road opens again.
- **The popup on a town** opens below the town, is 65% of its old size and has two buttons, Route Here and Prices. Prices opens the Town page at the prices last seen there or, if there are none yet, at everything the papers and rumors have said about the town, with dates. Due Diligence is no longer in the popup, and the Journal no longer narrows to one town.
- **New names for tabs:** Holdings is now **Freight**, the Notebook is the **Journal**, and Settings is **Player**.
- Long town names are set in smaller type to stay on one line.
- The button that brings back the wagon is now a crosshair.
- Tapping the place in the status bar switches wagons and says which one it is. On the trail it shows where the wagon is going and about how long is left. The level and the number of wagons are off the bar (Freight has both).
- Short messages all show for 1.5 seconds. On a phone they sit low on the map, above the town's card.
- Town names in the Town panel and on the card are in Copperplate CC (`fonts/`, open licence), as a trial, in the lighter of its two weights: the bold was too thick. The map and the status bar keep EB Garamond.
- **A picture for every town:** all forty-five towns have an aged sepia photograph at the top of the Town panel, shown whole on every screen. It loads when the town is opened, and stays available offline after that.
- **One big place in each town.** San Francisco, Galveston and Omaha are known for goods in two places and showed two big buttons. On a tie the big one is now the first of General Store, Mine Camp, Livestock Lot, Pawnbroker, Stockpiles.
- The Bulletin Board is now **Contracts**, with a Help Wanted sign by the owner, and the paper says to "see Contracts in" a town. Current Freight has a loaded wagon, also by the owner.
- The Saloon tab is now **Idle Pursuits**, so it is not mistaken for the saloon you can buy.
- **Soap with a Prize Inside!** (rough version), a new game in Idle Pursuits: Soapy Smith sells soap off a bench, and some bars have money in them. Work out which, and mind the man in the crowd who works for him. Easy is $10 to step up and 25¢ a bar, with two colors of soap; Hard is $50 and $1 a bar, with four colors, square and round soap, and two of Soapy's men in the crowd. He sells in towns only, not on the trail, and a button tells the story of the real Soapy Smith. "The odds" shows how many bars hold money and why one that looks like the last winner can be empty. It is played with your wagon's own money: whole dollars come back when you walk away, and the change stays in your purse for next time. The photograph and the soap are by the owner.
- **Current Freight,** a new place beside Contracts in every town, takes the wagon's details off the Town panel: load and space, the docks and the town warehouse, sundries to sell, and what is aboard. It also has the wagon's condition and a **Repair wagon** button, the same as in Fleet. Notices about loading and handling still show in every place while they last.
- "On my wagon" and "Made here" are in Current Freight, and show one list or the other, never both at once. It opens on what is aboard.
- The empty bands above the status bar and below the tabs in the installed app are gone, on every screen. The game was leaving room for the phone's own bars, which the phone already does.
- **A letter from your sister** comes on 1 July 1860, six months in, or in the first town you stop in after that. The Journal has a Letters section for it.
- **A home.** The letter opens a Home panel in Freight. Settle in any town by opening a shop there ($3,500). It is for good. "Build a home here", the last line of every town's page, leads to it, and in your home town the line says "Your home".
- **A safe.** The apartment over the shop ($5,000) has one, and it works as a bank: any wagon parked at home can leave money or take it out. The total at the top of the screen counts it.
- **A homestead** ($7,500) grows canned peaches, dried beans and cornmeal: a Farm Wagon load on the first of each month, free to collect. The barn keeps three months of it.
- **A small saloon** ($15,000) takes the place of your shop. Poker and whiskey pay about $600 into the safe on the first of each month.
- **A warehouse** ($35,000) stores any goods for as long as you like. Nothing spoils in it, and any wagon at home can use it.
- **A mansion** ($60,000) goes up over three months. It is for show.
- **Give back to your town:** a school ($60,000), a bank ($75,000), a theatre ($110,000) and an opera house ($190,000). The school keeps the town from ever going bust, each step raises its prices and fills its shelves a little more, and with the opera house it booms for good.
- **Local agents are gone,** and so is the Warehouses panel. A sale that cannot reach its price waits, and the goods stay on the wagon.
- Old saves: whatever an agent still held is paid to your first wagon when the save is loaded (the money, plus what the goods cost you), with a line in the Daybook.
- **Whack-a-Weevil** is played in town only, like Soap with a Prize Inside! Its bounty also buys a box of Hard Tack, for 300 points, and what you buy stays in the game until you load it on your wagon.
- Packing the Wagon: two quick presses of the down arrow drop an item in place, as a double tap does on a phone.
- Poker lists its three games one under the other, each with its description, and what you trade chips for stays in the game until you load it on your wagon.
- On your turn, Poker shows the last thing another player did, such as "Ezra raised to 6.", at the left across from your hand.
- New opening words in Whack-a-Weevil, Atłʼóóh and Packing the Wagon.
- **Atłʼóóh has a teacher.** A first visit opens with a grandmother's story, and she then shows you how to weave on the first rug. "How to weave" on the Orders screen brings her back.
- **Every rug earns a Wool Blanket,** the first time you weave it for three stars, and the last rug, her favorite, makes three. They stay in the game until you load them on your wagon, one at a time or all together. This takes the place of one blanket for each set of five.
- The weaving game has a woodcut loom, frames and four yarn pictures by the owner. Each color always uses the same picture. The Mirror button is gone: every row is woven by hand and counts toward the stars.
- **The poker table** is drawn in perspective, with a wood-grain rim in town and a worn, striped wool blanket with frayed edges on the trail. The other players sit around it with engraved portraits by the owner above their cards, always looking toward the table, and the card backs are an ornate red and white. Your own seat is at the near rim, with a bigger hand and bigger buttons.
- Poker shows your chance of winning, such as "About 63% to win", worked out only from the cards you can see. It is under the name of your hand, just above your cards.
- Poker has no Leave the Table button: Back to Idle Pursuits does the same. Hand Rankings is in its place at the top.
- New faces at the poker table: Kate Warne, Sam Brannan, Jane Cannary and Jack McCall in town, Emmett Boone on the trail. Silas Crane now plays in town and "Big Tom" Haverly on the trail. Jane calls too much and bluffs often.
- **Tinted borders.** Territories and states are edged in color on the inside of their borders, the way old maps were tinted by hand, and the brown dashes that looked like cattle trails are gone. Neighbors never share a color.
- **The Journal is a book:** a leather cover with a gilt title, cloth ribbons to turn to a page, news as pasted clippings, the Daybook and Notebook in handwriting on ruled lines, letters as folded sheets.
- **"Return to Town Center" is now a street:** Main Street in a town that is booming or big (the icons for a boom, a city and a hub), Thoroughfare in any other.
- **The Mercantile Ledger** lists only what one of the two towns had for sale when you last saw it, and what you carry. A town that has none shows a dash for the price, and goods none of your wagons may buy are left out. Its three dropdowns open as small lists on the ledger's own paper, with only the names, in place of the phone's big dark sheet with a round button on every line.
- **The road takes longer.** With a wagon on the road or being loaded, a game day is 20 real seconds (it was 5). Days, prices and deadlines are the same. A day whiled away in town is still 5 seconds.
- **Loading takes half as long again** in game hours: 9 for a full Buckboard (it was 6), 17 for the mule team (it was 11).
- **Livestock can run alongside.** With an animal aboard and no room for the next, the game offers to run it alongside. Up to four can, all kinds together. Each trip there is a 20% chance of losing one of them, and you hear how when you arrive.
- **A wagon bar on the Town page,** above the places: how full the wagon is, by weight and by space.
- **Your contracts in every town.** Contracts now starts with the ones you have taken: what they pay, the time left, and how much of the goods you have aboard ("9 of 24 aboard, 15 short"). The place can be entered with nothing posted, as long as you have taken a contract.
- **Deliver from the Town page.** In a town where a contract of yours is due, a Deliver button stands above the places. It turns gold once a wagon there has all the goods, and until then it says how much is aboard. The Journal still delivers too.
- **Whoever ordered the goods says thank you** in a short message: the government for relief, soldiers for guns and cartridges, miners, storekeepers, the opera house. Each kind of contract has its own line (`thanks` in `data/contracts.json` and `data/happenings.json`).
- **The Player page fits a phone without scrolling.** Main menu and Close are at the top; the map credits have a page of their own behind Credits. The Save Game button is gone, because the game saves itself every few seconds. The save code shows only if the browser would not copy it.
- **The title screen, tidied.** New words under the title, rounded buttons with a shadow, a gold Resume Trail (once Continue), New Game and Load Game small and side by side near the bottom, level, money and wagons on one line and the date of the save under it (12/27/26 5:59 PM). The name, the picture, the words and Resume Trail stand together, and the version is at the very bottom. With no saved game, New Game is the big gold button in Resume Trail's place.
- **The road ahead, on the Home page.** All ten steps from a shop to an opera house: the ones you have built are ticked, the next has its price and what it brings, and the later ones only hint at what they are good for. Before you settle, the page says that it usually happens only once in a game and ties you to the town. On an upright phone, Home is now a whole page, like the Town page.
- **Idle Pursuits is shorter:** the menu has only the names of the games. What each is about is told inside it.
- **New in Idle Pursuits: Checkers,** on a barrel head, from engravings by the owner. Three opponents (Greenhorn, Wood-pusher, Coyote), red or white pieces, and four house rules to tick: Backwards Captures, Mid-Jump Coronation, Sliding Kings and Corner Checkers, which turns the board to a diamond. A woman or a man stands across from you, and an unfinished game is kept. There is nothing to win but the game. (`minigames/checkers/`)
- **Checkers fills an upright phone.** The whole barrel, from a second drawing by the owner, stands under the board and sinks into shadow at the bottom of the screen, where there was empty paper before.
- **New roads.** The owner drew the wagon roads and cattle trails afresh: 224 roads in place of the atlas's tangle of parallel lines, on the map and for travel. Many long ways round are gone, above all in the Southwest and Montana, and every town has a road from the first day. A wagon already on the road finishes its trip on the old one. A snowed-in pass now shuts only the road over the summit. (`tools/roads_drawn.geojson`, `docs/MAP.md`)
- **Every road has its own danger and weather,** set by the owner. Some roads are patrolled, others are shorter but risky or notorious. Hot roads are worst in summer, cold and wet ones in winter, and hard weather slows and wears the wagon. The route list shows danger and weather separately, and the Safest route now really looks for a safer road. (`src/road_settings.js`, `docs/ROADS.md`)
- **Cattle trails are good for livestock.** An animal running alongside is less likely to be lost the more of the trip follows cattle trails, and never on a trip that keeps to them the whole way.

## 2.0-alpha.20 (24 Dec 2026: Town Locales and specialties, the Notebook, bulletin boards, Moving Up, hats, loading, Dev Tools, map fixes)
- 20 goods have new engraved pictures by the owner (`docs/COMMODITY_ART.md`).
- **Goods open with the wagon.** A Buckboard buys 21 small everyday goods and livestock. The Farm Wagon adds costly goods, timber and coal; the Freight Wagon adds ore and heavy pieces. Goods a wagon may not buy are not listed, and a place with nothing for it is hidden. Any wagon can still sell whatever is aboard. `src/haul.js`, `docs/MOVING_UP.md`.
- **Wagons need money, not levels,** and cost more: Farm $2,200 (was $900), Freight $4,000 ($2,300), Conestoga $7,500 ($4,800), Mule Team $12,000 ($8,400), Stagecoach $15,000 ($11,000). The wagon shop says what each one trades. Selling still pays a third of the price, so wagons already owned are worth more too.
- **19 new kinds of contract** for beginners, posted only in towns that make the goods, and an empty board looks for beginner work first. Work too big for your wagon stays up and says "Needs a Farm Wagon".
- **Hats.** Seven, sold in the places of the market and worn by any wagon. The Straw Hat (General Store) and Felt Hat (Mine Camp) make prices 5% better there and 5% worse in one other place, the Top Hat (Pawnbroker) 3%, and the 10 Galón Hat makes livestock prices 10% better with no bad side. The Knit, Raccoon and Railroad Hats are for looks. A hat can be changed until your first trade in a town. `data/hats.json`, `src/hats.js`, `docs/MOVING_UP.md`.
- **The news makes work.** When a town runs short, up to three of the nearest towns that make the goods post a well-paid, urgent contract: a government agent paying for aid (food, medicine, army supply, winter relief) or local merchants who need a restock at once (a strike, a fire, emigrant trains). The headline names the boards. `docs/NEWS.md`.
- Rumors about goods none of your wagons can buy come up a quarter as often.
- Tucson also makes cornmeal, Yuma dried beans and Carson City draft oxen, so that every town of 1860 makes at least two goods a Buckboard can carry.
- Old saves: a contract already taken for goods your wagon may no longer buy can only be filled with a bigger wagon. It lapses without a penalty.
- Bulletin boards: contracts are posted on a board in each town's center, only for work that starts there, up to three at a time and for one to three weeks each. A wagon has to be parked in the town to take one. Contracts you have taken are at the top of the Notebook, and the Schedule tab is gone.
- Contracts can now always be done: the deadline fits a loaded freight wagon, and none goes over a pass that will be shut. Before, a buckboard was too slow for 46% of the possible ones.
- Prices: everyday goods such as cornmeal, timber and coal cost less where they are made, and usually sell at a profit in any town that buys them in. Twelve costly, light goods such as silk and watches still need a long haul. Towns pay 45% of their own price, was 50%, so yearly income is about what it was before the bulletin boards.
- Barbed Wire Spools are now **Wire Spools**: plain annealed wire was in use in 1860, barbed wire was not. Old saves keep theirs.
- Routes: roads that run side by side are one choice in the list, not two or three. **Another way** is offered when a road over different ground is at most 40% longer, such as round the south of Mount Hood from Portland to The Dalles.
- Map: about 350 loose scraps of territory border along the coast, which looked like stray paths, are no longer drawn. The real borders are unchanged. `src/ui/borders.js`.
- A tab is drawn as soon as it is opened. The Notebook could stay blank for half a second.
- From the owner's Dev Tools notes: "All places" in a town is now "Return to Town Center"; Packing the Wagon is off the Saloon's list (it still comes up when a wagon leaves town); the weaving game is listed as "Atłʼóóh: the Weaver".
- The News tab is now the **Notebook**, titled "Due Diligence": Headlines, Rumors, Almanac, Fame and Daybook. `docs/NEWS.md`.
- **Headlines** are always true, but you read the paper only in a town. The map and the Town panel show the fortunes you last read about, not the live ones.
- **Rumors:** one free on every arrival; a round of drinks buys more ($10, $15, $20, three per town per week). About 65% are true, and the Notebook marks which once you can know.
- A short message when a wagon arrives and the town is not in the state the map showed: "Something's different, but it looks like you're the last to know."
- **Economic events:** 12 kinds, such as an ore strike, a fever or a bumper harvest, move the prices of a few goods in one town for 15 to 30 days.
- **Meetings on the road:** wagon trains, camps of the nation living there at the time, and landmarks. Never a fight.
- Map: tapping a town opens a small popup (Route Here, Last Market, Due Diligence) instead of its market. Routes are a slim strip along the bottom, so the map stays in view. The wagon's own town offers Open Market.
- Ledger: opens on the selected wagon's town, then the town picked on the map, its destination, or the town seen last. Plain dropdowns and a smaller key leave more room for prices.
- Town panel: a prosperity line from "Destitute Sharecroppers" to "Gilded Gentry" replaces the boom and bust text, and there is a place for a picture of each town.
- A message says when a wagon arrives; during a Saloon game it shows in the bar above the game and never covers it.
- The shortest road between two towns is remembered for the year, which keeps rumors and the balance bot quick. The roads chosen are the same (1,466 town pairs checked).
- The market is five places to visit: **Livestock Lot, General Store, Mine Camp, Stockpiles** and **Pawnbroker**. A place is big in a town known for one of its goods. "On my wagon" and "Made here" still list goods from every place at once. Prices, stock and what a town buys are unchanged. `data/locales.json`, `src/locales.js`.
- Map: closed roads are marked with bold red bars along their whole closed length, not one small bar at the summit. Every road a pass closes is marked (some were missed), and so is a pass that will be shut by the time the wagon gets there.
- Map: the road drawn for a parked wagon follows the season. It used to stay on the old road when a pass opened or closed.
- Towns specialize. Each makes a short list of goods and is known for one or two: Pueblo for cattle, Santa Fe for wool blankets, San Francisco for silk and melodeons. In 1860 two towns share about 7% of what they make, down from 41%. The list is `docs/TOWNS.md`.
- Prices rise with distance. A good is cheap near where it is made and dearest 600 miles away, so short shuttles pay less and long hauls pay more.
- Old saves keep working. Prices settle into the new pattern in about five game days; goods already on a shelf stay there until bought.
- Loading: buying is instant, and the goods are loaded when the wagon leaves. Let the crew do it (6 to 11 hours for a full wagon), hire hands for 3% of the goods' cost, or pack the wagon yourself for free Sundries to sell in another town. Whichever you choose, time starts by itself, with no "Wagons ho!" to press. The hired-hands offer when buying is gone; it stays for big sales.
- Packing the Wagon: ladle, watch and chain, washboard, frying pan, long revolver, ribbon and scissors take the place of gold, silver, copper and iron ore. A U-shaped coil of rope makes it a little harder.
- Balance bot: `--load wait|hands|pack`. Its count of money spent no longer counts part of a big order twice.
- Ford hours and the ferry fee are no longer placeholders: approved by the owner, 22 Dec 2026, unchanged.
- Map: no more bare squares with hard edges in January. Summer terrain was switched off under full snow, but the map relies on it wherever no snow falls (most of Texas and the plains).
- Map: a terrain square that fails to download is asked for again until it arrives, instead of staying blurred.
- Map: roads, trails, rail and river lines load as small tiles, about 100 KB at the opening view instead of 6.6 MB.
- Holdings opens on **Fleet**, then Inventory, then Warehouses.
- Fleet: Repair wagon, Move money and Sell wagon are always three buttons on one line above the cargo, greyed out when they cannot be used. Their explanations are gone; tapping a greyed-out Sell wagon says why in a short message.
- Short messages that show for a second and fade: "Repair wagon for $N" when a wagon is too damaged to leave, "Wagon overloaded" when nothing more fits (buying, or taking goods back from an agent), and "Town warehouse is full" when a sale does not all fit in town.
- The "leave the goods with a local agent" checkbox moved from the market to Warehouses. It is now remembered on the device.
- The map's (i) button is gone. The map credits are on the Settings screen.
- Dev Tools, for development only: open the game with `?dev` to pause it, pick anything on screen, try sizes, fonts and colors, and collect notes into a report (`tools/devtools.js`, `docs/DEVTOOLS.md`). Players never load it.
- Route options show the ferry fee. Alpha.19 said they did, but the fee was only worked out, not shown.

## 2.0-alpha.19 (fords and ferries; detours wear less)
- Fords: 184 places where a wagon road crosses a mapped river (98 roads). A ford holds a wagon by the river's size: small 2 h, medium 6 h, large 12 h, doubled in May and June. Placeholder numbers in `data/road_rules.json` until the owner has played through.
- Ferries: the Galveston Bay and Columbia crossings charge $0.20 per hundredweight of cargo, per crossing, paid from the wagon's cash when the leg starts. A wagon that cannot pay is refused: "The ferry costs $N. This wagon cannot pay it." An empty wagon pays nothing; the Buckboard crosses free.
- Route options show the ferry fee. Waits at fords and shut passes now count in the quoted arrival time and in the bot's planned times.
- A detour forced by a shut pass wears half as much (`wear.detour` in `data/road_rules.json`), since the wagon had no better road.
- Known limit: river events are still paused, as in alpha.17 and alpha.18. Fords are timed but not drawn on the map.

## 2.0-alpha.18 (seasons: mountain passes close)
- Eight mountain passes close for the season (data/road_passes.json): Raton, Lookout, Mullan, Blue Mountains, Monida, Bear River Divide, Trinity Summit and Siskiyou in January and February, because each one cuts a region off; the Carson route over the Sierra from November to April, because it has a detour. South Pass never closes.
- A route over a shut pass is not offered: the route list and the trip say "Raton Pass is snowed in. No road until March." A wagon that still reaches a shut pass waits there until it reopens.
- The map draws a short dark-red bar across the road at each closed summit.
- Known limit: a closure shuts the whole road segment the map gives (e.g. Pueblo to Las Vegas, 443 km), not only the summit.

## Unreleased
- New Saloon minigame, **Whack-a-Weevil**: rats raid the storeroom flour; tap them as they peek from behind the sacks or scurry across the floor. Endless and speeding up; ten escapes end the round. Best score is kept. (`minigames/weevil/`)
- Weevils (six in ten pests, 5 points, half a rat's size) and scorpions (three in ten). Don't whack a scorpion: it lashes back and takes 25 points off the score and the bounty. One left alone costs nothing.
- Whack-a-Weevil uses the sepia storeroom engraving, with nine peek spots, four scurry paths, sprites a quarter larger, and a top-shelf pest that stays up until hit (rats and weevils) or leaves after three seconds (scorpions), without holding up the sacks below.
- Every pest whacked adds to a bounty, kept between rounds. Cash it out with the storekeeper: 400 points for a case of Canned Peaches or 500 for a sack of Roasted Coffee, loaded on the active wagon like Poker's prizes.
- New Saloon minigame, **Atłʼóóh**: twenty weaving puzzles on an upright Navajo loom, in four sets (Bands, Blankets, Diamonds, Eyedazzlers). Lift thread groups, choose a yarn and weave row by row in as few moves as possible, for up to three stars. Rugs open in order; half-woven rugs are kept. (`minigames/weaving/`)
- Weaving all five rugs of a set earns a bale of Wool Blankets, once per set, loaded on the active wagon.

## 2.0-alpha.17 (dangers along the road; the Safest route)
- Trouble follows the road: every mile carries some danger from weather (more in the mountains), outlaws (more in outlaw country in its years: the Missouri–Kansas border, Indian Territory, the Nueces Strip, Kansas cattle towns, the Cheyenne–Deadwood road, Cochise County and others) and unrest in documented war years. A trip's chance of trouble grows with its danger; the typical trip keeps 40%, short safe hops less, long hauls through rough country more. Trailcraft still lowers it.
- Unrest brings delays, never fights: the Army closes the road, a post holds freighters for an escort, or outfits wait to go on together. The wagon waits where it is and arrives later; the news says how long.
- Main roads are safer: outlaw and unrest danger is lower on the National Historic Trails.
- The route list adds **Safest**, and every route shows its danger: low, fair, high or very high.
- River events (freshets, ford ambushes, river miasma) are paused until fords come in alpha.19.
- New: `data/road_dangers.json` (25 areas, reviewed in `tools/regions_preview.html`), `tests/road_dangers.test.js`; `data/road_attrs.json` now holds each road's km in each danger area.

## 2.0-alpha.16 (terrain along the road; route choice; wear)
- Trips are timed along the road: each stretch at the wagon's speed for its terrain (mountain, desert, forest or plains, from hand-drawn areas in `data/road_regions.json`), instead of the destination's terrain for the whole trip. Most trips are a little quicker, trips to river towns much quicker (until fords arrive in alpha.19). See `docs/MAP.md` and `docs/BALANCE.md`.
- Road classes: main roads (the five National Historic Trails), wagon roads and cattle trails. Heavier wagons are slowed on lesser roads (trail 30%, wagon road 10%, × the wagon's new `road_cost_scale`: Buckboard 0, farm wagon and stagecoach 0.25, freight wagon 0.5, Conestoga 0.75, mule team 1). The Buckboard is never slowed.
- Wear: every road wears the wagon a little (2% of durability per 100 miles on a main road over plains; more on trails and in the mountains), charged on arrival, or for the stretch travelled when rerouted. Never below 1 HP. The arrival news says how much it wore if 1% or more. Trips saved before this version do not wear.
- Route choice: the Town panel lists routes for the active wagon, **Shortest** (the default, which hired hands and autoroute take), **Fastest** and **Easiest on the wagon**, each with miles, time, wear, road classes and terrain. Identical routes are listed once. The same list shows when rerouting. The map draws the picked route and the others faintly.
- New: `data/road_regions.json`, `data/road_rules.json`, `data/road_attrs.json` (built by `tools/build_road_attrs.js`, checked by `validate.js`), `tools/regions_preview.html` (developer map of the areas), `tests/road_attrs.test.js`.

## 2.0-alpha.15 (crossroads; Texas joins in 1860)
- Crossroads: where two trails cross on the map, wagons can now turn from one onto the other (333 junctions, `docs/MAP.md`). No route got longer and most got a little shorter. Some got much shorter: Denver to Fort Laramie is 328 miles (was 678, by way of Fort Kearny), Denver to Salt Lake City 1,112 (was 1,463). Saved games and trips under way load unchanged.
- The City of Kansas–Dallas trail opens in 1860 instead of 1861 (`data/road_overrides.json`), so Fort Worth, San Antonio and Galveston can be reached from the rest of the 1860 map: Omaha to Fort Worth 970 mi, to Galveston 1,220 mi. The map draws the trail from 1860 too. Yankton is still the only 1860 town with no road.
- The Buckboard costs nothing to run: no wages or feed (were $0.80 and $0.60 a day). Guards still draw wages. A broke player with a Buckboard no longer runs into debt while it sits. Bot numbers in `docs/BALANCE.md`.

## 2.0-alpha.14 (map tiles that stay)
- Map files are kept in their own offline cache (`MAP_CACHE` in `sw.js`), which game updates no longer clear: a region seen once loads instantly from then on. Until now every update threw the map away, so the terrain filled in square by square again.
- The overview terrain (zooms 4–7, about 850 files, 1.7 MB) is downloaded at install, so a square still loading always has a blurred one under it instead of bare parchment.
- The map keeps more squares in memory (7 zoom levels' worth, was 5), so zooming out and back in reuses them.
- Terrain squares fade in over 0.15 s instead of popping in.

## 2.0-alpha.13
- The map no longer moves by itself: it used to slide back to the wagon's town or destination when a wagon set off or a pick was cleared, or when the map changed size. It still opens on the wagon, and a town you tap stays in view when the phone's panel slides up over the map.
- New wagon button at the bottom left of the map: brings the map back to the current wagon, on the road or in town. On a phone it shows while the map fills the screen and hides while the panel is up (town, trading and the other tabs).

## 2.0-alpha.12 (faster map on phones)
- The map opens in about a fifth of the time and no longer freezes while loading: streams come from the game's own vector tiles (`tiles/streams/`, built by `tools/build_stream_tiles.js`) instead of a 29 MB file, and creek names load only when the map zooms in to them. The streams look the same.
- The map and its marks draw at most at 2× resolution; on sharper phones lines are a little softer.
- Hidden terrain layers (summer under full snow, snow in high summer) are no longer loaded or drawn.
- Towns, wagons and badges redraw only when something on them changes (2 a second while wagons travel, was 60). Work and agent marks now also refresh while no wagon is on the road.
- New: `tools/build_stream_tiles.js`, `tiles/streams/`, `tests/stream_tiles.test.js`; `.gitattributes` keeps `*.pbf` binary. See `docs/MAP.md`, "Performance".

## 2.0-alpha.11 (the Western Atlas)
- New map: the frozen Western Atlas (Milestone 4.1 Revision 1) replaces the 1849 scan. Terrain to zoom 10, rivers and streams, dated borders, snow by month and the period's roads, all following the game date. See `docs/MAP.md`.
- Wagons follow roads: wagon roads, the new freight trails and cattle trails, along the shortest road open that year. The Town panel shows road miles and the dashed preview follows the road. A town no road reaches says so.
- Rerouting leaves from where the wagon is: it carries on or turns back to a junction, then takes the shortest road.
- Balance for roads: a game starts with $2,000 (was $800), and the fictional Denver–Pueblo and Pueblo–Las Vegas trails open in 1860 (the map has 1861 and 1862), so Denver reaches Pueblo (118 mi) and Santa Fe (439 mi) from the start. The change lives in `data/road_overrides.json`; `map/` is unchanged. Yankton still has no road until 1861. See `docs/BALANCE.md`.
- Removed `art/map.jpg`, `art/MAP_CREDIT.txt` and `tools/place_towns.js`; towns no longer store map pixels.
- New: `src/routes.js`, `data/roads.json` (built by `tools/build_roads.js` from the map and `data/road_overrides.json`), `tests/routes.test.js`. `validate.js` checks the towns against the map and that the roads are up to date. `tools/verify_files.js` checks `map/tiles` as one entry.

## Unreleased
- The Saloon's first minigame, Packing the Wagon: fit falling goods into the wagon bed, pack full rows into bundles, and stow eight bundles to load the wagon. It opens full screen from the Saloon tab while the game keeps running.
- A second Saloon minigame, Poker: Five-Card Stud, Five-Card Draw or Texas Hold'em against three computer players. Where you play follows the active wagon: by the campfire with fellow travellers while it is on the trail, at a green felt saloon table with the townsfolk while it is in town. It uses its own chips, kept between visits, not the game's money.
- Poker winnings can be cashed out: 150 chips for a case of Frontier Whiskey, 250 for a Railroad Watch, loaded on the active wagon to sell like any cargo (refused, chips kept, if the wagon is full). Each trade is noted in News. New: `economy.grantUnit`, `api.grantPrize`.
- Minigames live in `minigames/<id>/` (see `minigames/README.md`) and are cached for offline play.

## 2.0-alpha.10
- Pop-up messages over the map are gone. Choices (hiring hands, fights) still appear, and the rest is in News, now including level-ups and finished loading and sales.
- In the Town panel, "Send wagon here" becomes "Wagons ho!" in the same place, so leaving is two taps.
- The Town panel goes back to the top when a wagon arrives or another town is opened.

## 2.0-alpha.9
- The original town icons (normal, boom, bust) are back on the map, replacing the marks drawn in alpha.7.
- Pause and play are replaced by one button: "Wagons ho!" sets off and time runs until a wagon arrives; with no wagon on a route it reads "Wait a day" and passes 24 hours.
- Arrivals always stop the clock; the setting for it is gone.
- The sound switch moved from the map into Settings.

## 2.0-alpha.8 (navigation)
- Settings moved from the status bar to the end of the tab bar.
- Holdings now contains Inventory (opens first), Fleet and Warehouses. Picking a wagon in Fleet shows its inventory.
- New Saloon tab, empty for now: the home for minigames to play while wagons travel.
- One running speed (the old Fast); Normal is gone. New games open paused.
- The empty band above the status bar on phones is removed.

## 2.0-alpha.7 (the 1849 map)
- New map: the 1849 Cowperthwait "New Map of Texas, Oregon and California" (`art/map.jpg`, credit in `art/MAP_CREDIT.txt`), whole sheet, deeper zoom, no paper wash.
- Towns are placed by the map's own rivers, coasts and ranges (`node tools/place_towns.js --write` sets `x` and `y` in `data/towns.json`). Distances follow the map: 1.03 miles per pixel.
- Kettle Falls replaces Ogden, Fort Kearny replaces Central City, Eureka replaces Virginia City NV. Carson City is the silver boomtown.
- Native settlements (tag `native`): own goods and demand, no whiskey or laudanum trade, same market rules. New goods: dried salmon, beaver pelts.
- Town marks and names drawn in the map's style; names move aside for each other and for town marks.
- Denver opening: $800 to start (was 500), towns pay 0.50 of their buy price (was 0.48). See `docs/BALANCE.md`.
- Save version 3: older saves are refused and a new game starts.

## 2.0-alpha.6 (docs and tidy-up)
- Bible and Style Guide v1.1; new handoff; `docs/BALANCE.md` replaces `PLAYTEST.md`.
- `validate.js` checks `art/nav_*.svg` and the EB Garamond fonts; package renamed `dust-to-dollars`.
- Sync plan keys renamed `dtd_`.

## 2.0-alpha.5
Tap the open map to put the panel away on phones; Ledger opens from a book icon by the town name; empty rows trimmed.

## 2.0-alpha.4
Queued orders and reorder, reroute in transit, slow moods, hub towns immune to bust, hired-hands popup, hub tags in `towns.json`.

## 2.0-alpha.3
Order queue, agents (2%), start in Denver.

## 2.0-alpha.2
Layout and theme: status bar, seven tabs, EB Garamond, nav icons.

## 2.0-alpha.1
Economy and freight: jobs, world founding and growth, upkeep, volume.

## 2.0-alpha.0
Clock refactor: game hours, saved event queue, deterministic advance.
