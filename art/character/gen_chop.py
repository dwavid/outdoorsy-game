"""Chopping animation: 4 frames x 4 directions, 48x60 per frame (wider/taller than walking so the axe fits).
Run:  python3 gen_chop.py <outdir>      (needs gen.py / gen2.py next to it)"""
import sys, math
from PIL import Image
import gen
from gen import RAMPS
OW, OH, OX, OY = 48, 60, 6, 8          # new frame size, and where the old 36x52 frame sits inside it
import gen2                              # builds standing frames at 36x52
from gen2 import front, back, side, plaid, light, hx

gen.RAMPS['haft'] = ['#7a5630', '#a97c45', '#cfa264', '#e6c488']   # lighter ash-wood handle
ARM_PARTS = ('arm', 'hand')

def line(a, b):
    (x0, y0), (x1, y1) = a, b
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    return [(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)) for i in range(n + 1)]

def base(fn, lean=(0, 0)):
    c0 = fn(0)                                              # standing pose, built at the old size
    gen.W, gen.H = OW, OH
    if fn is side:                                           # the near arm hid part of the torso: put it back
        tx0, tx1, ty0, ty1 = 14, 22, 24, 33
        cx, cy, rx, ry = (tx0 + tx1 + 1) / 2, (ty0 + ty1 + 1) / 2, (tx1 - tx0 + 1) / 2, (ty1 - ty0 + 1) / 2
        for y in range(ty0, ty1):
            for x in range(tx0, tx1):
                if (x, y) not in c0.px or c0.px[(x, y)][2] in ARM_PARTS:
                    c0.put(x, y, plaid(1)(x, y), light(x, y, cx, cy, rx, ry, -0.45, 0.85), 'torso')
    c = gen.Canvas()
    for (x, y), (r, t, part) in c0.px.items():
        if part in ARM_PARTS: continue
        c.put(x + OX + lean[0], y + OY + lean[1], r, t, part)
    # lean only the upper body: legs/boots stay planted
    for (x, y), (r, t, part) in c0.px.items():
        if part in ('legs', 'boots'): c.put(x + OX, y + OY, r, t, part)
    return c

HEAD = ('face', 'hair', 'beard', 'eye', 'brow', 'nose', 'mouth', 'blush', 'ear', 'neck')
def put_under(c, x, y, r, t, part):
    old = c.px.get((x, y))
    if old and old[2] in HEAD: return                      # raised arms pass behind the head so the face stays readable
    c.put(x, y, r, t, part)

def arm(c, sh, hand, far=False, sleeve=0.55):
    """a bent-free arm from shoulder to hand: plaid sleeve, then bare forearm (rolled sleeve), then fist"""
    pts = line(sh, hand); n = len(pts)
    pl = plaid(0)
    for i, (x, y) in enumerate(pts):
        f = i / max(1, n - 1)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if abs(dx) + abs(dy) == 2 and f < 0.5: continue          # round the stamp
                px, py = x + dx, y + dy
                if f < sleeve:  ramp, part = pl(px, py), 'arm'
                else:           ramp, part = 'skin', 'hand' if f > 0.85 else 'arm'
                t = light(px, py, x, y, 2, 2, -0.9 if far else 0.0, 0.9)
                if far: t = min(t, 2)
                put_under(c, px, py, ramp, max(1, t), part)

def axe(c, hand, end, side=1):
    """handle from the hands to `end`; the head sits at the end, edge perpendicular to the handle on the `side` of x"""
    dx, dy = end[0] - hand[0], end[1] - hand[1]; L = math.hypot(dx, dy) or 1; dx, dy = dx / L, dy / L
    bx, by = (-dy, dx) if (-dy) * side >= 0 else (dy, -dx)
    horiz = abs(dx) > abs(dy)
    for (x, y) in line((round(hand[0] - dx * 2), round(hand[1] - dy * 2)), end):
        put_under(c, x, y, 'haft', 2, 'axe')
        put_under(c, x, y + 1, 'haft', 0, 'axe') if horiz else put_under(c, x + 1, y, 'haft', 0, 'axe')
    ex, ey = end
    # head in local coords: a runs along the handle, b runs toward the cutting edge (negative b = the flat poll at the back)
    def px(a, b, tone): c.put(round(ex + dx * a + bx * b), round(ey + dy * a + by * b), 'metal', tone, 'axe')
    cells = {}
    for b2 in range(-4, 14):                                      # half-pixel steps so rotated shapes have no holes
        b = b2 / 2
        if b <= 0:   lo, hi, tone = -1, 1, 1
        elif b <= 2: lo, hi, tone = -1.5, 1, 2
        else:        k = (b - 2) * 0.55; lo, hi, tone = -1.5 - k, 1 + k, 2
        if b >= 6: tone = 3
        a2 = int(lo * 2)
        while a2 <= hi * 2:
            a = a2 / 2; t = tone
            if a2 == int(lo * 2) and 0 < b < 6: t = min(3, t + 1)
            if a2 + 1 > hi * 2 and b > 0: t = max(1, t - 1)
            cells[(round(ex + dx * a + bx * b), round(ey + dy * a + by * b))] = t
            a2 += 1
    for (x, y), t in cells.items(): c.put(x, y, 'metal', t, 'axe')
    for a in (-1, 0): px(a, 0, 3)                                 # highlight where the handle enters the eye

def finish(c): return gen.render(c, sy=gen2.SHADOW_Y + OY)

# --------------------------------------------------------------------------- side (facing right)
SIDE = [
    dict(h=(24, 22), e=(17, 6),  l=(-1, 0)),   # 0 wind-up: axe up behind the head
    dict(h=(28, 22), e=(37, 10), l=(0, 0)),    # 1 swing: coming over the top
    dict(h=(28, 35), e=(36, 28), l=(2, 1)),    # 2 impact: hands low, head forward, body committed
    dict(h=(27, 31), e=(34, 22), l=(1, 0)),    # 3 recover
]
def side_frame(i):
    s = SIDE[i]; c = base(side, s['l'])
    sh = (22 + s['l'][0], 34 + s['l'][1]); h = s['h']; e = s['e']
    arm(c, (sh[0] + 3, sh[1]), (h[0] - 2, h[1] + 1), far=True)
    axe(c, h, e, 1)
    arm(c, sh, h)
    return finish(c)

# Facing the camera / facing away the axe swings in the plane toward (or away from) the viewer, so the head is seen
# edge-on as a narrow block at the end of the handle, never as a sideways blade.
def axe_ahead(c, hand, end, under_head=False):
    dx, dy = end[0] - hand[0], end[1] - hand[1]; L = math.hypot(dx, dy) or 1; dx, dy = dx / L, dy / L
    put = put_under if under_head else (lambda c, x, y, r, t, p: c.put(x, y, r, t, p))
    for (x, y) in line(hand, end):
        put(c, x, y, 'haft', 2, 'axe'); put(c, x + 1, y, 'haft', 0, 'axe')
    ex, ey = end
    for a in range(-5, 2):                                      # head, seen edge-on: narrow poll, flaring bit
        half = 1 if a <= -2 else 2
        for w in range(-half, half + 1):
            x = round(ex + dx * a - dy * w); y = round(ey + dy * a + dx * w)
            tone = 3 if w < 0 else (2 if w == 0 else 1)
            if a >= 0: tone = 3 if w <= 0 else 2                 # bright cutting edge faces the tree
            if a == -5: tone = 1                                 # poll cap
            put(c, x, y, 'metal', tone, 'axe')

FRONT = [   # facing the camera: the axe is in front of him, so it is drawn over the body, held out to his right side
    dict(h=(33, 29), e=(34, 8),  l=(0, 0)),     # wind-up: axe raised beside the head
    dict(h=(32, 31), e=(33, 16), l=(0, 0)),     # swing: coming down toward the viewer
    dict(h=(25, 38), e=(25, 47), l=(0, 1)),     # impact: pointing at the viewer, low
    dict(h=(31, 33), e=(33, 20), l=(0, 0)),     # recover: coming back up
]
def front_frame(i):
    s = FRONT[i]; c = base(front, s['l']); h = s['h']; e = s['e']; ly = s['l'][1]
    arm(c, (OX + 11, OY + 26 + ly), (h[0] - 2, h[1] + 3), far=True)
    axe_ahead(c, h, e)
    arm(c, (OX + 24, OY + 26 + ly), h)
    return finish(c)

BACK = [
    dict(h=(27, 30), e=(27, 5),  l=(0, 0)),
    dict(h=(27, 30), e=(27, 8),  l=(0, 0)),
    dict(h=(25, 36), e=None,     l=(0, -1)),    # impact: axe is out in front of him, hidden by his body
    dict(h=(28, 32), e=(28, 8), l=(0, 0)),
]
def back_frame(i):
    s = BACK[i]; c = base(back, s['l']); h = s['h']; e = s['e']; ly = s['l'][1]
    arm(c, (OX + 11, OY + 26 + ly), (h[0] - 2, h[1] + 1), far=True)
    if e: axe_ahead(c, h, e, under_head=True)
    arm(c, (OX + 24, OY + 26 + ly), h)
    return finish(c)

if __name__ == '__main__':
    out = sys.argv[1]
    frames = {'down': [front_frame(i) for i in range(4)], 'up': [back_frame(i) for i in range(4)],
              'right': [side_frame(i) for i in range(4)]}
    frames['left'] = [im.transpose(Image.FLIP_LEFT_RIGHT) for im in frames['right']]
    order = ['down', 'left', 'right', 'up']
    sheet = Image.new('RGBA', (OW * 4, OH * 4), (0, 0, 0, 0))
    for r, d in enumerate(order):
        for f in range(4): sheet.alpha_composite(frames[d][f], (f * OW, r * OH))
    sheet.save(f'{out}/chop_sheet_1x.png')
    S = 5; prev = Image.new('RGBA', (OW * S * 4 + 50, OH * S * 4 + 50), (90, 140, 70, 255))
    for r, d in enumerate(order):
        for f in range(4):
            prev.alpha_composite(frames[d][f].resize((OW * S, OH * S), Image.NEAREST), (10 + f * (OW * S + 10), 10 + r * (OH * S + 10)))
    prev.save(f'{out}/chop_preview.png'); print('ok')
