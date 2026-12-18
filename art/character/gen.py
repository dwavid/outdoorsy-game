import math, sys
from PIL import Image

W, H = 36, 52
RAMPS = {
 'skin':   ['#6e3f33','#a5654d','#d08c6a','#ecb28c'],
 'hair':   ['#24130b','#42250f','#64391b','#8a5429'],
 'beard':  ['#1f0f08','#391e0e','#573117','#744526'],
 'pants':  ['#0b2218','#143a28','#1f5538','#2d7050'],
 'gshirt': ['#0b2218','#143a28','#215a3b','#33794f'],
 'oshirt': ['#6a240a','#a93f14','#d9611d','#f58c3c'],
 'plaidx': ['#4a1a06','#7e2f0e','#b04b17','#d2682a'],  # orange-over-green overlap (rust)
 'boots':  ['#1a110d','#30211a','#4b3425','#684a35'],
 'tee':    ['#4d4a49','#807a76','#b3aa9f','#d9d0c2'],
 'belt':   ['#1a110d','#2e1d12','#47301c','#9a7a3a'],
 'strap':  ['#2a1a10','#45301d','#654628','#8a6338'],
 'pack':   ['#2a2a1a','#4a4a26','#6a6a36','#8c8c4a'],
 'white':  ['#9a948f','#d0c9c0','#ece6dc','#ffffff'],
 'dark':   ['#120a0a','#120a0a','#120a0a','#120a0a'],
 'roll':   ['#1f2f35','#36505a','#52737c','#7fa0a6'],
 'metal':  ['#34373d','#656a74','#a1a7b0','#dce1e7'],
}
BAYER = [[0,2],[3,1]]

def hx(c): return tuple(int(c[i:i+2],16) for i in (1,3,5))

class Canvas:
    def __init__(s):
        s.px = {}   # (x,y) -> (ramp, tone, part)
    def put(s, x, y, ramp, tone, part):
        if 0 <= x < W and 0 <= y < H:
            s.px[(x,y)] = (ramp, max(0,min(3,tone)), part)

def light(x,y,cx,cy,rx,ry,bias=0.0, strength=1.0):
    dx=(x-cx)/max(rx,0.5); dy=(y-cy)/max(ry,0.5)
    v = 1.6 - (dx*0.75 + dy*0.95)*strength + bias
    b = BAYER[y%2][x%2]/4.0 - 0.375
    return int(math.floor(v + b*0.42))

def ellipse(c, cx, cy, rx, ry, ramp, part, bias=0.0, cond=None, strength=1.0):
    for y in range(int(cy-ry-1), int(cy+ry+2)):
        for x in range(int(cx-rx-1), int(cx+rx+2)):
            if ((x+0.5-cx)/rx)**2 + ((y+0.5-cy)/ry)**2 <= 1.0:
                if cond and not cond(x,y): continue
                r = ramp(x,y) if callable(ramp) else ramp
                c.put(x,y,r,light(x,y,cx,cy,rx,ry,bias,strength),part)

def rect(c, x0,y0,x1,y1, ramp, part, bias=0.0, strength=0.8, round_=True):
    cx=(x0+x1+1)/2; cy=(y0+y1+1)/2; rx=(x1-x0+1)/2; ry=(y1-y0+1)/2
    for y in range(y0,y1+1):
        for x in range(x0,x1+1):
            if round_ and (x in (x0,x1)) and (y in (y0,y1)): continue
            r = ramp(x,y) if callable(ramp) else ramp
            c.put(x,y,r,light(x,y,cx,cy,rx,ry,bias,strength),part)

def plaid(ox, size=3):
    def f(x,y):
        vx = (x+ox) % 6 in (2,3)
        hy = y % 6 in (2,3)
        if vx and hy: return 'plaidx'
        if vx or hy: return 'gshirt'
        return 'oshirt'
    return f

def build(p):
    c = Canvas()
    cx = 18
    # ground shadow handled at render
    # ---------- legs ----------
    ly0 = p['hip']; ly1 = p['boot']-1
    lw = p['legw']; gap = p['legap']
    for side in (-1,1):
        lift = p.get('liftL',0) if side==-1 else p.get('liftR',0)
        bt_ = p['boot'] - lift
        x0 = cx - gap//2 - lw if side==-1 else cx + (gap - gap//2)
        rect(c, x0, ly0, x0+lw-1, ly1-lift, 'pants', 'legs', strength=0.9, round_=False)
        # boots
        rect(c, x0-1, bt_, x0+lw, bt_+p['bootH']-1, 'boots', 'boots', strength=0.9)
        # sole line
        for x in range(x0-1, x0+lw+1):
            c.put(x, bt_+p['bootH']-1, 'boots', 0, 'boots')
        # boot cuff / laces
        for x in range(x0, x0+lw): c.put(x, bt_, 'boots', 3 if (x+side)%2 else 2, 'boots')
        # pants fold seam highlight
        c.put(x0+1, ly0+3, 'pants', 3, 'legs'); c.put(x0+1, ly0+4, 'pants', 3, 'legs')
    # knee patches / stitching hint
    # ---------- torso ----------
    tx0 = cx - p['torsoW']//2; tx1 = tx0 + p['torsoW'] - 1
    ty0 = p['shoulder']; ty1 = p['hip']
    rect(c, tx0, ty0, tx1, ty1, plaid(0), 'torso', strength=0.85)
    # collar V of tee + button placket
    for y in range(ty0, ty0+2):
        for x in range(cx-2, cx+2): c.put(x, y, 'tee', 2 if y==ty0 else 1, 'tee')
    c.put(cx-1, ty0+2, 'tee', 1, 'tee'); c.put(cx, ty0+2, 'tee', 1, 'tee')
    for y in range(ty0+3, ty1):
        c.put(cx-1, y, 'gshirt', 1, 'placket'); c.put(cx, y, 'oshirt', 1, 'placket')
    for y in (ty0+4, ty0+7):
        if y < ty1: c.put(cx-1, y, 'white', 1, 'btn')
    # chest pocket
    py = ty0+3
    for x in range(tx1-4, tx1-1):
        c.put(x, py, 'gshirt', 1, 'pocket')
        c.put(x, py+3, 'gshirt', 1, 'pocket')
    # hem shading
    for x in range(tx0, tx1+1): c.put(x, ty1, 'oshirt', 1, 'torso')
    # belt
    for x in range(tx0, tx1+1): c.put(x, ty1+1, 'belt', 1 if x%3 else 2, 'belt')
    c.put(cx-1, ty1+1, 'belt', 3, 'belt'); c.put(cx, ty1+1, 'belt', 3, 'belt')
    # ---------- arms ----------
    aw = p['armw']
    for side in (-1,1):
        ax0 = tx0 - aw if side==-1 else tx1+1
        ax1 = ax0 + aw - 1
        ay1 = p['hand'] + (p.get('swingL',0) if side==-1 else p.get('swingR',0))
        sleeve_end = ay1-2 if not p['rolled'] else ty0+ (ay1-ty0)//2
        rect(c, ax0, ty0, ax1, sleeve_end, plaid(2 if side==1 else 1), 'arm', strength=0.9)
        # forearm
        if p['rolled']:
            rect(c, ax0, sleeve_end+1, ax1, ay1-2, 'skin', 'arm', strength=0.9, round_=False)
            for x in range(ax0, ax1+1): c.put(x, sleeve_end, 'oshirt', 1, 'arm')  # cuff roll
            for x in range(ax0, ax1+1): c.put(x, sleeve_end+1, 'oshirt', 3 if x==ax0 else 2, 'arm')
        else:
            rect(c, ax0, sleeve_end+1, ax1, ay1-2, plaid(2 if side==1 else 1), 'arm', strength=0.9, round_=False)
            for x in range(ax0, ax1+1): c.put(x, ay1-2, 'gshirt', 1, 'arm')  # cuff
        # hand
        rect(c, ax0, ay1-1, ax1, ay1, 'skin', 'hand', strength=0.9)
    # ---------- backpack straps ----------
    if p.get('pack'):
        for sx in (tx0+2, tx1-2):
            for y in range(ty0, ty1+1):
                c.put(sx, y, 'strap', 2 if (y%3) else 3, 'strap')
        # chest buckle strap
        for x in range(tx0+3, tx1-2):
            if x not in (cx-1,cx): c.put(x, ty0+5, 'strap', 1, 'strap')
        # pack sides peeking behind torso
        rect(c, tx0-2, ty0+1, tx0-1, ty0+9, 'pack', 'packside', strength=0.7)
        rect(c, tx1+1, ty0+1, tx1+2, ty0+9, 'pack', 'packside', strength=0.7)
        rect(c, tx0-2, ty0-2, tx0+1, ty0, 'roll', 'packside', strength=0.9)
        rect(c, tx1-1, ty0-2, tx1+2, ty0, 'roll', 'packside', strength=0.9)
    # ---------- neck ----------
    for x in range(cx-2, cx+2):
        c.put(x, ty0-1, 'skin', 0, 'neck')
    # ---------- head ----------
    hx_, hy_ = cx, p['headY']; rx, ry = p['hrx'], p['hry']
    ellipse(c, hx_, hy_, rx, ry, 'skin', 'face', strength=0.8)
    # ears
    for sx in (hx_-rx-1, hx_+rx):
        rect(c, sx, hy_-1, sx, hy_+2, 'skin', 'ear', strength=0.5, round_=False)
        c.put(sx, hy_, 'skin', 1, 'ear')
    # beard (lower face + jaw), leaving mouth
    bt = p['beardTop']     # y where beard starts at cheeks
    def in_head(x,y,e=0.0):
        return ((x+0.5-hx_)/(rx+e))**2 + ((y+0.5-hy_)/(ry+e))**2 <= 1.0
    for y in range(int(hy_-ry-2), int(hy_+ry+5)):
        for x in range(hx_-rx-2, hx_+rx+3):
            ex = p['beardExt']
            if not in_head(x,y,ex): continue
            # beard region: below bt, a "U" shape that rises along sides to sideburns
            side = abs(x+0.5-hx_)
            top = bt - (1 if side > rx*0.55 else 0) - (2 if side > rx*0.85 else 0)
            if y < top: continue
            if y > hy_ + ry*0.35 and not in_head(x,y,ex): continue
            # moustache zone/mouth gap
            if y == bt+p['mouthDy'] and side < 1.6:    # mouth
                c.put(x,y,'skin',0 if side<1 else 1,'mouth'); continue
            if y == bt+p['mouthDy']-1 and side < 2.4 and p['mustache']:
                c.put(x,y,'beard', 2 + (1 if BAYER[y%2][x%2]==0 else 0) - 1, 'beard'); continue
            if y < bt and not p['beardSides']: continue
            # cheeks: leave skin visible in the nose/cheek zone
            if y == bt and side < 3.5 and not p['mustache']: continue
            t = light(x, y, hx_, hy_+1, rx+ex, ry+ex, bias=-0.35, strength=0.8)
            # fur-like texture: occasional dark flecks
            if (x*7 + y*13) % 11 == 0: t -= 1
            if (x*5 + y*3) % 13 == 0: t += 1
            c.put(x,y,'beard',t,'beard')
    # nose
    c.put(hx_, bt-2, 'skin', 1, 'nose'); c.put(hx_, bt-1, 'skin', 1, 'nose') if p['noseTall'] else None
    c.put(hx_-1, bt-2, 'skin', 3, 'nose')
    # eyes
    ey = p['eyeY']
    for sx in (-1, 1):
        ex0 = hx_ + sx*p['eyeSep'] - (1 if sx==-1 else 0)
        for dy in range(p['eyeH']):
            c.put(ex0, ey+dy, 'dark', 0, 'eye')
            c.put(ex0+ (1 if p['eyeW']>1 else 0), ey+dy, 'dark', 0, 'eye') if p['eyeW']>1 else None
        c.put(ex0, ey, 'white', 3, 'eye') if p['eyeShine'] else None
        # brow
        for bx in range(ex0-1, ex0+ p['eyeW']+1):
            c.put(bx, ey-2, 'hair', 1 + (1 if bx==ex0 else 0), 'brow')
    # cheek blush
    for sx in (-1,1):
        c.put(hx_+sx*(p['eyeSep']+1), ey+2, 'skin', 3, 'blush')
    # ---------- hair ----------
    hs = p['hair']
    def hair_cond(x,y):
        side = abs(x+0.5-hx_)
        base = hy_ - 2.2                      # forehead hairline
        if hs == 'swept':
            lim = base + (1.0 if x < hx_-3 else (0.4 if x < hx_+1 else -0.8))
        elif hs == 'tousled':
            lim = base + [1,0,2,0,1,-1,1,0,2,0,1,0,1,0,1,0][x%16]*0.7 - 0.4
        elif hs == 'short':
            lim = base - 0.8
        else:
            lim = base
        if side > rx*0.78: lim = hy_ - 0.2      # sideburn to ear top
        return y < lim
    hr = lambda x,y: 'hair'
    ellipse(c, hx_, hy_-1, rx+1.0, ry+0.9, hr, 'hair', bias=0.0, cond=hair_cond, strength=0.9)
    # hair texture strands
    for (x,y),(r,t,part) in list(c.px.items()):
        if part=='hair':
            if (x*3 + y*5) % 9 == 0: c.put(x,y,'hair',t-1,'hair')
            elif (x + y*2) % 11 == 0: c.put(x,y,'hair',t+1,'hair')
    # hair tufts
    for (x,y) in p.get('tufts',[]):
        c.put(hx_+x, hy_-ry-1+y, 'hair', 2, 'hair')
    # cap-free: nothing
    return c

def render(c, scale=1, shadow=True, sy=None):
    img = Image.new('RGBA', (W, H), (0,0,0,0))
    pix = img.load()
    # outline pass
    colors = {}
    for (x,y),(r,t,part) in c.px.items():
        colors[(x,y)] = hx(RAMPS[r][t])
    # inner part boundary darkening (selective)
    parts = {k:v[2] for k,v in c.px.items()}
    for (x,y),(r,t,part) in c.px.items():
        col = hx(RAMPS[r][t])
        if part in ('arm','torso','hair','legs','boots','beard','pocket','packside'):
            for dx,dy in ((0,1),(1,0)):
                q = parts.get((x+dx,y+dy))
                if q is not None and q != part and q not in ('btn','eye','brow','nose','mouth','blush','tee','pocket') and part not in ('torso',) :
                    col = tuple(int(v*0.72) for v in col)
        colors[(x,y)] = col
    # soft ground shadow
    if shadow:
        sy = sy if sy is not None else max(y for (x,y) in c.px)+1
        for x in range(8, W-8):
            for y in (sy, sy+1):
                dx=(x-18)/10.0; dy=(y-sy-0.5)/1.6
                if dx*dx+dy*dy<=1 and (x,y) not in colors and 0<=y<H:
                    pix[x,y] = (10,22,12,110)
    for (x,y),col in colors.items():
        pix[x,y] = col+(255,)
    # outlines (outer): transparent neighbors of opaque
    out = {}
    for (x,y),col in colors.items():
        for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
            n=(x+dx,y+dy)
            if n not in colors and 0<=n[0]<W and 0<=n[1]<H:
                d = tuple(int(v*0.28+ [14,6,12][i]*0.9) for i,v in enumerate(col))
                if n in out: d = tuple(min(a,b) for a,b in zip(out[n], d))
                out[n]=d
    for n,d in out.items(): pix[n]=d+(255,)
    return img

BASE = dict(hip=33, shoulder=24, boot=41, bootH=3, legw=4, legap=2, torsoW=12, armw=3,
            hand=34, rolled=False, headY=14, hrx=8, hry=7.5, eyeY=14, eyeSep=3, eyeH=2, eyeW=1,
            eyeShine=False, beardTop=18, beardExt=0.5, beardSides=True, mouthDy=3, mustache=True,
            noseTall=False, hair='swept', pack=False)

VARIANTS = {
 # A: friendly chibi, big head, neat short beard
 'A': dict(BASE, name='Trail Buddy', hair='swept', beardTop=19, beardExt=0.0, beardSides=False, mustache=True, mouthDy=2,
           hrx=8, hry=7.5, headY=14, eyeH=2, eyeShine=True),
 # B: taller proportions, rolled sleeves, full beard
 'B': dict(BASE, name='Ranger', hip=35, shoulder=23, boot=44, bootH=3, headY=13, hrx=7, hry=7, hand=36, eyeY=13,
           beardTop=16, hair='short', rolled=True, beardExt=0.3, mouthDy=3, legw=4, legap=2),
 # C: scruffy wanderer with backpack
 'C': dict(BASE, name='Wanderer', hair='tousled', rolled=True, pack=True, beardExt=0.8, beardTop=17,
           tufts=[(-3,-1),(2,-1),(5,0)], eyeShine=False),
 # D: burly lumberjack
 'D': dict(BASE, name='Lumberjack', hair='short', torsoW=14, armw=4, legw=5, legap=1, hip=34, shoulder=24, boot=42,
           headY=14, hrx=8, hry=7.5, beardTop=16, beardExt=1.6, rolled=True, hand=35, eyeY=13, mustache=True),
}

if __name__ == '__main__':
    out = sys.argv[1]
    for k,p in VARIANTS.items():
        c = build(p)
        img = render(c)
        img.save(f'{out}/{k}_1x.png')
        img.resize((W*12,H*12), Image.NEAREST).save(f'{out}/{k}_12x.png')
    # contact sheet
    sheet = Image.new('RGBA', (W*10*4+50, H*10+20), (92,140,70,255))
    for i,k in enumerate(VARIANTS):
        im = Image.open(f'{out}/{k}_1x.png').resize((W*10,H*10), Image.NEAREST)
        sheet.alpha_composite(im, (10+i*(W*10+10), 10))
    sheet.save(f'{out}/sheet.png')
    print('done')
