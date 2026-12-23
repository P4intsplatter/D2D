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
