"""Sitting poses for all three characters (idle at camp), made from their standing sprites: the upper body is
lowered and the legs are redrawn bent. Columns: facing down, left, right, up. Rows: grownup, kid, toddler,
each in its own frame size, then all three again sitting higher. Run after the other generators. Writes game/assets/sit.png.  Needs Pillow."""
import os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'assets')
def C(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (255,)

# hip = first leg row in the standing frame, drop = how far the body sinks, ground = the row the feet touch
WHO = [
    dict(src='player.png', w=36, h=52, hip=37, drop=5, ground=44, cx=18, leg=5, gap=1, thigh=8,
         pants=('1f5538', '2d7050', '143a28'), shoe=('4b3425', '684a35', '30211a')),
    dict(src='kid.png', w=24, h=44, hip=33, drop=5, ground=41, cx=12, leg=4, gap=2, thigh=7,
         pants=('3a3d48', '545866', '262830'), shoe=('b3aa9f', 'e6e0d6', '807a76')),
    dict(src='baby.png', w=18, h=22, hip=17, drop=2, ground=19, cx=9, leg=2, gap=2, thigh=3,
         pants=('eeb792', 'fcd9b6', 'cc8a69'), shoe=('eeb792', 'fcd9b6', 'cc8a69')),
]

def legs(o, d):
    """the bent legs on their own layer, so they can be outlined before going under or over the body"""
    im = Image.new('RGBA', (o['w'], o['h'])); px = im.load()
    def box(x0, y0, x1, y1, cols):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if 0 <= x < o['w'] and 0 <= y < o['h']: px[x, y] = C(cols[1] if x == x0 else cols[2] if x == x1 else cols[0])
    cx, lw, g, gap = o['cx'], o['leg'], o['ground'], o['gap']
    seat = o['hip'] + o['drop'] - 1
    boot = 1 if o['leg'] < 3 else 2
    if d in ('down', 'up'):                          # knees toward you (or away): legs foreshortened, feet apart
        for x0 in (cx - gap - lw, cx + gap):
            box(x0, seat, x0 + lw - 1, g - boot, o['pants'])
            if d == 'down': box(x0 - 1, g - boot + 1, x0 + lw, g, o['shoe'])
    else:                                            # side on: thigh out in front, shin straight down
        s = 1 if d == 'right' else -1
        th = o['thigh']
        def span(a, b): return (cx + a, cx + b) if s > 0 else (cx - 1 - b, cx - 1 - a)
        x0, x1 = span(-1, th); box(x0, seat - 1, x1, min(g - boot, seat + max(1, lw - 2)), o['pants'])
        x0, x1 = span(th - lw + 2, th); box(x0, seat, x1, g - boot, o['pants'])
        x0, x1 = span(th - lw + 2, th + 2); box(x0, g - boot + 1, x1, g, o['shoe'])
    edge = {}
    for y in range(o['h']):
        for x in range(o['w']):
            if px[x, y][3]: continue
            n = [px[i, j] for i, j in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)) if 0 <= i < o['w'] and 0 <= j < o['h'] and px[i, j][3]]
            if n: edge[x, y] = tuple(int(v * 0.3) + 6 for v in n[0][:3]) + (255,)
    for p, c in edge.items(): px[p] = c
    return im

def sit(o, row, d):
    stand = Image.open(os.path.join(OUT, o['src'])).convert('RGBA').crop((0, row * o['h'], o['w'], (row + 1) * o['h']))
    upper = stand.crop((0, 0, o['w'], o['hip']))
    out = Image.new('RGBA', (o['w'], o['h']))
    px = out.load()
    for x in range(o['w']):                          # ground shadow
        for y in (o['ground'], o['ground'] + 1):
            if y < o['h'] and abs(x + 0.5 - o['w'] / 2) < (o['w'] * 0.3): px[x, y] = (10, 22, 12, 90)
    low = legs(o, d)
    if d == 'up': out.alpha_composite(low); out.alpha_composite(upper, (0, o['drop']))
    else: out.alpha_composite(upper, (0, o['drop'])); out.alpha_composite(low)
    return out

def build():
    atlas = Image.new('RGBA', (WHO[0]['w'] * 4, 2 * sum(o['h'] for o in WHO)))
    y = 0
    for o in WHO:
        for i, d in enumerate(('down', 'left', 'right', 'up')): atlas.paste(sit(o, i, d), (i * o['w'], y))
        y += o['h']
    for row, o in enumerate(WHO):                    # the same again, higher up: for a chair or a stump
        high = dict(o, drop=(1, 1, 0)[row])
        for i, d in enumerate(('down', 'left', 'right', 'up')): atlas.paste(sit(high, row, d), (i * o['w'], y))
        y += o['h']
    atlas.save(os.path.join(OUT, 'sit.png'))
    return atlas

if __name__ == '__main__':
    build()
