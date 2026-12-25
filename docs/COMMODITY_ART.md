# Commodity engraving assets

First owner-approved Engraving Engine batch (G1.2), exported 2026-12-23. Only 80×80 transparent PNG derivatives are included here, byte-for-byte from the approved package; keep the original batch ZIP (including masters, per-asset requests and manifests) in the private authoring archive. Artwork is resolved by the explicit list in src/ui/fmt.js; existing SVGs remain for unsupported IDs and rollback. Add future PNGs to that list, precache them in sw.js, bump its version, and run validation/tests.

## Batch checksums (SHA-256)

| Asset ID | SHA-256 |
| --- | --- |
| bituminous_coal | `3b3b4a0d4122fc2701be7c478415e3f2096241cdca24048de1bc6836fcb2a6bb` |
| canned_peaches | `c7b4a3bb33d13a45b87734f2a30e9e9330f928761b489edd89640aa26c6b4096` |
| canvas_bolt | `a42e07ae46d9d1e2e58fa462653289a7e693e20ffed1c1db30cc03697521dc15` |
| cedar_shingles | `ca2921d324a8aa3f64ad31d58429fc85ac6db61c918d951e3d079397dfd24c95` |
| coffee_beans | `8e3ec19f2566e2b7ba9e18cd872ebf2a1c463e7cebf219a8dcd803456b2b5f05` |
| copper_ingots | `f3fc2c35c0f8070c1e7bd270b2d074027834e12f90f78bb366e97664a7065cc7` |
| cornmeal | `5d78a27eb9003669b7e717114e94e7320389bc1756b5eabed83f12e7cc8cc260` |
| denim_bolts | `90b120bca23214adb12a1970fd90e15bb35708af49b08b7c2dcda08d71215d3f` |
| dried_beans | `8df135a342516d83d70c03d12a9bda98a1266dec6700094ec78a4ecc75b8417f` |
| gateway_whiskey | `338f480b6ea03a22d1c23e0d8645336dab1d3e7e38a49ff051a8854bbcf252b5` |
| gold_dust | `3b5d0078a8f19e5a164ccd922dcfc06d4b71a59dc617471bedeadadfe8b77dad` |
| hard_tack | `eadd0e1df42dfe0d9ea282564777ab64135f6a5813f18858f04945d6dc38c17e` |
| iron_ore | `7df1e477c0cf5cf52ccd67ccfabde0a129126ec1dfb8b4bdc5a38f5718ed3e5c` |
| picks_shovels | `c779c2238be8fcb647188c2da390fec2de3e99b1b0a8a887db3be62b71d25a6c` |
| pine_timber | `e58557d96e4d83853cda5266ff8be689ba6da66b9ede3eb125941e2914d240ea` |
| redwood_planks | `960a41592b924a690a75d2a022cb3a25ca7ac1495d129a5bcd026555a98c2c25` |
| salt_pork | `2a211f2ee4c1b150f999b63313f9bd0d87d730d6f66ea75666e27c9b27743bfd` |
| silver_bullion | `2814a4705c3db9a933272a30c4c08439b75558d8e7a8c9dec27307042e3e3de5` |
| wagon_spokes | `a56495d3d0babdcbcaddfda3e7a3dc2b2bd04cdf059d3c0591e36dcf538e2ac5` |
| wool_blankets | `10814279f4b07447d68d95cbf49ea2102821f69e17a47f83eb34901e7ae3fb27` |

## Owner-approved images with processing warnings

- **cornmeal**: Visible pixels touch the source edge. Review possible clipping or leftover backdrop.
- **denim_bolts**: Visible pixels touch the source edge. Review possible clipping or leftover backdrop.
- **salt_pork**: 4 distant larger fragment(s) retained for review.
- **silver_bullion**: Visible pixels touch the source edge. Review possible clipping or leftover backdrop.
- **wagon_spokes**: Visible pixels touch the source edge. Review possible clipping or leftover backdrop.
- **wool_blankets**: Visible pixels touch the source edge. Review possible clipping or leftover backdrop.

Inspect these at actual market/inventory display size during visual review; the exported artwork was not modified.

## Post-integration fix — pine timber

The original source had an opaque white exterior and touched the frame on multiple sides, so the conservative border check retained its background. Reprocessed from the archived master with a one-pixel white border to allow the existing connected-exterior cleanup, retained enclosed whites, and refit to the same 80×80 padded RGBA format. Original batch digest above is retained for provenance; deployed replacement SHA-256: `7964459d1045252fafc9027c77fed907e0af686a22365b1b63e08dc456e8f54a`. No other artwork changed.


## Second owner-approved batch — 2026-12-25

The second Engraving Studio package (`engraving-batch-2026-12-25.zip`) contains 21 newly approved commodities, including all four livestock entries. The 42 master and derivative SHA-256 hashes, identity, review approval, and manifest/request consistency were verified. All exported derivatives decode as 80×80 grayscale RGBA PNGs with actual transparent exterior and opaque ink/light tones. Eleven use the G1.3 selective wand. Only the 21 byte-for-byte PNG derivatives (132,053 bytes total) are published; preserve the original ZIP privately. No earlier approved PNG or SVG fallback was changed.

The production artwork allowlist now includes 41 of 42 current goods. **Lead Galena (`lead_galena`) was not present in this batch**; it retains the existing SVG resolver and offline precache entry until an approved engraving arrives. The app-shell cache is bumped to dtd-v29; the separate map cache remains unchanged.

| Asset ID | SHA-256 |
| --- | --- |
| assay_scales | `4fe1a87d2e8c63473f967708161a98c245a56a4b56e470bebcf88332dee59330` |
| barbed_wire | `72c765354efa5116eba9e1c5e507563aa2ade27ed51b67f8bdab18cc154a7447` |
| beaver_pelts | `fa709e84a18dd70ef4909b8d3bec057c33b646f8598aca4eabb0c95d7f0c6bfc` |
| blacksmith_anvils | `7e4f3836d952e53306d675b471f0c3c479d31ae8ced3079056cea17ba1a96fcd` |
| brass_ammunition | `974d5158bef152c740f14561e3d0e8e33050233829c6b50d351b54177bbfac6d` |
| breeding_horses | `4e783cc876aeea99cd0b2ea7f39d9673fb64fb3721957b18f529a690257481cc` |
| cap_ball_revolvers | `6c0ae83101fc281a68c54f1fe341fed60ad3d539a30a2b045004eb7075b4ed58` |
| charcoal_sacks | `66ac43916f97d7a1d7032945164ef87250f4286511d366f47168d98991db702d` |
| draft_oxen | `1bbdeb35d5d557cde43f2d9b6ae55191dcf2030a3cab02b18f729223e80b39fc` |
| dried_salmon | `f2910292dd4174a620eb600e4432bfef057a8f2370e931904f7e780a296653ad` |
| havana_cigars | `a49485aa982d31c509db6034b37e1d510ea86f6da1a53f317e7bc2e48ba473eb` |
| kerosene_drums | `4f373a29b7db4217318c3b0a9406b0ee51d753d9e57f1b1a2c0a8fa804f0c02c` |
| laudanum_vials | `3764216b29828fe06abb3ec722083b4a83738f8d6db7349edce0c5a5aefb121e` |
| lever_rifles | `0bff30e7aa8fd35dac1076600cd9373e58bf344572af7428a6a33fa0f2532a48` |
| parlor_organs | `7d89becbae5cec55269a7ada8175ad4de619834e1b9273aa7d11dc6e54c90ced` |
| pocket_watches | `bcb909558143f7a4e6ff267afe592442f192c6426d4319ec7c2d30143c1c68d1` |
| quinine_tincture | `69d48dd4df75066eb7de1b36162f789bae7180a80dab7d638b6098e3b251fb26` |
| range_cattle | `dfba5a4fb61796f4478632475dbe3a7dc0ecd4fe7aee5a0f368482a7dfc7c0a5` |
| silk_ribbons | `d9acb5510e309fe8ff794acac7ce6b4ef3ab738706a9b2e7d822d5c2cb22e504` |
| surgeon_kits | `adcd6765a8df07f7b6044ca6f989047bb95699d84699b77b970a7e858d36707b` |
| trail_mules | `3c47bec0dff09b1a4fde06e87da2ef1a7dbd730e1df0a9a5feaeca64c5a4c50b` |


### Processing warnings

- **dried_salmon**: Visible pixels touch the source edge. Review possible clipping or leftover backdrop. The derivative has transparent exterior, and its appearance was inspected on light and dark backgrounds; retain the approved bytes and verify at actual market size.

The remaining 20 entries report no processing warnings.

## Final commodity: Lead Galena

The supplemental owner-approved package (`engraving-batch-2026-12-25 (1).zip`) completes the current 42-commodity catalog. The source and derivative hashes, request identity, approval, and 80×80 grayscale RGBA export were verified. The exact 8,351-byte PNG is published with SHA-256 `eb4800befe93222802d62d79c3e8a4deed16f265bc266b15d414165ecd717eb3`; no processing warning was reported. The original master and archive remain private. All 42 current commodities now resolve to approved PNGs, with all SVG fallbacks retained. The app cache advances to dtd-v30; the map cache is unchanged.
