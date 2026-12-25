"""Being sick (after a toxic berry or mushroom), made from the standing side views: a slight hunch, with the
head tipped down towards the ground. Columns: tipping, head down, heaving (mouth open); rows: grownup, kid,
toddler, each facing left then right. Run after the other generators. Writes game/assets/puke.png and puke.js.
Needs Pillow."""
import json, math, os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'assets')
PAD, K = 6, 8                                  # spare width each side; supersampling for a clean rotation

# all positions are in the left-facing standing frame. head(x, y): the pixels that tip; neck: what they turn about
WHO = [
    dict(name='dad', src='player.png', w=36, h=52, foot=44, hip=37, neck=(18, 22), mouth=(10, 19), tip=36, lean=2, drop=1,
         head=lambda x, y: y < 22 or (y <= 24 and x <= 19)),
    dict(name='kid', src='kid.png', w=24, h=44, foot=41, hip=33, neck=(13, 21), mouth=(9, 20), tip=36, lean=2, drop=1,
         head=lambda x, y: y < 22),
    dict(name='baby', src='baby.png', w=18, h=22, foot=19, hip=18, neck=(10, 14), mouth=(5, 14), tip=24, lean=1, drop=0,
         head=lambda x, y: y < 15),
]

def turned(im, pivot, degrees):
    """rotate pixel art: blow it up, turn it, then take the commonest colour of each block"""
    big = im.resize((im.width * K, im.height * K), Image.NEAREST).rotate(degrees, Image.NEAREST, center=(pivot[0] * K, pivot[1] * K))
    out = Image.new('RGBA', im.size); px, src = out.load(), big.load()
    for y in range(im.height):
        for x in range(im.width):
            cols = {}
            for j in range(y * K + 1, y * K + K, 2):
                for i in range(x * K + 1, x * K + K, 2):
                    c = src[i, j] if src[i, j][3] else (0, 0, 0, 0)
                    cols[c] = cols.get(c, 0) + 1
            px[x, y] = max(cols, key=cols.get)
    return out

def pose(o, stand, amount, heave):
    w, h = o['w'] + PAD * 2, o['h']
    s = stand.load()
    out = Image.new('RGBA', (w, h)); head = Image.new('RGBA', (w, h)); body = Image.new('RGBA', (w, h))
    hp, bp = head.load(), body.load()
    for y in range(h):
        for x in range(o['w']):
            if not s[x, y][3]: continue
            if y < o['hip'] and o['head'](x, y): hp[x + PAD, y] = s[x, y]
            else: bp[x + PAD, y] = s[x, y]
    lean, drop = round(o['lean'] * amount), round(o['drop'] * amount) + (1 if heave else 0)
    out.alpha_composite(body.crop((0, o['hip'], w, h)), (0, o['hip']))                  # legs stay put
    top = o['neck'][1]
    for y in range(o['hip'] - 1, top - 1, -1):                                          # a slight hunch
        k = (o['hip'] - y) / (o['hip'] - top)
        out.alpha_composite(body.crop((0, y, w, y + 1)), (0, y + round(drop * k)), ) if not round(lean * k) else \
            out.alpha_composite(body.crop((round(lean * k), y, w, y + 1)), (0, y + round(drop * k)))
    pivot = (o['neck'][0] + PAD + 0.5, o['neck'][1] + 0.5)
    deg = o['tip'] * amount
    tipped = turned(head, pivot, deg)                                                   # positive: a left-facing nose goes down
    out.alpha_composite(tipped.crop((lean, 0, w, h - drop)), (0, drop))
    a = math.radians(deg)
    dx, dy = o['mouth'][0] + PAD + 0.5 - pivot[0], o['mouth'][1] + 0.5 - pivot[1]
    mx = pivot[0] + dx * math.cos(a) + dy * math.sin(a) - lean
    my = pivot[1] - dx * math.sin(a) + dy * math.cos(a) + drop
    mx, my = int(mx), int(my)
    if heave:
        px = out.load()
        for i, j, c in ((0, 0, (42, 15, 16)), (1, 0, (42, 15, 16)), (0, 1, (42, 15, 16)), (1, 1, (168, 69, 60))):
            px[mx + i, my + j] = c + (255,)
    return out, (mx, my)

def build():
    W = (WHO[0]['w'] + PAD * 2)
    atlas = Image.new('RGBA', (W * 3, sum(o['h'] * 2 for o in WHO)))
    meta, y = {}, 0
    for row, o in enumerate(WHO):
        sheet = Image.open(os.path.join(OUT, o['src'])).convert('RGBA')
        w = o['w'] + PAD * 2
        meta[o['name']] = dict(w=w, h=o['h'], foot=o['foot'], y={}, mouth={})
        for d, direction in enumerate(('left', 'right')):
            stand = sheet.crop((0, (1 + d) * o['h'], o['w'], (2 + d) * o['h']))
            if d: stand = stand.transpose(Image.FLIP_LEFT_RIGHT)                        # pose it facing left, flip it back
            for col, (amount, heave) in enumerate(((0.5, False), (1.0, False), (1.0, True))):
                im, (mx, my) = pose(o, stand, amount, heave)
                if d: im = im.transpose(Image.FLIP_LEFT_RIGHT); mx = w - 2 - mx
                atlas.paste(im, (col * w, y))
            meta[o['name']]['y'][direction] = y
            meta[o['name']]['mouth'][direction] = [mx - w // 2, my - o['foot']]         # from the feet
            y += o['h']
    atlas.save(os.path.join(OUT, 'puke.png'))
    with open(os.path.join(OUT, 'puke.js'), 'w') as fh: fh.write('window.PUKE_META = ' + json.dumps(meta) + ';\n')
    return atlas

if __name__ == '__main__':
    build()
