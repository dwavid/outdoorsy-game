import sys, math
from PIL import Image
import gen
from gen import *

P = dict(VARIANTS['C'])
SHADOW_Y = 45   # fixed ground row so bobbing never moves the shadow

# ---------------------------------------------------------------- helpers
def shift_upper(c, dy):
    """bob: move everything except legs/boots up by dy"""
    n = Canvas()
    for (x,y),(r,t,part) in c.px.items():
        if part in ('legs','boots'): n.px[(x,y)] = (r,t,part)
    for (x,y),(r,t,part) in c.px.items():
        if part not in ('legs','boots'): n.px[(x,y-dy)] = (r,t,part)
    return n

FRONT_FRAMES = [
    dict(),
    dict(liftR=2, swingL=1, swingR=-1),
    dict(bob=1),
    dict(liftL=2, swingL=-1, swingR=1),
]

def front(f):
    p = dict(P, **{k:v for k,v in FRONT_FRAMES[f].items() if k!='bob'})
    c = build(p)
    if FRONT_FRAMES[f].get('bob'): c = shift_upper(c, 1)
    return c

def back(f):
    p = dict(P, **{k:v for k,v in FRONT_FRAMES[f].items() if k!='bob'})
    c = build(p)
    cx = 18
    hx_, hy_, rx, ry = cx, p['headY'], p['hrx'], p['hry']
    ty0, ty1 = p['shoulder'], p['hip']
    tx0 = cx - p['torsoW']//2; tx1 = tx0 + p['torsoW'] - 1
    pl = plaid(0)
    for (x,y),(r,t,part) in list(c.px.items()):
        if part in ('tee','placket','btn','pocket','strap','packside'):
            if part=='packside' or part=='strap':
                del c.px[(x,y)]
            tt = light(x,y,(tx0+tx1+1)/2,(ty0+ty1+1)/2,p['torsoW']/2,(ty1-ty0+1)/2,0,0.85)
            c.put(x,y,pl(x,y),tt,'torso')
        elif part in ('face','eye','brow','nose','mouth','blush'):
            tt = light(x,y,hx_,hy_-1,rx+1,ry+0.9,0,0.9)
            if False: tt -= 1
            c.put(x,y,'hair',tt,'hair')
        elif part == 'beard':
            side = abs(x+0.5-hx_)
            if y < hy_+3 or side < rx*0.45:
                tt = light(x,y,hx_,hy_-1,rx+1,ry+0.9,0,0.9)
                if False: tt -= 1
                c.put(x,y,'hair',tt,'hair')
    # nape: hair down to hy+3 across the back of the head
    for y in range(hy_, hy_+4):
        for x in range(hx_-rx, hx_+rx):
            if ((x+0.5-hx_)/(rx+0.9))**2 + ((y+0.5-(hy_-1))/(ry+0.9))**2 <= 1 and (x,y) in c.px and c.px[(x,y)][2] in ('face',):
                c.put(x,y,'hair',1,'hair')
    # backpack covering the back
    px0, px1, py0, py1 = tx0+1, tx1-1, ty0+1, ty0+8
    rect(c, px0, py0, px1, py1, 'pack', 'pack', strength=0.8)
    for x in range(px0+1, px1, 2): c.put(x, py0+1, 'pack', 3, 'pack')       # stitching
    for x in range(px0, px1+1):
        c.put(x, py0+4, 'pack', 0, 'pack')                                   # flap edge
        c.put(x, py0+3, 'pack', 2 if x%2 else 3, 'pack')                     # flap lip
    rect(c, px0, py0+5, px0+1, py1, 'pack', 'pack', bias=-0.5, strength=0.5)  # side pockets
    rect(c, px1-1, py0+5, px1, py1, 'pack', 'pack', bias=-0.5, strength=0.5)
    for sx in (px0+3, px1-3):                                                # buckle straps
        for y in range(py0+1, py0+5): c.put(sx, y, 'strap', 2, 'pack')
        c.put(sx, py0+4, 'metal', 3, 'pack')
    # rolled sleeping mat on top, tied with two straps
    rect(c, px0-1, py0-2, px1+1, py0, 'roll', 'bedroll', strength=0.9)
    c.put(px0-1, py0-1, 'roll', 3, 'bedroll'); c.put(px1+1, py0-1, 'roll', 0, 'bedroll')
    for sx in (px0+2, px1-2):
        for y in range(py0-2, py0+1): c.put(sx, y, 'strap', 1 if y==py0 else 2, 'bedroll')
    # tin cup clipped to the right pocket
    rect(c, px1-1, py0+5, px1, py0+7, 'metal', 'cup', strength=0.9, round_=False)
    c.put(px1-1, py0+5, 'metal', 3, 'cup'); c.put(px1, py0+7, 'metal', 0, 'cup')
    # belt back
    for x in range(tx0, tx1+1):
        c.put(x, ty1+1, 'belt', 1 if x%3 else 2, 'belt')
    # nape neck
    for x in range(cx-2, cx+2): c.put(x, ty0-1, 'skin', 0, 'neck')
    if FRONT_FRAMES[f].get('bob'): c = shift_upper(c, 1)
    return c

# ---------------------------------------------------------------- side view (facing right)
SIDE_FRAMES = [
    dict(ns=0, fs=0, nl=0, fl=0, sw=0, bob=0),
    dict(ns=3, fs=-3, nl=0, fl=1, sw=-4, bob=0),
    dict(ns=0, fs=0, nl=0, fl=2, sw=0, bob=1),
    dict(ns=-3, fs=3, nl=1, fl=0, sw=4, bob=0),
]

def side(f):
    fr = SIDE_FRAMES[f]
    c = Canvas()
    p = P
    hip, boot, bootH = p['hip'], p['boot'], p['bootH']
    ty0, ty1 = p['shoulder'], p['hip']
    cx = 18
    # ---- far arm (behind)
    def arm(c, x_sh, swing, far):
        top = ty0; hand = p['hand']
        L = hand - top
        mid = top + L//2
        for y in range(top, hand+1):
            xo = x_sh + int(round(swing*(y-top)/L))
            for x in range(xo, xo+3):
                if y >= hand-1: ramp, part = 'skin','hand'
                elif y <= mid: ramp, part = plaid(0)(x,y), 'arm'
                elif p['rolled']: ramp, part = 'skin','arm'
                else: ramp, part = plaid(0)(x,y), 'arm'
                if p['rolled'] and y == mid:
                    ramp = 'oshirt'
                tt = light(x,y,xo+1.5,(top+hand)/2,1.5,L/2,-0.9 if far else 0,0.9)
                if y == mid and p['rolled']: tt = 1 if x==xo else 2
                elif not far and x in (xo, xo+2) and part=='arm': tt -= 1
                c.put(x,y,ramp,tt,part)
            if not far:
                for xx in (xo-1, xo+3):
                    if (xx,y) in c.px and c.px[(xx,y)][2] in ('torso','placket','strap','pack') and y < hand-1:
                        c.put(xx,y,'gshirt',0,'arm')
    arm(c, 16, -fr['sw'], True)
    # ---- legs
    def leg(c, x_c, stride, lift, far):
        bt = boot - lift
        last = bt - 1
        for y in range(hip, last+1):
            tq = (y-hip)/max(1,(last-hip))
            x0 = x_c - 2 + int(round(stride*tq))
            for x in range(x0, x0+4):
                tt = light(x,y,x0+2,(hip+last)/2,2,(last-hip)/2+1,-0.9 if far else 0,0.9)
                c.put(x,y,'pants',tt,'legs')
        xe = x_c - 2 + stride
        # boot: toe points forward (right)
        for y in range(bt, bt+bootH):
            for x in range(xe-1, xe+6):
                if y == bt and x > xe+3: continue
                if y == bt+bootH-1: tt = 0
                else: tt = light(x,y,xe+2.5,bt+1,3,1.5,-0.9 if far else 0,0.9)
                if y==bt and x>=xe-1 and x<=xe+3: tt = 2 if (x%2) else 3
                c.put(x,y,'boots',tt if y!=bt else (1 if far else tt),'boots')
    leg(c, 17, fr['fs'], fr['fl'], True)
    leg(c, 18, fr['ns'], fr['nl'], False)
    # ---- backpack (behind torso, to the left)
    px0, px1 = 9, 14
    rect(c, px0, ty0+2, px1, ty0+12, 'pack', 'pack', strength=0.8)
    for y in range(ty0+3, ty0+12, 2): c.put(px0+1, y, 'pack', 3, 'pack')       # stitching
    for x in range(px0, px1+1):
        c.put(x, ty0+6, 'pack', 0, 'pack'); c.put(x, ty0+5, 'pack', 3 if x%2 else 2, 'pack')   # flap
    for y in range(ty0+2, ty0+7): c.put(px0+3, y, 'strap', 2, 'pack')            # buckle strap
    c.put(px0+3, ty0+6, 'metal', 3, 'pack')
    rect(c, px0, ty0+8, px0+4, ty0+11, 'pack', 'pack', bias=-0.5, strength=0.5)   # side pocket
    for x in range(px0, px0+5): c.put(x, ty0+8, 'pack', 3, 'pack')
    # rolled sleeping mat on top
    rect(c, px0-1, ty0-1, px1, ty0+1, 'roll', 'bedroll', strength=0.9)
    c.put(px0-1, ty0, 'roll', 3, 'bedroll')
    for sx in (px0+1, px1-2):
        for y in range(ty0-1, ty0+2): c.put(sx, y, 'strap', 1 if y==ty0+1 else 2, 'bedroll')
    # tin cup hanging off the back
    rect(c, px0-2, ty0+8, px0-1, ty0+10, 'metal', 'cup', strength=0.9, round_=False)
    c.put(px0-2, ty0+8, 'metal', 3, 'cup'); c.put(px0-1, ty0+10, 'metal', 0, 'cup')
    # ---- torso (side: narrow)
    tx0, tx1 = 14, 22
    rect(c, tx0, ty0, tx1, ty1, plaid(1), 'torso', bias=-0.45, strength=0.85)
    for y in range(ty0, ty1):
        c.put(tx1, y, 'oshirt', 1, 'placket')                     # front edge of shirt
        c.put(tx1-1, y, 'gshirt', 1, 'placket') if y > ty0+1 else None
    for x in range(tx0, tx1+1): c.put(x, ty1, 'oshirt', 1, 'torso')
    for x in range(tx0, tx1+1): c.put(x, ty1+1, 'belt', 1 if x%3 else 2, 'belt')
    c.put(tx1-1, ty1+1, 'belt', 3, 'belt'); c.put(tx1, ty1+1, 'belt', 3, 'belt')
    # shoulder strap
    for y in range(ty0, ty1+1): c.put(16, y, 'strap', 2 if y%3 else 3, 'strap')
    # ---- near arm
    arm(c, 16, fr['sw'], False)
    # ---- neck
    for x in range(cx-2, cx+1): c.put(x, ty0-1, 'skin', 0, 'neck')
    # ---- head
    hx_, hy_, rx, ry = 19, p['headY'], 7, 7.5
    ellipse(c, hx_, hy_, rx, ry, 'skin', 'face', strength=0.8)
    # ear
    for y in (hy_, hy_+1, hy_+2):
        c.put(hx_-1, y, 'skin', 1 if y!=hy_+1 else 0, 'ear'); c.put(hx_, y, 'skin', 2, 'ear')
    bt_ = p['beardTop'] + 1
    for y in range(hy_, hy_+int(ry)+4):
        for x in range(hx_-rx, hx_+rx+3):
            inside = ((x+0.5-hx_)/(rx+0.5))**2 + ((y+0.5-hy_)/(ry+0.5))**2 <= 1
            if not inside: continue
            fx = x - hx_
            if fx < -4: continue
            if fx < -1 and y < hy_+3: continue        # sideburn starts below the ear
            if fx >= -1 and y < bt_: continue
            if y == bt_+p['mouthDy'] and fx >= rx-3: c.put(x,y,'skin',0,'mouth'); continue
            if y == bt_+p['mouthDy']-1 and fx >= rx-3 and fx < rx+1:
                c.put(x,y,'beard',1,'beard'); continue
            if y == bt_ and fx >= rx-3: continue      # cheek skin under the eye
            tt = light(x,y,hx_,hy_+1,rx+1,ry+1,-0.2,0.8)
            if False: tt -= 1
            if False: tt += 1
            if y < bt_+2 and fx < 1: tt = min(tt,1)   # shadow under the ear
            c.put(x,y,'beard',tt,'beard')
    # beard front: drops straight down from under the lip and rounds off at the bottom, so the profile has a
    # jaw/chin line instead of a caved-in mouth (front edge x=24, bottom row 24, curving back up toward the ear)
    chin_front = {19: hx_+rx-2, 20: hx_+rx-2, 21: hx_+rx-2, 22: hx_+rx-2, 23: hx_+rx-2, 24: hx_+rx-4}
    for y in list(range(19, 25)):
        for x in range(hx_-4, chin_front[y]+1):
            old = c.px.get((x,y))
            if old and old[2] in ('face','eye','brow','nose','blush','ear','hair'): continue
            if y > 22 and x < hx_-1: continue                  # leave the neck
            if y == 24 and x < hx_-1: continue
            tt = light(x,y,hx_,hy_+1,rx+1,ry+1,-0.2,0.8)
            tt = max(tt, 1)                                    # never a flat black mass
            if x >= chin_front[y]-2 and y < 24: tt = max(tt, 2)  # front of the beard catches the light
            if y == 24: tt = 1
            c.put(x,y,'beard',tt,'beard')
    c.put(hx_+rx-2, bt_+1, 'skin', 3, 'mouth')                 # a hint of lip
    for (x,y),(r,t,part) in list(c.px.items()):                # trim old chin protrusion beyond the new front edge
        if part == 'beard' and y >= 22 and x > hx_+rx-2: del c.px[(x,y)]
    # nose
    c.put(hx_+rx, bt_-3, 'skin', 2, 'nose'); c.put(hx_+rx, bt_-2, 'skin', 3, 'nose'); c.put(hx_+rx-1, bt_-2, 'skin', 2, 'nose')
    # eye + brow
    ey = p['eyeY']
    for dy in range(2): c.put(hx_+3, ey+dy, 'dark', 0, 'eye')
    for x in range(hx_+2, hx_+5): c.put(x, ey-2, 'hair', 1 + (1 if x==hx_+2 else 0), 'brow')
    c.put(hx_+3, ey+3, 'skin', 3, 'blush')
    # hair: all of the back of the head, fringe over the forehead
    def hair_cond(x,y):
        fx = x - hx_
        if fx < 0:   return y < hy_ + 3.2 - (0.9 if fx > -2 else 0)
        base = hy_ - 2.2 + [1,0,2,0,1,-1,1,0][x%8]*0.7 - 0.4
        return y < base
    ellipse(c, hx_-1, hy_-1, rx+1.6, ry+1.0, lambda x,y:'hair', 'hair', cond=hair_cond, strength=0.9)
    for (x,y),(r,t,part) in list(c.px.items()):
        if part=='hair':
            if False: c.put(x,y,'hair',t-1,'hair')
            elif False: c.put(x,y,'hair',t+1,'hair')
    for (x,y) in [(-5,-9),(0,-9),(3,-8)]:
        c.put(hx_+x, hy_+y+1, 'hair', 2, 'hair')
    if fr['bob']: c = shift_upper(c, 1)
    return c

def mirror(img):
    return img.transpose(Image.FLIP_LEFT_RIGHT)

def make(fn, f):
    return render(fn(f), sy=SHADOW_Y)

if __name__ == '__main__':
    out = sys.argv[1]
    dirs = {'down': front, 'up': back, 'right': side}
    frames = {d:[make(fn,f) for f in range(4)] for d,fn in dirs.items()}
    frames['left'] = [mirror(im) for im in frames['right']]
    order = ['down','left','right','up']
    # sprite sheet (1x, 4 cols x 4 rows)
    sheet = Image.new('RGBA', (W*4, H*4), (0,0,0,0))
    for r,d in enumerate(order):
        for f in range(4): sheet.alpha_composite(frames[d][f], (f*W, r*H))
    sheet.save(f'{out}/walk_sheet_1x.png')
    # preview on grass: 6x, each direction a row
    S = 6
    prev = Image.new('RGBA', (W*S*4+50, H*S*4+50), (90,140,70,255))
    for r,d in enumerate(order):
        for f in range(4):
            im = frames[d][f].resize((W*S,H*S), Image.NEAREST)
            prev.alpha_composite(im, (10+f*(W*S+10), 10+r*(H*S+10)))
    prev.save(f'{out}/walk_preview.png')
    # animated gifs (8x on grass), 4-frame loop
    for d in order:
        S2 = 8; gif = []
        for f in range(4):
            bg = Image.new('RGBA', (W*S2, H*S2), (90,140,70,255))
            bg.alpha_composite(frames[d][f].resize((W*S2,H*S2), Image.NEAREST))
            gif.append(bg.convert('P', palette=Image.ADAPTIVE, colors=64))
        gif[0].save(f'{out}/walk_{d}.gif', save_all=True, append_images=gif[1:], duration=170, loop=0, disposal=1)
    print('ok')
