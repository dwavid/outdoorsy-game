"""Shared pixel-shading for the kid and the toddler, drawn the same way as the grownup (gen.py):
four-tone ramps lit from the top-left in clean bands, darker seams where parts overlap, and tinted outlines."""
import math
from PIL import Image

RAMPS = {
    'skin':   ['#8a4a3a', '#cc8a69', '#eeb792', '#fcd9b6'],
    'brown':  ['#2a160b', '#4a2a12', '#70431d', '#9c642e'],   # kid's hair
    'fawn':   ['#3c2110', '#623a1c', '#8c582a', '#b87c3e'],   # toddler's hair
    'shirt':  ['#0f5a22', '#1f9430', '#3ccc3a', '#86ee68'],
    'pants':  ['#1d1f28', '#30333f', '#494d5a', '#6a6f7d'],
    'shoe':   ['#6d685f', '#aaa498', '#dcd8cc', '#ffffff'],
    'hat':    ['#3a1a68', '#5f31a0', '#8a50d0', '#b482f0'],
    'band':   ['#140a28', '#22103f', '#311859', '#452474'],
    'belt':   ['#1a110d', '#2e1d12', '#47301c', '#c9a24a'],
    'diaper': ['#8796a6', '#b8c6d2', '#e2eaf0', '#ffffff'],
    'tape':   ['#2c5a88', '#4a86b8', '#7fb8e0', '#bfe0f6'],
    'dark':   ['#1c100a'] * 4,
    'white':  ['#ffffff'] * 4,
    'blush':  ['#c9685c', '#e07a6c', '#f29080', '#f8a898'],
    'lip':    ['#6e2a24', '#a9483c', '#c4665a', '#d8857a'],
}

def hx(c): return tuple(int(c[i:i+2], 16) for i in (1, 3, 5))

class Sprite:
    def __init__(s, w, h):
        s.w, s.h, s.px = w, h, {}                       # (x, y) -> (ramp, tone, part)

    def put(s, x, y, ramp, tone, part):
        if 0 <= x < s.w and 0 <= y < s.h: s.px[(x, y)] = (ramp, max(0, min(3, int(tone))), part)

    def light(s, x, y, cx, cy, rx, ry, bias):
        return math.floor(2.1 - ((x + 0.5 - cx) / max(rx, 0.5) * 0.85 + (y + 0.5 - cy) / max(ry, 0.5) * 1.05) + bias)

    def oval(s, cx, cy, rx, ry, ramp, part, bias=0.0, cond=None):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 and (not cond or cond(x, y)):
                    s.put(x, y, ramp, s.light(x, y, cx, cy, rx, ry, bias), part)

    def rect(s, x0, y0, x1, y1, ramp, part, bias=0.0, round_=False):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if round_ and x in (x0, x1) and y in (y0, y1): continue
                s.put(x, y, ramp, s.light(x, y, (x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2 * 1.3, bias), part)

    def render(s, ground, shadow=8):
        img = Image.new('RGBA', (s.w, s.h), (0, 0, 0, 0)); pix = img.load()
        cols = {}
        for (x, y), (r, t, part) in s.px.items():
            col = hx(RAMPS[r][t])
            if part not in ('face', 'mark'):
                for q in ((x, y + 1), (x + 1, y)):          # seam: darken where this part meets another below or to the right
                    o = s.px.get(q)
                    if o and o[2] not in (part, 'mark'): col = tuple(int(v * 0.74) for v in col); break
            cols[(x, y)] = col
        for x in range(s.w):                                 # soft ground shadow
            for y in (ground + 1, ground + 2):
                if ((x + 0.5 - s.w / 2) / shadow) ** 2 + ((y - ground - 1.2) / 1.6) ** 2 <= 1 and y < s.h: pix[x, y] = (10, 22, 12, 100)
        for p, c in cols.items(): pix[p] = c + (255,)
        edge = {}
        for (x, y), c in cols.items():
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n not in cols and 0 <= n[0] < s.w and 0 <= n[1] < s.h:
                    d = tuple(int(v * 0.28 + (14, 6, 12)[i] * 0.9) for i, v in enumerate(c))
                    edge[n] = tuple(map(min, edge[n], d)) if n in edge else d
        for p, c in edge.items(): pix[p] = c + (255,)
        return img

def sheet(frame, fw, fh, out, also=()):
    looks = [frame, *also]                               # each extra look adds another four rows
    img = Image.new('RGBA', (fw * 4, fh * 4 * len(looks)), (0, 0, 0, 0))
    for k, look in enumerate(looks):
        for r, d in enumerate(('down', 'left', 'right', 'up')):
            for f in range(4): img.paste(look(d, f), (f * fw, (k * 4 + r) * fh))
    img.save(out)
    img.resize((img.width * 6, img.height * 6), Image.NEAREST).save(out.replace('_1x', '_preview'))
