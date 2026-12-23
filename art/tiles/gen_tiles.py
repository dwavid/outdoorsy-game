"""Generates the world art (ground tiles + objects) for the game.

Run from anywhere:  python3 art/tiles/gen_tiles.py
Writes game/assets/tiles.png, objects.png and world.json.

Style rules (matching the character): top-left light, 4-6 tone ramps per material,
flat hard-edged tone bands, leaf tufts for foliage, periodic noise so tiles repeat seamlessly, and selective
darkening instead of flat black outlines.
"""
import json, math, os, random
from PIL import Image

T = 32
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets'))
os.makedirs(OUT, exist_ok=True)

def hx(c): return tuple(int(c[i:i+2], 16) for i in (1, 3, 5))

RAMPS = {
    'grass': ['#2a5a2c', '#3a7634', '#4d9140', '#69ad4d', '#8cc965'],
    'dirt':  ['#503620', '#6f4e2e', '#926a3e', '#b58b57', '#d3ae78'],
    'water': ['#1b476b', '#2a6a94', '#3b87b0', '#68b2cf', '#c6edf3'],
    'bank':  ['#5d4c32', '#7f6b43', '#a28c5a', '#c4ae78', '#e0cf9a'],
    'leaf':  ['#183a1e', '#25552a', '#37742f', '#51963b', '#7bbd4f'],
    'pine':  ['#102f20', '#1a4a2b', '#2a6636', '#3f8744', '#62ab57'],
    'bark':  ['#27170e', '#43291a', '#63402a', '#855a3a', '#a57a52'],
    'stone': ['#2c3136', '#4a5157', '#737b83', '#9fa7ae', '#cdd3d8'],
    'dead':  ['#2a231e', '#4a4038', '#6f6356', '#968978', '#bdb09b'],
    'canvas': ['#5e4a2a', '#9a7b3f', '#cfae60', '#e8d08e', '#f7ebc2'],
    'orange': ['#7a2e0c', '#b8481a', '#d9611d', '#f58c3c', '#ffb36b'],
    # six-tone ramps for trees and plants: hue shifts from blue-black shadow to yellow sunlight
    'foliage': ['#06210f', '#0c3a1c', '#17592a', '#2a7d30', '#5ea336', '#a4c746'],
    'needles': ['#051a16', '#0a2e24', '#12452e', '#1f6137', '#3b8440', '#7cae4c'],
    'fall':    ['#2a0d0a', '#54190e', '#8a3212', '#bd5a18', '#e48a24', '#f8c249'],
    'trunk':   ['#1c0c0c', '#35191a', '#59312a', '#7f4e32', '#a8714a', '#c99763'],
}
RGB = {k: [hx(c) for c in v] for k, v in RAMPS.items()}
BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
def bayer(x, y): return 0.0   # dithering off: flat, clean tone bands

class PNoise:
    """periodic value noise on a T x T tile (wraps seamlessly)."""
    def __init__(self, seed, freq):
        r = random.Random(seed)
        self.f = freq
        self.g = [[r.random() for _ in range(freq)] for _ in range(freq)]
    def __call__(self, x, y):
        f = self.f
        u = x / T * f; v = y / T * f
        x0 = int(math.floor(u)) % f; y0 = int(math.floor(v)) % f
        x1 = (x0 + 1) % f; y1 = (y0 + 1) % f
        fx = u - math.floor(u); fy = v - math.floor(v)
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
        a = self.g[y0][x0] * (1 - fx) + self.g[y0][x1] * fx
        b = self.g[y1][x0] * (1 - fx) + self.g[y1][x1] * fx
        return a * (1 - fy) + b * fy

def new(w, h): return Image.new('RGBA', (w, h), (0, 0, 0, 0))
def put(px, x, y, ramp, tone, a=255):
    tone = max(0, min(len(RGB[ramp]) - 1, int(tone)))
    px[x, y] = RGB[ramp][tone] + (a,)

# ------------------------------------------------------------------ ground tiles
def grass_tile(seed):
    img = new(T, T); px = img.load()
    for y in range(T):
        for x in range(T): put(px, x, y, 'grass', 2)
    r = random.Random(seed * 31 + 5)
    for _ in range(7):                       # small tufts: a light blade with a dark base
        x, y = r.randrange(T), r.randrange(T)
        put(px, x % T, y % T, 'grass', 1); put(px, (x + 2) % T, y % T, 'grass', 1)
        put(px, (x + 1) % T, y % T, 'grass', 1)
        put(px, (x + 1) % T, (y - 1) % T, 'grass', 3); put(px, x % T, (y - 1) % T, 'grass', 3)
    return img

def dirt_tile(seed):
    img = new(T, T); px = img.load()
    for y in range(T):
        for x in range(T): put(px, x, y, 'dirt', 2)
    r = random.Random(seed * 17 + 1)
    for _ in range(4):                       # a few pebbles with a lit top and a shadow
        x, y = r.randrange(T), r.randrange(T)
        put(px, x % T, y % T, 'dirt', 3); put(px, (x + 1) % T, y % T, 'dirt', 3)
        put(px, x % T, (y + 1) % T, 'dirt', 1); put(px, (x + 1) % T, (y + 1) % T, 'dirt', 1)
    for _ in range(3):
        put(px, r.randrange(T), r.randrange(T), 'dirt', 1)
    return img

def water_tile(frame):
    img = new(T, T); px = img.load()
    for y in range(T):
        for x in range(T): put(px, x, y, 'water', 2)
    r = random.Random(41)
    for i in range(6):                          # simple wave marks that drift between frames
        x, y, ln = r.randrange(T), r.randrange(T), r.choice([3, 4])
        x = (x + frame * 2) % T
        for k in range(ln): put(px, (x + k) % T, y, 'water', 3)
        put(px, (x + 1) % T, (y + 1) % T, 'water', 1)
    return img

# ------------------------------------------------------------------ autotiling
N, E, S, W = 1, 2, 4, 8
NE, SE, SW, NW = 16, 32, 64, 128
def canon(mask):
    k = mask & 15
    if not (mask & N) and not (mask & E) and mask & NE: k |= NE
    if not (mask & S) and not (mask & E) and mask & SE: k |= SE
    if not (mask & S) and not (mask & W) and mask & SW: k |= SW
    if not (mask & N) and not (mask & W) and mask & NW: k |= NW
    return k

def edge_t(pos, base, amp):
    return base + round(amp * math.sin(2 * math.pi * 2 * pos / T + 0.7) + amp * 0.6 * math.sin(2 * math.pi * 5 * pos / T + 2.1))

def margins(key, base, amp):
    """per-pixel 'm' = how far inside/outside the edge band (m<0: border, m==0: rim)."""
    out = {}
    for y in range(T):
        for x in range(T):
            m = 99
            if key & N: m = min(m, y - edge_t(x, base, amp))
            if key & S: m = min(m, (T - 1 - y) - edge_t(x, base, amp))
            if key & W: m = min(m, x - edge_t(y, base, amp))
            if key & E: m = min(m, (T - 1 - x) - edge_t(y, base, amp))
            tc = base + 1
            if key & NE: m = min(m, math.hypot(T - 1 - x, y) - tc)
            if key & SE: m = min(m, math.hypot(T - 1 - x, T - 1 - y) - tc)
            if key & SW: m = min(m, math.hypot(x, T - 1 - y) - tc)
            if key & NW: m = min(m, math.hypot(x, y) - tc)
            # rounded convex corners where two edges meet
            R = 7; c0 = base + R; c1 = T - 1 - (base + R)
            if (key & N) and (key & W) and x < c0 and y < c0: m = min(m, R - math.hypot(x - c0, y - c0))
            if (key & N) and (key & E) and x > c1 and y < c0: m = min(m, R - math.hypot(x - c1, y - c0))
            if (key & S) and (key & W) and x < c0 and y > c1: m = min(m, R - math.hypot(x - c0, y - c1))
            if (key & S) and (key & E) and x > c1 and y > c1: m = min(m, R - math.hypot(x - c1, y - c1))
            out[(x, y)] = m
    return out

def path_variant(key, base_img):
    img = base_img.copy(); px = img.load()
    if key == 0: return img
    mg = margins(key, 3, 0.55)
    for (x, y), m in mg.items():
        if m < 0: px[x, y] = (0, 0, 0, 0)    # grass shows through from the tile below
        elif m < 1: put(px, x, y, 'dirt', 1)  # dark lip of the path
    return img

def water_variant(key, base_img, frame):
    img = base_img.copy(); px = img.load()
    if key == 0: return img
    mg = margins(key, 4, 0.6)
    for (x, y), m in mg.items():
        if m < 0:
            depth = -m
            if depth >= 3:   put(px, x, y, 'bank', 1)      # outer sand edge
            elif depth == 2: put(px, x, y, 'bank', 2)
            else:            put(px, x, y, 'bank', 3)
        elif m < 1: put(px, x, y, 'water', 4)           # clean foam line
        elif m < 2: put(px, x, y, 'water', 3)
    return img

def build_tiles():
    cells = []          # list of Images, 32x32 each
    names = {}
    def add(name, im): names[name] = len(cells); cells.append(im)
    grass = [grass_tile(s) for s in (1, 2, 3, 4)]
    for i, g in enumerate(grass): add(f'grass{i}', g)
    dirt = [dirt_tile(s) for s in (1, 2, 3, 4)]
    for i, d in enumerate(dirt): add(f'dirt{i}', d)
    keys = sorted({canon(m) for m in range(256)})
    wbase = [water_tile(0), water_tile(1)]
    water_idx = {}; path_idx = {}
    for f in (0, 1):
        for k in keys:
            water_idx.setdefault(str(k), []).append(len(cells))
            add(f'water{f}_{k}', water_variant(k, wbase[f], f))
    for k in keys:
        path_idx[str(k)] = []
        for di, d in enumerate(dirt):
            path_idx[str(k)].append(len(cells))
            add(f'path{di}_{k}', path_variant(k, d))
    cols = 16
    rows = (len(cells) + cols - 1) // cols
    atlas = new(cols * T, rows * T)
    for i, c in enumerate(cells):
        atlas.alpha_composite(c, ((i % cols) * T, (i // cols) * T))
    atlas.save(os.path.join(OUT, 'tiles.png'))
    return dict(cols=cols, tile=T, grass=[names[f'grass{i}'] for i in range(4)],
                dirt=[names[f'dirt{i}'] for i in range(4)], water=water_idx, path=path_idx)

# ------------------------------------------------------------------ objects
def light(x, y, cx, cy, rx, ry, bias=0.0, k=1.0):
    dx = (x - cx) / max(rx, 0.5); dy = (y - cy) / max(ry, 0.5)
    return 2.3 - (dx * 0.8 + dy * 1.0) * 1.35 * k + bias

def clump(px, w, h, cx, cy, r, ramp, bias, seed, ry=None):
    ry = ry or r
    rr = random.Random(seed)
    for y in range(max(0, int(cy - ry - 1)), min(h, int(cy + ry + 2))):
        for x in range(max(0, int(cx - r - 1)), min(w, int(cx + r + 2))):
            d = ((x + 0.5 - cx) / r) ** 2 + ((y + 0.5 - cy) / ry) ** 2
            if d > 1: continue
            v = light(x, y, cx, cy, r, ry, bias) + bayer(x, y) * 0.8
            if d > 0.72 and (x + 0.5 - cx) + (y + 0.5 - cy) > 0: v -= 1.0       # shaded lower rim
            put(px, x, y, ramp, math.floor(v + 0.5))

def outline(img, strength=0.3, tint=(10, 14, 12)):
    px = img.load(); w, h = img.size
    add = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0: continue
            best = None
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 255:
                    c = px[nx, ny]
                    d = tuple(int(c[i] * strength + tint[i] * 0.9) for i in range(3))
                    if best is None or sum(d) < sum(best): best = d
            if best: add.append((x, y, best))
    for x, y, c in add: px[x, y] = c + (255,)

def shadow(img, cx, cy, rx, ry, alpha=80):
    px = img.load()
    for y in range(int(cy - ry - 1), int(cy + ry + 2)):
        for x in range(int(cx - rx - 1), int(cx + rx + 2)):
            if 0 <= x < img.width and 0 <= y < img.height:
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 and px[x, y][3] == 0:
                    px[x, y] = (8, 24, 12, alpha)

def trunk(px, x0, x1, y0, y1, flare=4, seed=0):
    """Ridged bark lit from the left, shaded under the canopy, with roots splaying at the foot."""
    r = random.Random(seed * 13 + 7)
    grain = {x: r.choice([-0.9, 0.0, 0.0, 0.8]) for x in range(x0 - flare - 3, x1 + flare + 4)}
    for y in range(y0, y1 + 1):
        fl = max(0, y - (y1 - flare))
        for x in range(x0 - fl, x1 + fl + 1):
            if y == y1 and fl and (x - x0 + 1) % 4 == 0: continue          # gaps between the roots
            u = (x - (x0 - fl)) / max(1, (x1 + fl) - (x0 - fl))
            v = 4.2 - u * 3.4 + grain[x] * (1 if (y + x * 5) % 11 > 2 else -0.4)
            if u < 0.1: v -= 1.2
            put(px, x, y, 'trunk', math.floor(v + 0.5))

def leaf_clump(px, w, h, cx, cy, r, ramp, level, rnd):
    """One scalloped tuft of leaves: sunlit cap, mid body, dark underside."""
    ph = rnd.random() * 6.28
    for y in range(int(cy - r - 2), int(cy + r + 3)):
        for x in range(int(cx - r - 2), int(cx + r + 3)):
            if not (0 <= x < w and 0 <= y < h): continue
            dx, dy = x + 0.5 - cx, (y + 0.5 - cy) * 1.15
            a = math.atan2(dy, dx)
            rr = r * (1 + 0.16 * math.sin(a * 6 + ph) + 0.08 * math.sin(a * 11 - ph))
            d = math.hypot(dx, dy)
            if d > rr: continue
            lit = -(dx * 0.5 + dy) / r                      # +1 toward the light, -1 underneath
            v = level
            if lit > 0.35 + 0.12 * math.sin(x * 2.1 + ph): v += 1
            elif lit < -0.45 + 0.12 * math.sin(x * 1.7 - ph): v -= 1
            if d > rr - 1.3 and lit < -0.55: v -= 1
            put(px, x, y, ramp, max(0, v))

def canopy(px, w, h, blobs, ramp, seed, size=5.0, step=5.0):
    """Fill the union of (cx, cy, r) blobs with overlapping leaf tufts, lit as one big rounded mass."""
    rnd = random.Random(seed)
    x0 = min(c - r for c, _, r in blobs); x1 = max(c + r for c, _, r in blobs)
    y0 = min(c - r for _, c, r in blobs); y1 = max(c + r for _, c, r in blobs)
    def level(x, y):
        u = (x - x0) / max(1, x1 - x0); v = (y - y0) / max(1, y1 - y0)
        lobe = 0.0                                       # each lobe is lit as its own ball: bright crown, shaded belly
        inside = [b for b in blobs if math.hypot(x - b[0], y - b[1]) <= b[2]]
        if inside:
            cx, cy, r = max(inside, key=lambda b: b[1])
            lobe = -((x - cx) * 0.5 + (y - cy)) / r
        return max(1, min(4, int(math.floor(3.9 - v * 2.6 - abs(u - 0.4) * 0.8 + lobe * 1.25))))
    for cx, cy, r in blobs:                              # dark heart, so gaps between tufts read as depth
        for y in range(h):
            for x in range(w):
                if math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r - 1.5: put(px, x, y, ramp, max(0, level(x, y) - 1))
    spots = []
    y = y0 + size * 0.6; row = 0
    while y < y1:
        x = x0 + size * 0.6 + (row % 2) * step / 2
        while x < x1:
            qx, qy = x + rnd.uniform(-1.3, 1.3), y + rnd.uniform(-1.3, 1.3)
            if any(math.hypot(qx - cx, qy - cy) <= r - size * 0.45 for cx, cy, r in blobs): spots.append((qx, qy))
            x += step
        y += step * 0.75; row += 1
    for qx, qy in sorted(spots, key=lambda p: p[1] + rnd.uniform(-1.5, 1.5)):
        leaf_clump(px, w, h, qx, qy, size * rnd.uniform(0.85, 1.15), ramp, level(qx, qy), rnd)

OAK_LAYOUTS = [
    [(32, 33, 22, -0.8), (15, 40, 13, -0.5), (49, 40, 13, -0.5), (23, 24, 15, -0.1), (42, 24, 15, -0.2), (32, 41, 15, 0.0), (31, 17, 13, 0.3), (18, 35, 10, 0.2), (46, 33, 9, 0.0)],
    [(32, 38, 23, -0.8), (13, 46, 12, -0.5), (51, 46, 12, -0.5), (21, 30, 14, -0.1), (44, 30, 14, -0.2), (32, 24, 13, 0.2), (32, 44, 14, 0.0)],
    [(32, 29, 17, -0.8), (20, 38, 11, -0.5), (44, 38, 11, -0.5), (32, 20, 12, 0.1), (26, 33, 12, 0.0), (39, 33, 11, 0.0)],
]
def oak(seed=1, layout=0, ramp='foliage'):
    w, h = 64, 96
    img = new(w, h); px = img.load()
    top = 54 if layout != 2 else 42
    trunk(px, 27, 36, top - 8, 88, 5, seed)
    stroke(px, w, h, [(31, top + 12, 4), (23, top - 2, 3)], 'trunk'); stroke(px, w, h, [(33, top + 9, 3), (42, top - 3, 2)], 'trunk')
    leaves = new(w, h)
    canopy(leaves.load(), w, h, [(cx, cy, r) for cx, cy, r, _ in OAK_LAYOUTS[layout]], ramp, seed)
    lp = leaves.load()
    for x in range(w):                                    # the canopy throws its shadow down the trunk
        low = max((y for y in range(h) if lp[x, y][3]), default=None)
        if low is None: continue
        for y in range(low + 1, min(h, low + 6)):
            c = px[x, y]
            if c[3]: px[x, y] = tuple(int(v * 0.6) for v in c[:3]) + (255,)
    img.alpha_composite(leaves)
    outline(img, 0.45, (4, 14, 8))
    shadow(img, 32, 89, 23, 5, 70)
    return img, (32, 88)

def pine(seed=2, tiers=None):
    w, h = 48, 100
    img = new(w, h); px = img.load()
    cx = 24
    tiers = tiers or [(4, 28, 8), (16, 43, 12), (29, 58, 15), (43, 73, 19), (57, 88, 22)]
    trunk(px, 21, 26, min(84, tiers[-1][1] - 8), 94, 3, seed)   # trunk always reaches up under the lowest tier
    rnd = random.Random(seed)
    n = len(tiers)
    for ti in range(n - 1, -1, -1):                              # bottom tier first, each one above overlaps it
        ya, yb, hw = tiers[ti]
        tier = new(w, h); tp = tier.load()
        count = max(3, int(hw / 3.2) | 1)
        boughs = []
        for k in range(count):
            f = k / (count - 1) * 2 - 1                          # -1 left edge .. +1 right edge
            tip_x = cx + f * (hw - 2) + rnd.uniform(-1, 1)
            tip_y = yb - 6 * f * f + rnd.uniform(-2, 2) + (1 - abs(f)) * 1
            boughs.append((abs(f), f, tip_x, tip_y))
        for _, f, tx, ty in sorted(boughs, reverse=True):        # outer boughs behind, centre ones in front
            sx, sy = cx + f * 2, ya + abs(f) * (ty - ya) * 0.35
            length = max(1, ty - sy)
            for y in range(int(sy), int(ty) + 1):
                t = min(1.0, max(0.0, (y - sy) / length))
                mid = sx + (tx - sx) * t ** 1.15
                half = 0.6 + min(4.6, hw * 0.3) * math.sin(math.pi * min(1, t * 0.8 + 0.04))
                for x in range(int(mid - half - 1), int(mid + half + 2)):
                    e = (x + 0.5 - mid) / half
                    if abs(e) > 1 or not (0 <= x < w): continue
                    if t > 0.72 and (x + y // 2) % 3 == 0 and abs(e) > 0.3: continue        # ragged needle tips
                    v = 3.0 - e * 0.7 - f * 0.55
                    if t > 0.78: v -= 1.6                        # underside of the bough
                    elif 0.45 < t and e < -0.05: v += 1            # sunlit ridge
                    elif t < 0.25: v -= 1                        # tucked under the tier above
                    if (x * 3 + y * 5) % 7 == 0: v -= 1          # needle texture
                    put(tp, x, y, 'needles', math.floor(v + 0.5))
        outline(tier, 0.45, (3, 14, 12))
        img.alpha_composite(tier)
    outline(img, 0.45, (3, 14, 12))
    shadow(img, 24, 95, 17, 4, 70)
    return img, (24, 94)

def bush(berries=False, seed=3):
    w, h = 36, 28
    img = new(w, h); px = img.load()
    canopy(px, w, h, [(10, 17, 8.5), (25, 16, 9.5), (17, 12, 10)], 'foliage', seed, size=3.8, step=3.8)
    if berries:
        for (x, y) in [(9, 16), (14, 8), (21, 13), (26, 18), (18, 18), (12, 20)]:
            put(px, x, y, 'foliage', 1)
            px[x, y] = (196, 40, 52, 255); px[x + 1, y] = (150, 24, 44, 255)
            px[x, y - 1] = (240, 120, 120, 255)
    outline(img, 0.45, (4, 14, 8))
    shadow(img, 18, 25, 16, 3, 70)
    return img, (18, 24)

def rock(seed=4):
    w, h = 36, 26
    img = new(w, h); px = img.load()
    for (cx, cy, rx, ry, b) in [(17, 17, 15, 8.5, -0.4), (24, 12, 9, 8, 0.1), (11, 14, 8, 7, 0.0)]:
        for y in range(h):
            for x in range(w):
                d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
                if d > 1: continue
                v = light(x, y, cx, cy, rx, ry, b) + bayer(x, y) * 0.7
                if d > 0.7 and (x - cx) + (y - cy) > 0: v -= 0.8
                put(px, x, y, 'stone', math.floor(v + 0.5))
    for (x, y) in [(20, 11), (21, 12), (22, 13), (23, 14), (13, 16), (14, 17)]:     # cracks
        put(px, x, y, 'stone', 0)
    for (x, y) in [(8, 11), (9, 10), (10, 10), (11, 11), (9, 11), (10, 11), (14, 8), (15, 8), (14, 9), (26, 8), (27, 8)]:  # moss
        if px[x, y][3]: put(px, x, y, 'leaf', 2 + (1 if (x + y) % 2 else 0))
    outline(img, 0.3, (10, 12, 14))
    shadow(img, 18, 23, 16, 3, 70)
    return img, (18, 22)

def stump(seed=5):
    w, h = 24, 22
    img = new(w, h); px = img.load()
    for y in range(8, 20):
        for x in range(4, 20):
            u = (x - 4) / 15
            put(px, x, y, 'bark', math.floor(3.0 - u * 2.8 + bayer(x, y) * 0.6 - (0.9 if (x * 3 + y) % 5 == 0 else 0)))
    for y in range(4, 12):                                      # cut top with rings
        for x in range(3, 21):
            d = ((x + 0.5 - 12) / 9) ** 2 + ((y + 0.5 - 8) / 4) ** 2
            if d <= 1:
                ring = int(math.sqrt(d) * 5)
                put(px, x, y, 'dirt', 4 if ring % 2 == 0 else 3)
    outline(img, 0.3, (20, 10, 6))
    shadow(img, 12, 20, 11, 3, 70)
    return img, (12, 19)

def flower(kind):
    img = new(12, 10); px = img.load()
    cols = {'white': ((246, 242, 232), (255, 210, 70)), 'yellow': ((255, 214, 64), (226, 150, 40)),
            'pink': ((236, 122, 160), (255, 226, 120)), 'blue': ((120, 150, 232), (250, 230, 130))}
    pet, cen = cols[kind]
    for (cx, cy) in [(3, 4), (8, 3), (6, 7)]:
        px[cx, cy + 2] = RGB['grass'][1] + (255,)
        px[cx, cy + 1] = RGB['grass'][2] + (255,)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            px[cx + dx, cy + dy] = pet + (255,)
        px[cx, cy] = cen + (255,)
    return img, (6, 9)

def mushroom():
    img = new(10, 9); px = img.load()
    for y in range(5, 9):
        for x in (4, 5): px[x, y] = (228, 214, 188, 255) if x == 4 else (190, 174, 150, 255)
    for y in range(1, 6):
        for x in range(1, 9):
            d = ((x + 0.5 - 5) / 4.2) ** 2 + ((y + 0.5 - 5) / 4.2) ** 2
            if d <= 1 and y <= 5: px[x, y] = (214, 52, 52, 255) if (x + y) % 5 else (168, 34, 44, 255)
    for (x, y) in [(3, 2), (6, 3), (5, 1)]: px[x, y] = (250, 240, 226, 255)
    outline(img, 0.3, (30, 6, 8))
    return img, (5, 8)

def campfire(frame):
    w, h = 40, 44
    img = new(w, h); px = img.load()
    cx = 20
    lit = frame is not None
    # stones ring
    stones = []
    for i in range(10):
        a = i / 10 * 2 * math.pi
        stones.append((cx + math.cos(a) * 13, 32 + math.sin(a) * 5.5))
    stones.sort(key=lambda s: s[1])
    def stone(sx, sy):
        for y in range(int(sy - 3), int(sy + 3)):
            for x in range(int(sx - 4), int(sx + 4)):
                d = ((x + 0.5 - sx) / 4) ** 2 + ((y + 0.5 - sy) / 3) ** 2
                if d <= 1: put(px, x, y, 'stone', math.floor(light(x, y, sx, sy, 4, 3, -0.2) + bayer(x, y) * 0.6))
    for (sx, sy) in stones:
        if sy < 32: stone(sx, sy)
    # ash / embers bed
    for y in range(28, 36):
        for x in range(cx - 10, cx + 11):
            d = ((x + 0.5 - cx) / 10) ** 2 + ((y + 0.5 - 32) / 4) ** 2
            if d <= 1: px[x, y] = (40, 28, 24, 255) if (not lit or (x + y) % 3) else (86, 40, 24, 255)
    # crossed logs
    def log(x0, y0, x1, y1):
        n = 28
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n; y = y0 + (y1 - y0) * i / n
            for t in range(-2, 3):
                put(px, int(round(x)), int(round(y)) + t, 'bark', 3 - abs(t) * 0.9 + (0.4 if t < 0 else 0))
    log(cx - 11, 35, cx + 9, 28); log(cx + 11, 35, cx - 9, 28)
    # flame
    sway = [0, 1, 0, -1][frame or 0]; ht = [15, 18, 16, 19][frame or 0]
    for y in (range(32 - ht, 33) if lit else []):
        t = (32 - y) / ht
        half = 6.5 * (1 - t) ** 0.7 + 0.3
        for x in range(cx - 8, cx + 9):
            xx = x - (sway * t * 2)
            dx = abs(xx + 0.5 - cx)
            if dx > half: continue
            e = dx / max(half, 0.5)
            col = (194, 50, 28) if e > 0.78 else (240, 118, 28) if e > 0.5 or t > 0.72 else (255, 196, 70) if e > 0.22 or t > 0.45 else (255, 240, 176)
            px[x, y] = col + (255,)
    for (sx, sy) in (([(cx - 6, 14), (cx + 7, 12)], [(cx + 5, 11), (cx - 8, 16)], [(cx - 4, 10), (cx + 8, 15)], [(cx + 3, 9), (cx - 7, 12)])[frame] if lit else []):
        px[sx, sy] = (255, 200, 90, 255)
    for (sx, sy) in stones:
        if sy >= 32: stone(sx, sy)
    outline(img, 0.35, (20, 8, 6))
    shadow(img, 20, 37, 19, 5, 70)
    return img, (20, 36)


def tent():
    """Canvas A-frame tent seen from the front, door open."""
    w, h = 68, 56
    img = new(w, h); px = img.load()
    cx = 34; apex = 6; base = 46; hw = 28
    for y in range(apex, base + 1):
        t = (y - apex) / (base - apex); half = hw * t
        for x in range(int(cx - half - 1), int(cx + half + 2)):
            ex = x + 0.5 - cx
            if abs(ex) > half: continue
            tone = 3 if ex < 0 else 2
            if abs(ex) > half - 2.2: tone -= 1 if ex > 0 else 0          # shaded outer seam on the right
            if y >= base - 2: tone -= 1                                    # hem
            put(px, x, y, 'canvas', tone)
    # orange trim along the hem and the two roof edges
    for y in range(apex, base + 1):
        t = (y - apex) / (base - apex); half = hw * t
        for sx in (-1, 1):
            x = int(cx + sx * half - (1 if sx > 0 else 0))
            put(px, x, y, 'orange', 3 if sx < 0 else 2)
    for x in range(int(cx - hw + 1), int(cx + hw)):
        put(px, x, base - 1, 'orange', 3 if x < cx else 2)
    # open doorway
    d_apex = 17
    for y in range(d_apex, base - 1):
        t = (y - d_apex) / (base - 1 - d_apex); half = 11 * t + 0.5
        for x in range(int(cx - half - 1), int(cx + half + 2)):
            ex = x + 0.5 - cx
            if abs(ex) <= half:
                c = (46, 34, 24) if y < base - 8 else (58, 44, 30)
                if ex > half - 3 and y > d_apex + 6: c = (36, 26, 18)
                px[x, y] = c + (255,)
    for y in range(d_apex, base - 1):                                     # rolled-back door flaps
        t = (y - d_apex) / (base - 1 - d_apex); half = 11 * t + 0.5
        put(px, int(cx - half - 1), y, 'canvas', 4); put(px, int(cx - half - 2), y, 'canvas', 3)
        put(px, int(cx + half), y, 'canvas', 1);     put(px, int(cx + half + 1), y, 'canvas', 2)
    # ridge pole + guy lines + pegs
    for y in range(2, apex + 2): put(px, cx - 1, y, 'bark', 3); put(px, cx, y, 'bark', 2)
    for (x0, y0, x1, y1) in [(cx - 17, 30, 6, 49), (cx + 17, 30, 61, 49)]:
        n = max(abs(x1 - x0), abs(y1 - y0))
        for i in range(n + 1):
            x = round(x0 + (x1 - x0) * i / n); y = round(y0 + (y1 - y0) * i / n); put(px, x, y, 'canvas', 4)
    for sx in (5, 62):
        put(px, sx, 49, 'bark', 3); put(px, sx, 50, 'bark', 2); put(px, sx, 51, 'bark', 1)
    outline(img, 0.3, (24, 14, 6))
    shadow(img, cx, 50, 30, 5, 70)
    return img, (cx, 49)


def stroke(px, W_, H_, pts, ramp, rnd=None):
    """Draws a tapered pixel stroke through pts [(x, y, width)], lit from the left."""
    for (x0, y0, w0), (x1, y1, w1) in zip(pts, pts[1:]):
        dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy) or 1
        nx, ny = dy / L, -dx / L                                   # left-hand normal
        n = max(1, int(L * 2))
        for i in range(n + 1):
            t = i / n; cx = x0 + dx * t; cy = y0 + dy * t; wd = w0 + (w1 - w0) * t; r = wd / 2
            for y in range(int(cy - r - 1), int(cy + r + 2)):
                for x in range(int(cx - r - 1), int(cx + r + 2)):
                    qx, qy = x + 0.5 - cx, y + 0.5 - cy
                    if qx * qx + qy * qy > r * r or not (0 <= x < W_ and 0 <= y < H_): continue
                    o = (qx * nx + qy * ny) / max(r, 0.5)
                    put(px, x, y, ramp, math.floor(2.7 + o * 1.3))

def cracks(img, seed, count, ramp='dead'):
    r = random.Random(seed); px = img.load(); spots = [(x, y) for y in range(img.height) for x in range(img.width) if px[x, y][3] == 255]
    for _ in range(count):
        x, y = r.choice(spots)
        for k in range(3):
            if 0 <= y + k < img.height and px[x, y + k][3] == 255: put(px, x, y + k, ramp, 0)

def dead_tree(variant=0):
    w, h = 52, 92
    img = new(w, h); px = img.load()
    if variant == 0:
        stroke(px, w, h, [(26, 85, 13), (26, 68, 10), (27, 50, 8), (25, 32, 6), (26, 16, 3)], 'dead')
        stroke(px, w, h, [(26, 58, 4), (14, 46, 3), (8, 36, 2)], 'dead'); stroke(px, w, h, [(14, 46, 2.5), (16, 34, 2)], 'dead')
        stroke(px, w, h, [(27, 44, 4), (38, 32, 3), (44, 22, 2)], 'dead'); stroke(px, w, h, [(38, 32, 2.5), (35, 22, 2)], 'dead')
        stroke(px, w, h, [(25, 30, 3), (19, 22, 2)], 'dead')
    else:
        stroke(px, w, h, [(26, 85, 13), (25, 70, 10), (24, 54, 8), (27, 40, 6), (24, 30, 4)], 'dead')     # snapped off higher up
        stroke(px, w, h, [(24, 56, 4), (12, 50, 3), (5, 52, 2)], 'dead'); stroke(px, w, h, [(26, 46, 4), (40, 38, 3), (46, 30, 2)], 'dead')
        for (x, y) in [(22, 27), (24, 26), (27, 27), (25, 25)]: put(px, x, y, 'dead', 2)                   # jagged break
    for (x, y) in [(23, 68), (24, 69), (23, 70), (24, 71)]: put(px, x, y, 'dead', 0)                       # knot hole
    cracks(img, 3 + variant, 14)
    outline(img, 0.3, (16, 12, 10)); shadow(img, 26, 87, 17, 4, 70)
    return img, (26, 86)

def leaning(half=False, mirror=False):
    w, h = 78, 96
    img = new(w, h); px = img.load()
    stroke(px, w, h, [(22, 90, 13), (28, 74, 10), (36, 56, 8), (45, 40, 6), (52, 26, 4), (56, 14, 3)], 'dead')
    stroke(px, w, h, [(32, 64, 4), (20, 54, 3), (12, 50, 2)], 'dead')
    stroke(px, w, h, [(44, 42, 4), (58, 36, 3), (68, 32, 2)], 'dead'); stroke(px, w, h, [(52, 28, 3), (48, 16, 2)], 'dead')
    if half:                                   # a few leaves still hanging on
        for (cx, cy, r) in [(58, 30, 6), (64, 27, 5), (62, 35, 5), (68, 34, 5), (49, 17, 5), (45, 21, 5), (52, 14, 4), (14, 47, 4), (18, 51, 4)]:
            canopy(px, w, h, [(cx, cy, r + 0.5)], 'foliage', int(cx * 3 + cy), size=3.0, step=3.0)
    cracks(img, 11, 14)
    outline(img, 0.3, (16, 12, 10)); shadow(img, 24, 92, 19, 4, 70)
    anchor = (22, 91)
    if mirror:
        img = img.transpose(Image.FLIP_LEFT_RIGHT); anchor = (w - 1 - anchor[0], anchor[1])
    return img, anchor

def fallen_log():
    w, h = 80, 32
    img = new(w, h); px = img.load()
    stroke(px, w, h, [(70, 17, 11), (50, 17, 12), (30, 16, 13), (14, 16, 14)], 'dead')
    stroke(px, w, h, [(34, 12, 4), (32, 5, 3)], 'dead'); stroke(px, w, h, [(56, 12, 4), (60, 4, 3)], 'dead')
    for y in range(8, 25):                                           # cut end with rings
        for x in range(5, 17):
            d = ((x + 0.5 - 10.5) / 5.2) ** 2 + ((y + 0.5 - 16) / 8) ** 2
            if d <= 1: put(px, x, y, 'dirt', 4 if int(math.sqrt(d) * 4) % 2 == 0 else 3)
            elif d <= 1.35: put(px, x, y, 'dead', 1)
    for (x, y) in [(28, 10), (29, 10), (30, 10), (29, 11), (44, 9), (45, 9), (46, 10), (60, 10), (61, 10)]: put(px, x, y, 'leaf', 2 + (x % 2))   # moss
    cracks(img, 5, 12)
    outline(img, 0.3, (16, 12, 10)); shadow(img, 40, 28, 34, 4, 70)
    return img, (40, 27)

def fallen_log_v():
    w, h = 30, 66
    img = new(w, h); px = img.load()
    stroke(px, w, h, [(15, 12, 10), (15, 28, 12), (15, 46, 13)], 'dead')
    stroke(px, w, h, [(16, 30, 4), (24, 26, 3)], 'dead')
    for y in range(44, 58):                                          # cut end facing us
        for x in range(7, 24):
            d = ((x + 0.5 - 15) / 7.6) ** 2 + ((y + 0.5 - 51) / 5.4) ** 2
            if d <= 1: put(px, x, y, 'dirt', 4 if int(math.sqrt(d) * 4) % 2 == 0 else 3)
            elif d <= 1.35: put(px, x, y, 'dead', 1)
    for (x, y) in [(11, 12), (13, 10), (16, 11), (18, 9), (14, 8)]: put(px, x, y, 'dead', 2)
    for (x, y) in [(12, 22), (13, 22), (13, 23), (17, 34), (18, 34)]: put(px, x, y, 'leaf', 2 + (x % 2))
    cracks(img, 8, 9)
    outline(img, 0.3, (16, 12, 10)); shadow(img, 15, 58, 12, 3, 70)
    return img, (15, 57)

def chips():
    img = new(26, 12); px = img.load()
    for (x, y, w_) in [(3, 6, 5), (10, 3, 4), (14, 7, 6), (7, 8, 3), (19, 4, 4), (21, 8, 3)]:
        for k in range(w_): put(px, x + k, y, 'dirt', 4); put(px, x + k, y + 1, 'dirt', 2)
    for (x, y) in [(6, 5), (12, 6), (17, 3), (22, 6)]: put(px, x, y, 'bark', 2)
    outline(img, 0.35, (30, 20, 10))
    return img, (13, 10)

def pack_objects(items):
    """items: name -> (img, (ax, ay)); simple shelf packing into a 512px wide atlas."""
    W = 512; x = y = row = 0; placed = {}
    for name, (im, an) in items.items():
        if x + im.width > W: x = 0; y += row + 1; row = 0
        placed[name] = (x, y, im, an); x += im.width + 1; row = max(row, im.height)
    H = y + row + 1
    atlas = new(W, H); man = {}
    for name, (px_, py_, im, an) in placed.items():
        atlas.alpha_composite(im, (px_, py_))
        man[name] = dict(x=px_, y=py_, w=im.width, h=im.height, ax=an[0], ay=an[1])
    atlas.save(os.path.join(OUT, 'objects.png'))
    return man

def main():
    meta = build_tiles()
    items = {}
    items['oak'] = oak(1, 0); items['oak2'] = oak(7, 1); items['oak3'] = oak(13, 2); items['oak_fall'] = oak(5, 0, 'fall')
    items['pine'] = pine(2); items['pine2'] = pine(9, [(14, 34, 8), (26, 49, 11), (39, 64, 14), (52, 79, 17)])
    items['dead1'] = dead_tree(0); items['dead2'] = dead_tree(1)
    items['lean_dead_r'] = leaning(False, False); items['lean_dead_l'] = leaning(False, True)
    items['lean_half_r'] = leaning(True, False); items['lean_half_l'] = leaning(True, True)
    items['log_a'] = fallen_log(); items['log_v'] = fallen_log_v(); items['chips'] = chips()
    items['bush'] = bush(False, 3); items['bush_berry'] = bush(True, 5)
    items['rock'] = rock(4); items['stump'] = stump(5)
    for k in ('white', 'yellow', 'pink', 'blue'): items['flower_' + k] = flower(k)
    items['mushroom'] = mushroom()
    for f in range(4): items[f'campfire{f}'] = campfire(f)
    items['firepit'] = campfire(None)
    items['tent'] = tent()
    meta['objects'] = pack_objects(items)
    with open(os.path.join(OUT, 'world.json'), 'w') as fh: json.dump(meta, fh)
    with open(os.path.join(OUT, 'world.js'), 'w') as fh: fh.write('window.WORLD_META = ' + json.dumps(meta) + ';\n')   # also as a script so index.html works from file://
    print('tiles:', len(meta['path']), 'edge variants; objects:', len(meta['objects']))

if __name__ == '__main__':
    main()
