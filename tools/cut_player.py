# tools/cut_player.py: cut a drawing for the Character Profile so that it lines up with the base figure. Needs Pillow.
#   python tools/cut_player.py drawing.png male_straw_hat
# Names: male or female is a base figure; male_<id> is a piece worn over it (a hat's id is in data/hats.json).
# The drawing has the base's canvas, 1086 wide with the feet at the bottom; it may be taller than 1448, for a tall hat.
# A piece drawn on a sheet of its own, at any size, is put in place by its left edge, top edge and width on that canvas
# (0 is the top of the base drawing, so a tall hat starts above it, at a minus number):
#   python tools/cut_player.py hat.webp male_top_hat --at 376,-52,216 --tuck
# A base figure can be put in place the same way: male_... and female_... pieces are then fitted to its head.
# --tuck hides the hair that would show above the hat, over its brim, as if it were inside.
# --sides 84,108 does the same beside a cap narrower than the hair: down to those heights at its left and right edge.
# A clear background is kept. On white paper, the white around the piece is cleared and the white inside its outline stays.
# Then list the name in PLAYER_ART (src/ui/fmt.js) and the picture in sw.js.
import argparse
import os
import sys
from PIL import Image, ImageDraw

W, H, LEFT, FOOT = 800, 1600, -103, 1598  # where the 1086 x 1448 base sits on a 1:2 sheet: put at (-103, 150)


def clear_paper(grey):
    """Opaque everywhere but the white that reaches the edge of the drawing."""
    w, h = grey.size
    m = Image.new('L', (w + 2, h + 2), 255)  # a white rim, so that one fill gets all the way round
    m.paste(grey.point(lambda v: 255 if v > 235 else 0), (1, 1))
    ImageDraw.floodfill(m, (0, 0), 128)
    return m.crop((1, 1, w + 1, h + 1)).point(lambda v: 0 if v == 128 else 255)


def tuck(mask, sides=None):
    """White over whatever stands above the piece, column by column, so that no curl shows over a brim."""
    px = mask.load()
    for x in range(W):
        top = next((y for y in range(H) if px[x, y] > 250), None)
        for y in range(top or 0):
            px[x, y] = 255
    if sides:
        cols = [x for x in range(W) if any(px[x, y] > 250 for y in range(H))]
        for edge, step, low in ((cols[0], -1, sides[0]), (cols[-1], 1, sides[1])):
            for i in range(40):  # sloping away, so that the curls swell out from under the edge
                for y in range(150 + low + i):
                    px[edge + step * i, y] = 255


def cut(src, name, out_dir, at=None, tucked=False, sides=None):
    im = Image.open(src).convert('RGBA')
    if not at and im.width != 1086:
        sys.exit(f'{src} is {im.width} wide, not 1086: it would not line up with the base figure without --at')
    alpha = im.getchannel('A')
    white = Image.new('RGBA', im.size, (255, 255, 255, 255))
    grey = Image.alpha_composite(white, im).convert('L').point(lambda v: 255 if v > 246 else v)
    base = name in ('male', 'female')
    if base and not at:
        alpha = Image.new('L', im.size, 255)
    elif alpha.getextrema()[0] > 250:
        alpha = clear_paper(grey)
    x, y = LEFT, FOOT - im.height
    if at:
        box = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()  # the piece itself, not faint specks around it
        if not box:
            sys.exit(f'{src}: nothing is left after clearing the background')
        size = (at[2], round(at[2] * (box[3] - box[1]) / (box[2] - box[0])))
        grey, alpha = (p.crop(box).resize(size, Image.LANCZOS) for p in (grey, alpha))
        x, y = LEFT + at[0], 150 + at[1]
    if not base and y < 0 and alpha.crop((0, 0, alpha.width, -y)).getbbox():
        sys.exit(f'{src} reaches above the box: the piece is too tall')
    sheet, mask = Image.new('L', (W, H), 255), Image.new('L', (W, H), 255 if base else 0)
    sheet.paste(grey, (x, y))
    if not base:
        mask.paste(alpha, (x, y))
    if not mask.getbbox():
        sys.exit(f'{src}: nothing is left after clearing the background')
    if tucked or sides:
        tuck(mask, sides)
    size = (270, 540)
    sheet, mask = sheet.resize(size, Image.LANCZOS), mask.resize(size, Image.LANCZOS)
    out = Image.merge('RGB', (sheet,) * 3)
    if not base:
        out.putalpha(mask)
    path = os.path.join(out_dir, f'{name}.webp')
    out.save(path, 'WEBP', quality=88, method=6)
    print(f'{path}: {os.path.getsize(path)} bytes, the piece is at {mask.getbbox()}')


if __name__ == '__main__':
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    p = argparse.ArgumentParser(description='Cut a drawing for the Character Profile')
    p.add_argument('drawing')
    p.add_argument('name')
    p.add_argument('--at', type=lambda s: [int(v) for v in s.split(',')], help='left,top,width on the base drawing')
    p.add_argument('--tuck', action='store_true', help='hide the hair above the hat')
    p.add_argument('--sides', type=lambda s: [int(v) for v in s.split(',')], help='left,right: hide the hair beside the hat down to here')
    p.add_argument('--out', default=os.path.join(here, 'art', 'player'))
    a = p.parse_args(['--at=' + v if i and sys.argv[i] == '--at' else v for i, v in enumerate(sys.argv[1:]) if v != '--at'])
    if a.at and len(a.at) != 3:
        p.error('--at takes three numbers: left,top,width')
    cut(a.drawing, a.name, a.out, a.at, a.tuck, a.sides)
