"""Toddler sprite sheet: 4 walk frames x 4 directions (rows: down, left, right, up), 24x36 frames.
Rows 5-8 repeat them with the butterfly-chasing face.
Shading lives in sprite.py.  Output: baby_sheet_1x.png  (copy to game/assets/baby.png).  Needs Pillow."""
import sys
from sprite import Sprite, sheet

FW, FH, GROUND = 24, 36, 33          # frame size, and the row the feet touch

def frame(d, f, happy=False):          # happy: the butterfly-chasing face (squinting eyes, laughing mouth)
    s = Sprite(FW, FH)
    cx = 12
    bob = 1 if f in (1, 3) else 0                   # little waddle: the body dips on the passing frames
    lift = [(0, 0), (2, 0), (0, 0), (0, 2)][f]
    side = d in ('left', 'right')
    sx = 1 if d == 'right' else -1
    top = GROUND - 11 + bob

    def leg(x, up, part, bias):
        y1 = GROUND - up
        s.rect(x, y1 - 5, x + 2, y1 - 2, 'skin', part, bias)
        toe = sx if side else 0
        s.rect(x + min(0, toe), y1 - 1, x + 2 + max(0, toe), y1, 'skin', part, bias, round_=False)
        s.put(x + 1, y1 - 2, 'skin', 1, part)                                  # chubby ankle crease
        for i in (x, x + 2): s.put(i + toe, y1, 'skin', 1, part)               # toes
    if not side:
        leg(cx - 4, lift[0], 'legl', 0); leg(cx + 1, lift[1], 'legr', -0.4)
    else:
        a, b = (lift[0], lift[1]) if d == 'right' else (lift[1], lift[0])
        k = (1 if f in (1, 3) else 0) * sx
        leg(cx - 3 + k, a, 'legfar', -1); leg(cx - 1 - k, b, 'legnear', 0)

    # round tummy and a puffy diaper
    s.oval(cx, top - 2, 6.2, 5.4, 'skin', 'belly', 0.2)
    if d == 'down': s.put(cx, top - 2, 'skin', 0, 'belly'); s.put(cx - 1, top - 3, 'skin', 3, 'belly')
    if d == 'up':
        for y in range(top - 5, top - 1): s.put(cx, y, 'skin', 1, 'belly')     # spine
    s.oval(cx, top + 1.5, 6.8, 3.7, 'diaper', 'diaper', 0.3)
    for x in range(cx - 5, cx + 5): s.put(x, top, 'diaper', 3 if x < cx + 1 else 2, 'diaper')      # waistband
    for x, y in ((cx - 3, top + 3), (cx - 2, top + 4), (cx + 2, top + 3), (cx + 1, top + 4)): s.put(x, y, 'diaper', 1, 'diaper')
    if d == 'down':
        for x in (cx - 5, cx + 3): s.put(x, top, 'tape', 2, 'mark'); s.put(x + 1, top, 'tape', 1, 'mark')
    if d == 'up': s.rect(cx - 2, top, cx + 1, top + 1, 'tape', 'mark')

    # arms
    swing = [0, 1, 0, -1][f]
    def arm(ax, sw, part, bias, length):
        s.rect(ax, top - 5 + sw, ax + 1, top - 5 + sw + length, 'skin', part, bias, round_=False)
        s.put(ax, top - 2 + sw, 'skin', 1, part)                               # elbow crease
        s.rect(ax, top - 4 + sw + length, ax + 1, top - 4 + sw + length, 'skin', part, bias - 0.5)
    if not side:
        arm(cx - 8, swing, 'arml', 0.4, 5); arm(cx + 6, -swing, 'armr', -0.4, 5)
    else:
        arm(cx + sx * 3 - (1 if sx < 0 else 0), 0, 'armnear', 0.2, 5 + (1 if f % 2 else 0))

    # big round head
    hy = top - 11
    if d in ('down', 'up'):
        s.oval(cx - 9, hy + 1, 1.7, 2.1, 'skin', 'earl'); s.oval(cx + 9, hy + 1, 1.7, 2.1, 'skin', 'earr', -0.5)
        s.put(cx - 9, hy + 1, 'skin', 1, 'earl'); s.put(cx + 8, hy + 1, 'skin', 1, 'earr')
    s.oval(cx, hy, 8.8, 8.0, 'skin', 'face', 1.05)     # soft, even light: a smooth round head
    for x in range(cx - 3, cx + 3): s.put(x, hy + 7, 'skin', 1, 'face')        # chin shadow
    if d == 'down':
        if happy:
            for ex in (cx - 5, cx + 4):                                        # eyes squeezed shut: ^ ^
                s.put(ex, hy, 'dark', 0, 'face'); s.put(ex - 1, hy + 1, 'dark', 0, 'face'); s.put(ex + 1, hy + 1, 'dark', 0, 'face')
        else:
            for ex in (cx - 5, cx + 3):                                        # big sparkly eyes, set low
                s.rect(ex, hy, ex + 1, hy + 2, 'dark', 'face')
                s.put(ex, hy, 'white', 3, 'face'); s.put(ex + 1, hy + 2, 'fawn', 3, 'face')
        for x0 in (cx - 8, cx + 5):                                            # rosy cheeks
            for x in range(x0, x0 + 3): s.put(x, hy + 3, 'blush', 2, 'face')
            s.put(x0 + 1, hy + 4, 'blush', 3, 'face')
        s.put(cx - 1, hy + 2, 'skin', 3, 'face'); s.put(cx, hy + 3, 'skin', 1, 'face')   # tiny nose
        if happy:                                                              # wide laughing mouth
            for x in range(cx - 3, cx + 3): s.put(x, hy + 4, 'lip', 0, 'face')
            for x in range(cx - 2, cx + 2): s.put(x, hy + 5, 'lip', 0 if x in (cx - 2, cx + 1) else 2, 'face')
            for x in (cx - 1, cx): s.put(x, hy + 6, 'lip', 0, 'face')
        else:                                                                  # little closed smile
            for x in (cx - 3, cx + 2): s.put(x, hy + 4, 'lip', 1, 'face')
            for x in range(cx - 2, cx + 2): s.put(x, hy + 5, 'lip', 1, 'face')
    elif side:
        ear = cx - sx * 4 - (1 if sx > 0 else 0)
        s.rect(ear, hy, ear + 1, hy + 2, 'skin', 'ear', 0.6); s.put(ear + (1 if sx > 0 else 0), hy + 1, 'skin', 1, 'ear')
        def at(dx): return cx + dx if sx > 0 else cx - 1 - dx                  # dx = pixels toward the way he faces
        if happy:
            s.put(at(3), hy + 1, 'dark', 0, 'face'); s.put(at(4), hy, 'dark', 0, 'face'); s.put(at(5), hy + 1, 'dark', 0, 'face')
        else:
            for y in range(3):
                for dx in (3, 4): s.put(at(dx), hy + y, 'dark', 0, 'face')
            s.put(at(4), hy, 'white', 3, 'face'); s.put(at(3), hy + 2, 'fawn', 3, 'face')
        s.put(at(8), hy + 2, 'skin', 2, 'face')                                # button nose
        for dx in (1, 2, 3): s.put(at(dx), hy + 3, 'blush', 2, 'face')
        if happy:
            for dx in (4, 5, 6): s.put(at(dx), hy + 4, 'lip', 0, 'face')
            s.put(at(4), hy + 5, 'lip', 0, 'face'); s.put(at(5), hy + 5, 'lip', 2, 'face'); s.put(at(5), hy + 6, 'lip', 0, 'face')
        else:
            s.put(at(4), hy + 4, 'lip', 1, 'face'); s.put(at(5), hy + 5, 'lip', 1, 'face'); s.put(at(6), hy + 5, 'lip', 1, 'face')
    # almost bald: just one little curl on top
    way, x0 = (sx, cx - (1 if sx < 0 else 0)) if side else (1, cx - 1)
    for dx, dy, t in ((0, -8, 1), (0, -9, 2), (1, -10, 3), (2, -10, 2), (3, -9, 1), (2, -8, 2)):
        s.put(x0 + dx * way, hy + dy, 'fawn', t, 'hair')
    return s.render(GROUND)

if __name__ == '__main__':
    sheet(frame, FW, FH, sys.argv[1] if len(sys.argv) > 1 else 'baby_sheet_1x.png', also=[lambda d, f: frame(d, f, happy=True)])
