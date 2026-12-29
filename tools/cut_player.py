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
# --hide 564,222,800,612 is for clothes: between those points (left,top,right,bottom) nothing of the base shows beside the
# piece, such as the edge of the plain shirt behind a sleeve. It can be given more than once. Keep it off neck, hands and legs.
# --under trousers.webp --under-at 337,427,357 lays a second drawing under the first, as one piece: trousers under a shirt.
# --under-clear takes corners like --clear, for the second drawing: what is inside them is left out, such as a waistband.
# --clear 440,190,470,260,520,200 opens the first drawing inside those corners (x,y,x,y,...), so that the neck shows in a collar.
# --hem 700,1300,35 is for legs drawn too long, with --at: below the first height the drawing is drawn in so that it ends at the
# second, slanting sideways by the third (to the right) on the way, to meet the boots. What is above stays as it was drawn.
# A clear background is kept. On white paper, the white around the piece is cleared and the white inside its outline stays.
# Then list the name in PLAYER_ART (src/ui/fmt.js) and the picture in sw.js.
import argparse
import os
import sys
from PIL import Image, ImageChops, ImageDraw

W, H, LEFT, FOOT = 800, 1600, -103, 1598  # where the 1086 x 1448 base sits on a 1:2 sheet: put at (-103, 150)


def clear_paper(grey):
    """Opaque everywhere but the white that reaches the edge of the drawing."""
    w, h = grey.size
    m = Image.new('L', (w + 2, h + 2), 255)  # a white rim, so that one fill gets all the way round
    m.paste(grey.point(lambda v: 255 if v > 235 else 0), (1, 1))
    ImageDraw.floodfill(m, (0, 0), 128)
    return m.crop((1, 1, w + 1, h + 1)).point(lambda v: 0 if v == 128 else 255)


def draw_in(im, start, end, shift, empty):
    """The drawing with everything below start squeezed to end at `end`, slanting sideways by `shift` on the way."""
    w, h = im.size
    wide = Image.new('L', (w + 2 * abs(shift), h), empty)  # room for the slant on both sides
    wide.paste(im, (abs(shift), 0))
    legs = wide.crop((0, start, wide.width, h)).transform((wide.width, end - start), Image.AFFINE, (1, -shift / (end - start), 0, 0, (h - start) / (end - start), 0), Image.BICUBIC, fillcolor=empty)
    out = Image.new('L', (wide.width, end), empty)
    out.paste(wide.crop((0, 0, wide.width, start)), (0, 0))
    out.paste(legs, (0, start))
    return out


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


def cut(src, name, out_dir, at=None, tucked=False, sides=None, hide=(), under=None, under_at=None, clear=None, under_clear=None, hem=None):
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
        if hem:
            start, end, shift = hem[0] - at[1], hem[1] - at[1], hem[2]
            grey, alpha = draw_in(grey, start, end, shift, 255), draw_in(alpha, start, end, shift, 0)
            x -= abs(shift)
    if not base and y < 0 and alpha.crop((0, 0, alpha.width, -y)).getbbox():
        sys.exit(f'{src} reaches above the box: the piece is too tall')
    sheet, mask = Image.new('L', (W, H), 255), Image.new('L', (W, H), 255 if base else 0)
    sheet.paste(grey, (x, y))
    if not base:
        mask.paste(alpha, (x, y))
    if not mask.getbbox():
        sys.exit(f'{src}: nothing is left after clearing the background')
    if clear:
        ImageDraw.Draw(mask).polygon([(LEFT + x, 150 + y) for x, y in zip(clear[::2], clear[1::2])], fill=0)
    if under:
        below = Image.open(under).convert('RGBA')
        box = below.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()
        size = (under_at[2], round(under_at[2] * (box[3] - box[1]) / (box[2] - box[0])))
        low, low_mask = Image.new('L', (W, H), 255), Image.new('L', (W, H), 0)
        paper = Image.alpha_composite(Image.new('RGBA', below.size, (255, 255, 255, 255)), below).convert('L').point(lambda v: 255 if v > 246 else v)
        spot = (LEFT + under_at[0], 150 + under_at[1])
        low.paste(paper.crop(box).resize(size, Image.LANCZOS), spot)
        low_mask.paste(below.getchannel('A').crop(box).resize(size, Image.LANCZOS), spot)
        if under_clear:
            corners = [(LEFT + x, 150 + y) for x, y in zip(under_clear[::2], under_clear[1::2])]
            ImageDraw.Draw(low_mask).polygon(corners, fill=0)
            ImageDraw.Draw(low).polygon(corners, fill=255)
        sheet, mask = Image.composite(sheet, low, mask), ImageChops.lighter(mask, low_mask)
    if tucked or sides:
        tuck(mask, sides)
    for left, top, right, bottom in hide:
        mask.paste(255, (max(0, LEFT + left), 150 + top, min(W, LEFT + right), 150 + bottom))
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
    p.add_argument('--hide', type=lambda s: [int(v) for v in s.split(',')], action='append', default=[], help='left,top,right,bottom: hide the base beside the piece there')
    p.add_argument('--under', help='a second drawing, with a clear background, to lay under this one')
    p.add_argument('--under-at', type=lambda s: [int(v) for v in s.split(',')], help='its left,top,width')
    p.add_argument('--under-clear', type=lambda s: [int(v) for v in s.split(',')], help='x,y,x,y,...: leave out the second drawing inside these corners')
    p.add_argument('--clear', type=lambda s: [int(v) for v in s.split(',')], help='x,y,x,y,...: open the drawing inside these corners')
    p.add_argument('--hem', type=lambda s: [int(v) for v in s.split(',')], help='from,to,sideways: draw in legs that are too long, below the first height, to end at the second')
    p.add_argument('--out', default=os.path.join(here, 'art', 'player'))
    a = p.parse_args(['--at=' + v if i and sys.argv[i] == '--at' else v for i, v in enumerate(sys.argv[1:]) if v != '--at'])
    if a.at and len(a.at) != 3:
        p.error('--at takes three numbers: left,top,width')
    if a.hem and (not a.at or len(a.hem) != 3 or not a.at[1] < a.hem[0] < a.hem[1]):
        p.error('--hem needs --at, and three numbers: from,to,sideways')
    if a.under and (not a.under_at or len(a.under_at) != 3):
        p.error('--under needs --under-at with three numbers: left,top,width')
    if any(c and (len(c) < 6 or len(c) % 2) for c in (a.clear, a.under_clear)):
        p.error('--clear and --under-clear take at least three corners: x,y,x,y,x,y')
    if any(len(h) != 4 for h in a.hide):
        p.error('--hide takes four numbers: left,top,right,bottom')
    cut(a.drawing, a.name, a.out, a.at, a.tuck, a.sides, a.hide, a.under, a.under_at, a.clear, a.under_clear, a.hem)
