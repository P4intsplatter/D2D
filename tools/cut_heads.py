"""Cut the player's head, bare and in each hat, out of the figures in art/player, for the page where outlaws attack.
Run it from the repository's folder when a figure or a hat is redrawn or a hat is new:  python tools/cut_heads.py   (needs Pillow)
Writes art/heads/<male or female>.webp and ..._<hat>.webp, on a clear background and in the same place on the same
270 x 540 sheet. List new ones in sw.js (PRECACHE)."""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

K = 4  # worked at four times the size, for a smooth edge
HATS = ['10_gallon_hat', 'felt_hat', 'knit_hat', 'racoon_hat', 'railroad_hat', 'straw_hat', 'top_hat']
# what to keep: everything above this line, which follows the neck just over the collar
CUT = {'male': [(40, 0), (240, 0), (240, 110), (152, 116), (149, 118.5), (141, 126), (133, 131), (124, 131), (117, 126.5), (40, 126)],
       'female': [(40, 0), (240, 0), (240, 161), (163, 161), (157, 159.5), (151, 155.5), (145, 159), (136, 163.5), (128, 163.5), (121, 156.5), (40, 156)]}

for who, line in CUT.items():
    for hat in [None, *HATS]:
        im = Image.open(f'art/player/{who}.webp').convert('RGBA')
        if hat:
            im.alpha_composite(Image.open(f'art/player/{who}_{hat}.webp').convert('RGBA'))
        im = im.convert('RGB')
        # the white outside the drawing: found from the corners, with the lines thickened so it can't leak in, then grown back
        ink = im.resize((270 * K, 540 * K), Image.LANCZOS).convert('L').filter(ImageFilter.MinFilter(9)).point(lambda v: 255 if v > 200 else 0)
        for x in (2, 270 * K - 3):
            ImageDraw.floodfill(ink, (x, 2), 128)
        mask = ImageChops.invert(ink.point(lambda v: 255 if v == 128 else 0).filter(ImageFilter.MaxFilter(9)))
        keep = Image.new('L', mask.size, 0)
        ImageDraw.Draw(keep).polygon([(x * K, y * K) for x, y in line], fill=255)
        mask = ImageChops.darker(mask, keep).resize((270, 540), Image.LANCZOS)
        out = im.convert('RGBA'); out.putalpha(mask)
        out.save(f'art/heads/{who}{"_" + hat if hat else ""}.webp', quality=90, method=6)
        print(who, hat or 'bare', mask.getbbox())
