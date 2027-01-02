// sw.js: precache the app shell and game data, then serve cache-first.
// Bump VERSION on every release so players pick up new files.
const VERSION = "dtd-v96";
// The map's files (map/, tiles/) live in their own cache, which a game update keeps: they are frozen, so a tile
// downloaded once never needs downloading again. Bump MAP_CACHE only when a new map freeze replaces map/ or
// tiles/streams/ or tiles/routes/ is rebuilt (docs/MAP.md); every other release bumps VERSION alone.
const MAP_CACHE = "dtd-map-m41r1-s2";
const MAP_FILE = /^(map|tiles)\//; // path inside the app's scope
// Overview terrain (zooms 4-7 of the four relief layers, about 850 files, 1.7 MB) is fetched at install, so anything
// still loading always has a blurred square under it, never bare parchment. Same bounds as the map style's sources.
const OVERVIEW = { layers: ["summer", "winter", "ocean-depth", "lake-depth"], zooms: [4, 5, 6, 7], bounds: [-125, 25, -93.5, 49] };

// The fonts may not exist yet; a missing file is skipped, not fatal.
// The map (map/, docs/MAP.md) is 23,000 files: only its core and the overview are precached. Closer terrain tiles,
// glyphs and the larger layers are cached the first time they are shown, so a region seen once works offline.
const PRECACHE = [
  "./",
  "index.html",
  "style.css",
  "look.css",
  "manifest.json",
  "src/awards.js",
  "src/clock.js",
  "src/scheduler.js",
  "src/sim.js",
  "src/world.js",
  "src/jobs.js",
  "src/loading.js",
  "src/upkeep.js",
  "src/news.js",
  "src/press.js",
  "src/rumors.js",
  "src/happenings.js",
  "src/encounters.js",
  "src/combat.js",
  "src/cover.js",
  "src/config.js",
  "src/contracts.js",
  "src/economy.js",
  "src/events.js",
  "src/main.js",
  "src/mishaps.js",
  "src/purse.js",
  "src/soap.js",
  "src/fleet.js",
  "src/status.js",
  "src/transfer.js",
  "src/guards.js",
  "src/haul.js",
  "src/herd.js",
  "src/progression.js",
  "src/repair.js",
  "src/seen.js",
  "src/ledger.js",
  "src/ui/ledger_ui.js",
  "src/state.js",
  "src/travel.js",
  "src/road_settings.js",
  "src/routes.js",
  "src/ui/audio.js",
  "src/ui/combat_ui.js",
  "src/ui/contracts_ui.js",
  "src/ui/borders.js",
  "src/ui/tint_layer.js",
  "src/ui/fmt.js",
  "src/ui/hud.js",
  "src/ui/install.js",
  "src/ui/inventory_ui.js",
  "src/ui/map_view.js",
  "src/ui/map_frame.js",
  "src/ui/map_panel.js",
  "src/ui/market_ui.js",
  "src/ui/town_ui.js",
  "src/ui/wagon_sprite.js",
  "src/ui/jobs_view.js",
  "src/ui/dialog.js",
  "src/ui/cargo_ui.js",
  "src/ui/book.js",
  "src/ui/news_ui.js",
  "src/ui/fleet_ui.js",
  "src/ui/saloon_ui.js",
  "src/ui/overview_ui.js",
  "src/ui/settings_ui.js",
  "src/ui/splash_ui.js",
  "src/ui/skills_ui.js",
  "data/towns.json",
  "data/goods.json",
  "data/economy.json",
  "data/happenings.json",
  "data/history.json",
  "data/rumors.json",
  "data/journal.json",
  "data/encounters.json",
  "data/wagons.json",
  "data/events.json",
  "data/contracts.json",
  "data/skills.json",
  "data/crafts.json",
  "data/flavor.json",
  "data/mishaps.json",
  "data/roads.json",
  "data/road_attrs.json",
  "data/road_rules.json",
  "data/road_dangers.json",
  "data/road_passes.json",
  "data/specialties.json",
  "data/locales.json",
  "src/locales.js",
  "art/gangs/badlands_desperadoes.webp",
  "art/gangs/border_renegades.webp",
  "art/gangs/canyon_toll_gang.webp",
  "art/gangs/canyon_toll_gang_mountain.webp",
  "art/gangs/lone_highwayman.webp",
  "art/gangs/notorious_syndicate.webp",
  "art/gangs/prairie_rustlers.webp",
  "art/gangs/timber_bushwhackers.webp",
  "data/hats.json",
  "src/hats.js",
  "data/clothes.json",
  "src/clothes.js",
  "art/clothes/male_bib_overalls.webp",
  "art/clothes/female_bib_overalls.webp",
  "art/player/male_bib_overalls.webp",
  "art/player/female_bib_overalls.webp",
  "art/clothes/male_leather_duster.webp",
  "art/clothes/female_leather_duster.webp",
  "art/player/male_leather_duster.webp",
  "art/player/female_leather_duster.webp",
  "art/clothes/male_threadbare_coat.webp",
  "art/clothes/female_threadbare_coat.webp",
  "art/player/male_threadbare_coat.webp",
  "art/player/female_threadbare_coat.webp",
  "art/clothes/male_drovers_outfit.webp",
  "art/clothes/female_drovers_outfit.webp",
  "art/player/male_drovers_outfit.webp",
  "art/player/female_drovers_outfit.webp",
  "art/clothes/male_furs.webp",
  "art/clothes/female_furs.webp",
  "art/player/male_furs.webp",
  "art/player/female_furs.webp",
  "art/clothes/male_gaucho.webp",
  "art/clothes/female_gaucho.webp",
  "art/player/male_gaucho.webp",
  "art/player/female_gaucho.webp",
  "art/clothes/male_buckskins.webp",
  "art/clothes/female_buckskins.webp",
  "art/player/male_buckskins.webp",
  "art/player/female_buckskins.webp",
  "art/clothes/male_gentlemans_coat.webp",
  "art/clothes/female_gentlemans_coat.webp",
  "art/player/male_gentlemans_coat.webp",
  "art/player/female_gentlemans_coat.webp",
  "data/home.json",
  "src/home.js",
  "src/crafts.js",
  "src/ui/home_ui.js",
  "tiles/streams/meta.json",
  "tiles/routes/meta.json",
  "vendor/maplibre-gl.js",
  "vendor/maplibre-gl.css",
  "map/styles/west-1860.json",
  "map/data/political-boundaries.geojson",
  "map/data/political-labels.geojson",
  "map/sprites/parchment-icons.json",
  "map/sprites/parchment-icons.png",
  "map/sprites/parchment-icons@2x.json",
  "map/sprites/parchment-icons@2x.png",
  "map/texture/parchment.webp",
  "audio/ambient.ogg",
  "audio/cash.ogg",
  "audio/gunshot.ogg",
  "audio/travel.ogg",
  // Approved engraving batches; legacy SVGs are kept for rollback.
  "art/goods_assay_scales.webp",
  "art/goods_barbed_wire.webp",
  "art/goods_beaver_pelts.webp",
  "art/goods_bituminous_coal.webp",
  "art/goods_blacksmith_anvils.webp",
  "art/goods_brass_ammunition.webp",
  "art/goods_breeding_horses.webp",
  "art/goods_canned_peaches.webp",
  "art/goods_canvas_bolt.webp",
  "art/goods_cap_ball_revolvers.webp",
  "art/goods_cedar_shingles.webp",
  "art/goods_charcoal_sacks.webp",
  "art/goods_coffee_beans.webp",
  "art/goods_copper_ingots.webp",
  "art/goods_cornmeal.webp",
  "art/goods_denim_bolts.webp",
  "art/goods_draft_oxen.webp",
  "art/goods_dried_beans.webp",
  "art/goods_dried_salmon.webp",
  "art/goods_gateway_whiskey.webp",
  "art/goods_gold_dust.webp",
  "art/goods_hard_tack.webp",
  "art/goods_havana_cigars.webp",
  "art/goods_iron_ore.webp",
  "art/goods_kerosene_drums.webp",
  "art/goods_laudanum_vials.webp",
  "art/goods_lead_galena.webp",
  "art/goods_lever_rifles.webp",
  "art/goods_parlor_organs.webp",
  "art/goods_picks_shovels.webp",
  "art/goods_pine_timber.webp",
  "art/goods_pocket_watches.webp",
  "art/goods_quinine_tincture.webp",
  "art/goods_range_cattle.webp",
  "art/goods_redwood_planks.webp",
  "art/goods_salt_pork.webp",
  "art/goods_silk_ribbons.webp",
  "art/goods_silver_bullion.webp",
  "art/goods_surgeon_kits.webp",
  "art/goods_trail_mules.webp",
  "art/goods_wagon_spokes.webp",
  "art/goods_wool_blankets.webp",
  "art/icon_192.png",
  "art/icon_512.png",
  "art/nav_map.webp",
  "art/nav_town.webp",
  "art/nav_inventory.webp",
  "art/nav_news.webp",
  "art/nav_fleet.webp",
  "art/nav_home.webp",
  "art/nav_holdings.webp",
  "art/purse_hand.webp",
  "art/purse_total.webp",
  "art/fight_pistols.webp",
  "art/fight_boulders.webp",
  "art/fight_moneybag.webp",
  "art/fight_outlaw_1.webp",
  "art/fight_outlaw_2.webp",
  "art/fight_outlaw_3.webp",
  "art/fight_outlaw_4.webp",
  "art/fight_outlaw_fur_1.webp",
  "art/fight_outlaw_fur_2.webp",
  "art/fight_outlaw_fur_3.webp",
  "art/fight_outlaw_fur_4.webp",
  "art/fight_vest.webp",
  "art/paper_grain.webp",
  "art/paper_mottle.webp",
  "art/leather.webp",
  "art/heads/male.webp",
  "art/heads/female.webp",
  "art/heads/male_10_gallon_hat.webp",
  "art/heads/male_felt_hat.webp",
  "art/heads/male_knit_hat.webp",
  "art/heads/male_racoon_hat.webp",
  "art/heads/male_railroad_hat.webp",
  "art/heads/male_straw_hat.webp",
  "art/heads/male_top_hat.webp",
  "art/heads/female_10_gallon_hat.webp",
  "art/heads/female_felt_hat.webp",
  "art/heads/female_knit_hat.webp",
  "art/heads/female_racoon_hat.webp",
  "art/heads/female_railroad_hat.webp",
  "art/heads/female_straw_hat.webp",
  "art/heads/female_top_hat.webp",
  "art/help_wanted.webp",
  "art/current_freight.webp",
  "art/hats/10_gallon_hat.png",
  "art/hats/felt_hat.png",
  "art/hats/knit_hat.png",
  "art/hats/racoon_hat.png",
  "art/hats/railroad_hat.png",
  "art/hats/straw_hat.png",
  "art/hats/top_hat.png",
  "art/nav_saloon.webp",
  "art/nav_settings.webp",
  "art/map_frame_corner.webp",
  "art/map_frame_edge.webp",
  "art/map_paper.webp",
  "art/town_camp.webp",
  "art/town_bust.webp",
  "art/town_normal.webp",
  "art/town_boom.webp",
  "art/town_city.webp",
  "art/town_hub.webp",
  "art/folk/bust.webp",
  "art/folk/normal.webp",
  "art/folk/boom.webp",
  "art/folk/miner.webp",
  "art/player/male.webp",
  "art/player/male_10_gallon_hat.webp",
  "art/player/male_felt_hat.webp",
  "art/player/male_knit_hat.webp",
  "art/player/male_racoon_hat.webp",
  "art/player/male_railroad_hat.webp",
  "art/player/male_straw_hat.webp",
  "art/player/male_top_hat.webp",
  "art/player/female.webp",
  "art/player/female_10_gallon_hat.webp",
  "art/player/female_felt_hat.webp",
  "art/player/female_knit_hat.webp",
  "art/player/female_racoon_hat.webp",
  "art/player/female_railroad_hat.webp",
  "art/player/female_straw_hat.webp",
  "art/player/female_top_hat.webp",
  "art/title.webp",
  "art/ledger.webp",
  "art/wagon.webp",
  "art/ui_panel.png",
  "fonts/EBGaramond-Regular.woff2",
  "fonts/EBGaramond-Italic.woff2",
  "fonts/EBGaramond-Bold.woff2",
  "fonts/AlegreyaSans-Regular.woff2",
  "fonts/AlegreyaSans-Bold.woff2",
  "fonts/Caveat-Regular.woff2",
  "fonts/Caveat-Bold.woff2",
  "fonts/CopperplateCC-Heavy.otf",
  // minigames (minigames/README.md)
  "minigames/checkers/index.html", // its pictures are inside the page
  "minigames/packing/index.html",
  ...["wagon.jpg", "bundle.png", "floursack.png", "revolver.png", "pickaxe.png", "ladle.png", "watchchain.png",
    "washboard.png", "pan.png", "longrevolver.png", "ribbon.png", "scissors.png", "rope.png", "wagonwheel.png", "rifle.png", "shovel.png", "silk.png", "denim.png",
    "watch.png", "medicine.png", "peaches.png", "whiskey.png", "coffee.png"].map((f) => "minigames/packing/art/" + f),
  "minigames/poker/index.html",
  ...["tom", "ezra", "mateo", "hollis", "emmett", "silas", "kate", "sam", "jane", "jack"].map((f) => `minigames/poker/art/${f}.webp`),
  "minigames/cover/index.html",
  ...["canyon", "wagon", "barrels", "crates", "guard", "sharpshooter", "fire", "outlaw", "gang", "mountain", "plains", "forest", "snow_wagon", "snow_barrels", "snow_crates", "snow_guard", "snow_sharpshooter"].map((f) => `minigames/cover/art/${f}.webp`),
  "minigames/shootout/index.html",
  "minigames/shootout/art/canyon.webp",
  "minigames/shootout/art/forest.webp",
  "minigames/shootout/art/plains.webp",
  "minigames/shootout/art/mountain.webp",
  ...["outlaw", "outlaw_woman", "outlaw_fur", "outlaw_fur_woman"].flatMap((w) => ["front", "side", "raised", "hurt", "slumped"].map((p) => `minigames/shootout/art/${w}_${p}.webp`)),
  "minigames/soap/index.html",
  "minigames/soap/lines.txt",
  "minigames/soap/art/soapy.jpg",
  "minigames/soap/art/real_soapy.webp",
  ...["ivory", "pink", "cornflower", "brown"].flatMap((c) => ["plain", "paper", "ribbon"].flatMap((w) => [`minigames/soap/art/bar_${c}_${w}.webp`, `minigames/soap/art/round_${c}_${w}.webp`])),
  "minigames/weaving/index.html",
  ...["grandmother.webp", "loom.webp", "frame.webp", "button1.webp", "button2.webp", "yarn_ball.webp", "yarn_hank.webp", "yarn_skein.webp", "yarn_spool.webp"].map((f) => "minigames/weaving/art/" + f),
  "minigames/weevil/index.html",
  ...["storeroom_sepia.jpg", "rat_sit.png", "rat_run.png", "rat_run2.png", "rat_dizzy.png", "rat_out.png",
    "weevil_sit.png", "weevil_run.png", "weevil_dizzy.png", "weevil_out.png",
    "scorpion_sit.png", "scorpion_run.png", "scorpion_angry.png", "scorpion_lash.png"].map((f) => "minigames/weevil/art/" + f)
];

function overviewUrls() {
  const [w, s, e, n] = OVERVIEW.bounds, urls = [];
  const tx = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
  const ty = (lat, z) => { const r = Math.sin((lat * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + r) / (1 - r)) / (4 * Math.PI)) * 2 ** z); };
  for (const layer of OVERVIEW.layers) for (const z of OVERVIEW.zooms)
    for (let x = tx(w, z); x <= tx(e, z); x++) for (let y = ty(n, z); y <= ty(s, z); y++) urls.push(`map/tiles/${layer}/${z}/${x}/${y}.webp`);
  return urls;
}

// Fetch the overview tiles not already kept, a few at a time; a missing tile is skipped.
async function cacheOverview() {
  const cache = await caches.open(MAP_CACHE), queue = [];
  for (const url of overviewUrls()) if (!(await cache.match(url))) queue.push(url);
  const worker = async () => {
    while (queue.length) {
      const url = queue.pop();
      try { const res = await fetch(url); if (res.ok) await cache.put(url, res); } catch (e) { /* offline: try next install */ }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(VERSION).then((cache) =>
        Promise.allSettled(
          PRECACHE.map((url) =>
            fetch(url, { cache: "reload" }).then((res) => {
              if (!res.ok) throw new Error(url + " " + res.status);
              return cache.put(url, res);
            })
          )
        )
      ),
      cacheOverview(),
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== MAP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Code (html, js, css, json, and txt, for a game's spoken lines) is network-first so editing one file never leaves old and new files mixed;
// the cache is only the offline fallback. Art, fonts and audio are cache-first.
const CODE = /\.(html|js|css|json|txt|webmanifest)$/;

function fallback(req) {
  return caches.match(req, { ignoreSearch: true }).then(
    (hit) => hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error())
  );
}

function networkFirst(req) {
  const net = fetch(req, { cache: "no-cache" }).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copy));
    }
    return res;
  });
  const slow = new Promise((_, reject) => setTimeout(() => reject(new Error("slow network")), 4000));
  return Promise.race([net, slow]).catch(() => fallback(req));
}

function cacheFirst(req, cacheName = VERSION) {
  return caches.match(req, { ignoreSearch: true }).then((hit) => {
    if (hit) return hit;
    return fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(cacheName).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => fallback(req));
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const code = req.mode === "navigate" || url.pathname.endsWith("/") || CODE.test(url.pathname);
  const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  event.respondWith(code ? networkFirst(req) : cacheFirst(req, MAP_FILE.test(rel) ? MAP_CACHE : VERSION));
});
