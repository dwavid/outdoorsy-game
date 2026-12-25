"""Animal sprites for the meadow wildlife and the hunting view, shaded like the characters (../character/sprite.py).
All face right and stand on the bottom of their frame; the game mirrors them for left.

Run from anywhere:  python3 art/animals/gen_animals.py
Writes game/assets/animals.png and animals.js.  Needs Pillow."""
import json, math, os, sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'character'))
from PIL import Image
from sprite import Sprite, RAMPS

RAMPS.update({
    'deer':     ['#4e2c16', '#7d4a24', '#a86c36', '#cb9256'],
    'elk':      ['#3b2414', '#5c3a1f', '#85592f', '#ab7d47'],
    'mane':     ['#22130b', '#392214', '#543420', '#704a2e'],
    'moose':    ['#1c100b', '#33211a', '#4c3426', '#6a4c37'],
    'bear':     ['#0e0b0b', '#1d1716', '#312724', '#4a3b34'],
    'snow':     ['#8f958f', '#c3c8bf', '#e6e8de', '#ffffff'],
    'cream':    ['#8a7458', '#bda27c', '#e2cda6', '#f8ecd0'],
    'gold':     ['#8a5a12', '#c2902a', '#efc64c', '#ffe794'],
    'antler':   ['#5e4a2e', '#9a8058', '#cdb687', '#efdfb8'],
    'rabbit':   ['#4a3a2a', '#715c43', '#98805f', '#bca684'],
    'squirrel': ['#4f260f', '#80421c', '#ae622a', '#d48a45'],
    'chip':     ['#54301a', '#86522a', '#b57a42', '#d9a466'],
    'grouse':   ['#33210f', '#54391f', '#7c5a35', '#a58458'],
    'frog':     ['#1d4a1d', '#31742a', '#4e9d37', '#80c653'],
    'bird':     ['#31241b', '#503c2c', '#735840', '#97795a'],
    'breast':   ['#7a2a12', '#b04a1e', '#dc6d2e', '#f49a54'],
    'raccoon':  ['#2e2e35', '#4e4e57', '#75757e', '#a2a2aa'],
    'mask':     ['#0c0b0e', '#17151a', '#242128', '#34303a'],
    'beak':     ['#8a5a12', '#c2861e', '#e8ac38', '#ffd470'],
    'pink':     ['#8a4a46', '#bd726c', '#e09a92', '#f4bdb4'],
})

def line(s, pts, ramp, tone, part, width=1):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(int(n * 2) + 1):
            x = x0 + (x1 - x0) * i / (n * 2); y = y0 + (y1 - y0) * i / (n * 2)
            for k in range(width): s.put(round(x) + k, round(y), ramp, tone if k < width - 1 or width == 1 else tone - 1, part)

def eye(s, x, y, glint=True):
    s.put(x, y, 'dark', 0, 'face')
    if glint: s.put(x, y - 1, 'dark', 0, 'face'); s.put(x, y - 1, 'white', 3, 'face')

def canvas(w, h): return Sprite(w, h)

# ---------------------------------------------------------------- hoofed animals and the bear
ROOM = 10                                            # spare width: antlers swing forward when the head is down

SKY = 4                                              # and headroom: antlers and ears reach up when the head does

def neck(s, a, b, nw, ramp):
    """grown out of the body rather than laid over it: where it crosses the body the body's own shading stays,
    and the rest is lit as one piece, so there is no rounded end or seam at the shoulder"""
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    long2 = dx * dx + dy * dy or 1
    r0, r1 = nw / 2 + 1.1, nw / 2 + 0.2
    for y in range(s.h):
        for x in range(s.w):
            px, py = x + 0.5 - ax, y + 0.5 - ay
            t = max(0, min(1, (px * dx + py * dy) / long2))
            r = r0 + (r1 - r0) * t
            ox, oy = px - dx * t, py - dy * t
            if ox * ox + oy * oy > r * r or (x, y) in s.px and s.px[(x, y)][2] in ('body', 'mark'): continue
            side = (ox * dy - oy * dx) / math.sqrt(long2) / r          # +1 on the upper edge, -1 under the throat
            s.put(x, y, ramp, 3 if side > 0.55 else 1 if side < -0.4 else 2, 'body')

def quad(o, frame):
    """frame: stand, walk1, walk2, look (head up), graze (head down)"""
    W, H = o['size']; W += ROOM; H += SKY; s = canvas(W, H); g = H - 1
    L, bh, lg = o['len'], o['h'], o['leg']
    x0 = o.get('x0', 3); x1 = x0 + L; top = g - lg - bh + 1; cy = top + bh / 2
    step = {'walk1': 1, 'walk2': -1}.get(frame, 0)
    coat, dark = o['coat'], o.get('legs', o['coat'])
    lw = o.get('lw', 3)
    def leg(x, swing, part, bias, hind):
        foot = x + swing * o.get('stride', 2); lift = 1 if swing > 0 else 0
        y0, ym, y1 = int(cy + 1), g - lg // 2, g - lift
        knee = x + (-1 if hind else 0) + swing
        for y in range(y0, y1 + 1):
            if y <= ym: xx, w = x + (knee - x) * (y - y0) / max(1, ym - y0), lw + (1 if y < y0 + bh // 2 else 0)
            else: xx, w = knee + (foot - knee) * (y - ym) / max(1, y1 - ym), max(2, lw - 1)
            for k in range(w):
                hoof = y >= y1 - 1
                s.put(round(xx) + k, y, 'mask' if hoof else dark, (2 if k == 0 else 1) + bias, part)
    far = -1
    leg(x0 + 4, -step, 'farh', far, True); leg(x1 - lw - 5, step, 'farf', far, False)
    # tail
    if o['tail'] == 'flag':
        s.oval(x0, top + 3, 2.4, 3.2, o.get('rump', 'snow'), 'tail'); s.put(x0 - 1, top + 1, coat, 2, 'tail')
    else: s.oval(x0, top + 4, 2.0, 2.6, o.get('tailramp', coat), 'tail')
    # body: rump, barrel and shoulder
    s.oval(x0 + L * 0.27, cy, L * 0.28, bh / 2 + 0.2, coat, 'body', 0.2)
    s.oval(x0 + L * 0.73, cy - 0.3, L * 0.28, bh / 2 + 0.6, coat, 'body', 0.2)
    s.rect(int(x0 + L * 0.25), top + 1, int(x0 + L * 0.75), top + bh - 1, coat, 'body', 0.2)
    if o.get('hump'): s.oval(x0 + L * 0.7, top + 1.5, L * 0.22, o['hump'] + 1.2, coat, 'body', 0.3)
    if o.get('belly'):
        for x in range(int(x0 + L * 0.2), int(x0 + L * 0.78)):
            s.put(x, top + bh - 2, o['belly'], 2, 'body'); s.put(x, top + bh - 1, o['belly'], 1, 'body')
    if o.get('rumppatch'): s.oval(x0 + 3, cy - 1, 3, bh / 2 - 1.5, 'cream', 'mark', 0.4)
    leg(x0 + 1, step, 'nearh', 0, True); leg(x1 - lw - 2, -step, 'nearf', 0, False)
    # neck and head
    nx, ny = o['neck']                               # head offset from the shoulder
    graze = frame == 'graze'
    sx, sy = x1 - 5, top + 4
    hl, hh, snout = o['headl'], o['headh'], o.get('snout', 1.8)
    mlen = hl - 3                                    # head centre to the middle of the nose
    if graze:                                        # the whole head tips forward, nose to the grass
        turn = o.get('tip', 68)
        hx = sx + nx + o.get('reach', 1)
        hy = round(g - 1 - snout - mlen * math.sin(math.radians(turn)) - 1.2 * math.cos(math.radians(turn)))
    else: turn, hx, hy = 0, sx + nx, sy + ny + (-3 if frame == 'look' else 0)
    R = tipper(hx, hy, turn)                         # where a point of the level head ends up
    nw = o['nw']
    ex_, ey_ = R(hx - 1, hy + 1)
    neck(s, (sx, sy), (ex_, ey_), nw, o.get('neckramp', coat))
    s.oval(*R(hx + 1, hy), hh / 2 + 0.6, hh / 2 + 0.3, coat, 'head', 0.4)
    mx = hx + hl - 2
    for i in range(9):                               # muzzle tapering toward the nose
        t = i / 8
        r = hh / 2 - (hh / 2 - snout) * t
        s.oval(*R(hx + 1 + (mx - hx - 1) * t, hy + 1.2 * t), r, r, coat, 'head', 0.3)
    if o.get('muzzle'): s.oval(*R(mx + 0.3, hy + 1.4), snout + 0.8, snout + 0.2, o['muzzle'], 'head', 0.3)
    for dx in (snout - 1, snout):
        for dv in (0, 1): s.put(*whole(R(mx + dx, hy + dv)), 'mask', 1, 'mark')
    eye(s, *whole(R(hx + 2, hy)), hh > 6)
    if o.get('bell'): s.oval(*R(hx + 2, hy + hh / 2 + 2), 1.4, 3, 'mane', 'head')
    # ears
    ex, ey = round(hx - 1), round(hy - hh / 2)
    def stroke(pts, ramp, tone, part, width=1): line(s, [whole(R(*q)) for q in pts], ramp, tone, part, width)
    if o.get('roundear'):
        s.oval(*R(ex + 0.5, ey), 2.2, 2.2, coat, 'ear'); s.put(*whole(R(ex, ey)), 'mane', 2, 'ear')
    else:
        stroke([(ex, ey), (ex - 3, ey - 3)], coat, 1, 'ear', 2); s.put(*whole(R(ex - 2, ey - 2)), 'pink', 1, 'ear')
    a, col = o.get('antlers'), o.get('antler', 'antler')
    ax, ay = round(hx + 1), ey - 1
    if a == 'deer':
        stroke([(ax, ay), (ax - 2, ay - 4), (ax + 1, ay - 7), (ax + 5, ay - 8)], col, 2, 'antler')
        stroke([(ax - 2, ay - 4), (ax - 3, ay - 8)], col, 3, 'antler'); stroke([(ax + 1, ay - 7), (ax + 1, ay - 10)], col, 3, 'antler')
    elif a == 'elk':
        stroke([(ax, ay), (ax - 4, ay - 5), (ax - 8, ay - 7), (ax - 13, ay - 12)], col, 2, 'antler', 2)
        for bx, by, tx, ty in ((0, 0, 5, -3), (-4, -5, -1, -11), (-8, -7, -8, -14), (-11, -10, -15, -10)):
            stroke([(ax + bx, ay + by), (ax + tx, ay + ty)], col, 3, 'antler')
    elif a == 'moose':
        level = canvas(W, H)
        line(level, [(ax, ay), (ax - 2, ay - 3)], col, 1, 'antler', 2)
        level.oval(ax - 6, ay - 6, 7.5, 3.6, col, 'antler', 0.2)
        for tx, top_ in ((-13, -11), (-10, -12), (-6, -12), (-2, -11), (2, -9)):
            line(level, [(ax + tx, ay - 6), (ax + tx, ay + top_)], col, 2, 'antler', 2)
        carry(s, level, (ax, ay), R(ax, ay), turn * o.get('racktip', 0.3))
    return s

def tipper(px, py, degrees):
    """turns a point about (px, py): positive degrees drop the nose of a right-facing head"""
    c, n = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    return lambda x, y: (px + (x - px) * c - (y - py) * n, py + (x - px) * n + (y - py) * c)

def carry(s, level, base, to, degrees):
    """copies what was drawn on `level` onto s, its base moved to `to` and turned about it"""
    back = tipper(base[0], base[1], -degrees)
    mx, my = round(to[0]) - base[0], round(to[1]) - base[1]
    for y in range(s.h):
        for x in range(s.w):
            u, v = back(x - mx, y - my)
            got = level.px.get((round(u), round(v)))
            if got: s.put(x, y, *got)

def whole(q): return (round(q[0]), round(q[1]))

DEER = dict(size=(46, 48), x0=4, len=24, h=11, leg=14, lw=3, neck=(7, -9), nw=5, headl=9, headh=7, coat='deer', belly='cream', tail='flag', muzzle='cream')
QUADS = {
    'doe':   DEER,
    'buck':  dict(DEER, antlers='deer'),
    'stag':  dict(DEER, coat='snow', belly='snow', muzzle='snow', antlers='elk', antler='gold', size=(48, 54), x0=6, len=25, leg=15),
    'elk':   dict(size=(58, 60), x0=6, len=32, h=15, leg=18, lw=4, neck=(8, -10), nw=8, headl=11, headh=8, coat='elk', legs='mane', neckramp='mane', tail='tuft', tailramp='cream', rumppatch=True, antlers='elk'),
    'bear':  dict(size=(48, 34), x0=3, len=31, h=18, leg=9, lw=6, stride=2, neck=(9, 0), nw=11, headl=11, headh=10, snout=2.4, tip=40, coat='bear', muzzle='elk', hump=2, tail='tuft', roundear=True),
    'moose': dict(size=(62, 62), x0=4, len=36, h=19, leg=22, lw=4, neck=(10, -5), nw=10, headl=15, headh=9, snout=3.6, coat='moose', legs='rabbit', muzzle='mane', hump=4, tail='tuft', bell=True, antlers='moose'),
}

# ---------------------------------------------------------------- small creatures: frames sit, run1, run2, look
def rabbit(f):
    s = canvas(22, 22); run = f.startswith('run'); up = f == 'look'
    if f == 'run1':                                  # stretched out in mid hop
        s.oval(4, 18, 3.5, 1.5, 'rabbit', 'farl', -1); line(s, [(14, 16), (18, 20)], 'rabbit', 1, 'farl', 2)
        s.oval(9, 14.5, 7, 4, 'rabbit', 'body', 0.2); s.oval(5.5, 15, 3.8, 3.6, 'rabbit', 'haunch', 0.3); line(s, [(5, 17), (2, 20)], 'rabbit', 2, 'nearl', 3)
        hx, hy = 15.5, 11
    else:
        s.oval(8.5, 16, 6.5, 5, 'rabbit', 'body', 0.2); s.oval(6, 17, 4, 3.8, 'rabbit', 'haunch', 0.3)
        s.rect(5, 20, 11, 21, 'rabbit', 'foot', 0.3); s.rect(13, 16, 14, 21, 'rabbit', 'foreleg')
        hx, hy = 14, 10 if up else 11.5
    s.oval(2.3, 13.5 if run else 16, 2.2, 2.2, 'snow', 'tail')
    ear = [(hx - 2, hy - 2), (hx - 6, hy - 5)] if f == 'run1' else [(hx - 1, hy - 3), (hx - 2, hy - 9)]
    line(s, ear, 'rabbit', 1, 'earfar', 2)
    s.oval(hx, hy, 4, 3.6, 'rabbit', 'head', 0.4)
    near = [(hx, hy - 2), (hx - 4, hy - 6)] if f == 'run1' else [(hx + 1, hy - 3), (hx + 1, hy - 9)]
    line(s, near, 'rabbit', 3, 'ear', 2); line(s, near, 'pink', 2, 'mark')
    eye(s, int(hx + 1), int(hy)); s.put(int(hx + 3), int(hy + 1), 'pink', 2, 'face'); s.put(int(hx + 2), int(hy + 2), 'cream', 3, 'face')
    return s

def squirrel(f):
    s = canvas(24, 24); up = f == 'look'
    if f == 'run1': s.oval(5, 12, 6, 4, 'squirrel', 'tail', 0.4); s.oval(9, 14, 3, 4, 'squirrel', 'tail', 0.2)
    else:
        for cx, cy, r in ((9, 18, 2.6), (6, 15, 3.6), (5, 10, 4.2), (6.5, 6, 3.8), (9.5, 5, 2.6)): s.oval(cx, cy, r, r, 'squirrel', 'tail', 0.3)
    bx, by = (13, 17) if f != 'run1' else (13, 16.5)
    if f == 'run1': line(s, [(9, 19), (6, 23)], 'squirrel', 1, 'legb', 2); line(s, [(17, 19), (21, 23)], 'squirrel', 1, 'legf', 2)
    else: s.rect(10, 22, 14, 23, 'squirrel', 'legb'); line(s, [(17, 19), (17, 23)], 'squirrel', 2, 'legf', 2)
    s.oval(bx, by, 5.5 if f == 'run1' else 4.6, 3.8 if f == 'run1' else 5, 'squirrel', 'body', 0.3)
    s.oval(bx + 1.5, by + 1, 2.6, 2.8, 'cream', 'mark', 0.2)
    hx, hy = 17.5, 9.5 if up else 11
    s.oval(hx, hy, 3.8, 3.5, 'squirrel', 'head', 0.5)
    line(s, [(int(hx) - 2, int(hy) - 3), (int(hx) - 2, int(hy) - 6)], 'squirrel', 2, 'ear', 2)
    eye(s, int(hx + 1), int(hy)); s.put(int(hx + 3), int(hy), 'mask', 1, 'mark'); s.put(int(hx + 2), int(hy + 2), 'cream', 3, 'face')
    if f in ('sit', 'look'): s.rect(16, 15, 18, 16, 'squirrel', 'paw', 0.6)
    return s

def chipmunk(f):
    s = canvas(18, 14); up = f == 'look'
    line(s, [(5, 10), (3, 8), (2, 4)] if f != 'run1' else [(5, 9), (2, 8), (0, 8)], 'chip', 2, 'tail', 2)
    if f == 'run1': line(s, [(5, 11), (3, 13)], 'chip', 1, 'legb', 2); line(s, [(11, 11), (13, 13)], 'chip', 1, 'legf', 2)
    else: s.rect(5, 12, 7, 13, 'chip', 'legb'); s.rect(11, 11, 12, 13, 'chip', 'legf')
    s.oval(8, 9.5, 5, 3.4, 'chip', 'body', 0.3)
    for x in range(4, 12): s.put(x, 7, 'mane', 1, 'mark'); s.put(x, 8, 'cream', 3, 'mark'); s.put(x, 9, 'mane', 1, 'mark')
    hx, hy = 12.5, 5.5 if up else 6.5
    s.oval(hx, hy, 3.3, 3, 'chip', 'head', 0.5); s.rect(int(hx) - 2, int(hy) - 4, int(hx) - 1, int(hy) - 3, 'chip', 'ear')
    for x in range(int(hx) - 1, int(hx) + 3): s.put(x, int(hy) - 1, 'cream', 3, 'mark')
    eye(s, int(hx + 1), int(hy), False); s.put(int(hx + 3), int(hy), 'mask', 1, 'mark')
    return s

def grouse(f):                                       # run1 = wings up, run2 = wings down
    s = canvas(28, 26)
    for i, (dx, dy) in enumerate(((-8, -2), (-9, 0), (-8, 2))): line(s, [(9, 14), (9 + dx, 14 + dy)], 'grouse', 2 - i % 2, 'tail', 2)
    line(s, [(1, 12), (1, 16)], 'mane', 2, 'mark')
    s.oval(13.5, 14, 7.5, 4.8, 'grouse', 'body', 0.2)
    s.oval(16, 15.5, 4.5, 3, 'cream', 'mark', -0.2)
    for x, y in ((14, 15), (17, 14), (16, 17), (19, 15), (9, 13), (11, 11)): s.put(x, y, 'mane', 2, 'mark')
    s.oval(20, 10, 2.8, 3.4, 'grouse', 'head', 0.3); s.oval(21.5, 7.5, 3, 2.8, 'grouse', 'head', 0.4)
    line(s, [(19, 6), (18, 3), (21, 5)], 'grouse', 1, 'head', 2)                         # crest
    eye(s, 22, 7, False); s.rect(24, 8, 25, 8, 'beak', 'mark')
    if f in ('run1', 'run2'):
        way = -1 if f == 'run1' else 1
        for i in range(4): line(s, [(13 - i, 13), (6 + i * 2, 13 + way * (11 - i))], 'grouse', 1 + i % 3, 'wing', 2)
    else:
        s.oval(11.5, 13.5, 5, 3, 'grouse', 'wing', -0.3)
        for x in (8, 11, 14): s.put(x, 14, 'cream', 2, 'mark')
        line(s, [(12, 19), (12, 25)], 'beak', 1, 'legb'); line(s, [(16, 19), (16, 25)], 'beak', 2, 'legf')
    return s

def frog(f):
    s = canvas(16, 12)
    if f == 'run1':                                  # leaping
        line(s, [(5, 8), (1, 11)], 'frog', 1, 'legb', 2); line(s, [(11, 8), (13, 11)], 'frog', 1, 'legf', 2); s.oval(7.5, 6, 5.5, 3, 'frog', 'body', 0.3)
    else:
        s.oval(7.5, 8, 5.5, 3.4, 'frog', 'body', 0.3); s.oval(4, 9, 3, 2.6, 'frog', 'thigh', 0.2); s.rect(2, 11, 6, 11, 'frog', 'foot'); s.rect(10, 9, 11, 11, 'frog', 'foreleg')
    hy = 4 if f == 'run1' else 6
    s.oval(11.5, hy, 3.6, 2.8, 'frog', 'head', 0.5); s.oval(10.5, hy - 2.5, 1.9, 1.9, 'frog', 'head', 0.8)
    s.put(10, hy - 3, 'beak', 3, 'face'); s.put(11, hy - 3, 'dark', 0, 'face')
    for x in range(10, 14): s.put(x, hy + 1, 'cream', 2, 'mark')
    for x, y in ((5, hy + 1), (8, hy)): s.put(x, y, 'frog', 0, 'mark')
    return s

def bird(f):                                         # a robin: run1/run2 are the two wingbeats
    s = canvas(16, 14); fly = f.startswith('run')
    line(s, [(5, 8), (1, 6)], 'bird', 1, 'tail', 2)
    s.oval(7.5, 8, 4.4, 3.5, 'bird', 'body', 0.3); s.oval(9, 9, 3, 2.7, 'breast', 'mark', 0.4)
    hy = 3 if f == 'look' else 4
    s.oval(10.5, hy + 0.5, 3, 2.8, 'bird', 'head', 0.3); eye(s, 11, hy, False); s.rect(13, hy + 1, 14, hy + 1, 'beak', 'mark')
    if fly:
        way = -1 if f == 'run1' else 1
        for i in range(3): line(s, [(8 - i, 7), (3 + i * 2, 7 + way * (6 - i))], 'bird', 1 + i, 'wing', 2)
    else:
        s.oval(6, 7.5, 3, 2.2, 'bird', 'wing', -0.4)
        line(s, [(7, 11), (7, 13)], 'beak', 1, 'legb'); line(s, [(9, 11), (9, 13)], 'beak', 2, 'legf')
    return s

def raccoon(f):
    s = canvas(30, 20); step = {'run1': 1, 'run2': -1}.get(f, 0)
    for i, (x, y) in enumerate(((7, 10), (5.5, 8.5), (4, 7), (3, 5.5), (2.5, 4))):
        s.oval(x, y, 2.6, 2.4, 'mask' if i % 2 else 'raccoon', 'tail', 0.4)
    def leg(x, sw, part, bias):
        line(s, [(x, 14), (x + sw * 2, 19 - (1 if sw > 0 else 0))], 'mask', 2 + bias, part, 2)
    leg(10, -step, 'farh', -1); leg(18, step, 'farf', -1)
    s.oval(13, 11.5, 7.5, 5, 'raccoon', 'body', 0.2)
    leg(8, step, 'nearh', 0); leg(16, -step, 'nearf', 0)
    hy = 9 if f == 'look' else 10 if f != 'graze' else 12.5
    R = tipper(21.5, hy, 24 if f == 'graze' else 0)
    s.oval(21.5, hy, 4.6, 4, 'raccoon', 'head', 0.5); s.oval(*R(25, hy + 1.5), 2.8, 1.8, 'snow', 'head', 0.2)
    for x in (19, 23): line(s, [whole(R(x, hy - 3)), whole(R(x + 1, hy - 5))], 'raccoon', 1, 'ear', 2)
    for x in range(21, 27): s.put(*whole(R(x, hy - 1)), 'mask', 1, 'mark'); s.put(*whole(R(x, hy)), 'mask', 1, 'mark')
    for x in range(20, 25): s.put(*whole(R(x, hy - 2)), 'snow', 2, 'mark')
    s.put(*whole(R(23, hy - 1)), 'white', 3, 'face'); s.put(*whole(R(27, hy + 1)), 'dark', 0, 'face'); s.put(*whole(R(27, hy)), 'dark', 0, 'face')
    return s

SMALL = {'rabbit': (rabbit, 11), 'squirrel': (squirrel, 13), 'chipmunk': (chipmunk, 8), 'grouse': (grouse, 13), 'frog': (frog, 8), 'bird': (bird, 8), 'raccoon': (raccoon, 14)}
QUAD_FRAMES = ('stand', 'walk1', 'walk2', 'look', 'graze')
SMALL_FRAMES = ('sit', 'run1', 'run2', 'look', 'graze')

def build():
    rows = []
    for name, o in QUADS.items():
        rows.append((name, (o['size'][0] + ROOM, o['size'][1] + SKY), o['x0'] + o['len'] // 2, [quad(o, f) for f in QUAD_FRAMES]))
    for name, (fn, ax) in SMALL.items():
        frames = [fn(f) for f in SMALL_FRAMES]
        rows.append((name, (frames[0].w, frames[0].h), ax, frames))
    atlas = Image.new('RGBA', (max(w * 5 for _, (w, _h), _a, _f in rows), sum(h for _, (_w, h), _a, _f in rows)), (0, 0, 0, 0))
    meta, y = {}, 0
    for name, (w, h), ax, frames in rows:
        for i, f in enumerate(frames): atlas.paste(f.render(h), (i * w, y))
        meta[name] = dict(y=y, w=w, h=h, ax=ax); y += h
    out = os.path.join(HERE, '..', '..', 'game', 'assets')
    atlas.save(os.path.join(out, 'animals.png'))
    with open(os.path.join(out, 'animals.js'), 'w') as fh: fh.write('window.ANIMAL_META = ' + json.dumps(meta) + ';\n')
    return atlas

if __name__ == '__main__':
    a = build()
    if len(sys.argv) > 1:                            # optional enlarged preview on grass
        bg = Image.new('RGBA', a.size, (92, 142, 74, 255)); bg.alpha_composite(a); bg.resize((a.width * 4, a.height * 4), Image.NEAREST).save(sys.argv[1])
