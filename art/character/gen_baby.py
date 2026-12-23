"""Toddler sprite sheet: 4 walk frames x 4 directions (rows: down, left, right, up), 18x22 frames.
He stands about as high as the grownup's waist. Rows 5-8 repeat the walk with the butterfly-chasing face.
Shading lives in sprite.py.  Output: baby_sheet_1x.png  (copy to game/assets/baby.png).  Needs Pillow."""
import sys
from sprite import Sprite, sheet

FW, FH, GROUND = 18, 22, 19          # frame size, and the row the feet touch

def frame(d, f, happy=False):          # happy: the butterfly-chasing face (squinting eyes, laughing mouth)
    s = Sprite(FW, FH)
    cx = 9
    bob = 1 if f in (1, 3) else 0                   # little waddle: the body dips on the passing frames
    lift = [(0, 0), (1, 0), (0, 0), (0, 1)][f]
    side = d in ('left', 'right')
    sx = 1 if d == 'right' else -1
    at = lambda dx: cx + dx if sx > 0 else cx - 1 - dx      # side view: dx = pixels toward the way he faces

    def leg(x, up, part, bias):
        y1 = GROUND - up
        s.rect(x, y1 - 2, x + 1, y1, 'skin', part, bias)
        if side: s.put(x + (2 if sx > 0 else -1), y1, 'skin', 1, part)         # toes
    if not side:
        leg(cx - 3, lift[0], 'legl', 0); leg(cx + 1, lift[1], 'legr', -0.4)
    else:
        a, b = (lift[0], lift[1]) if d == 'right' else (lift[1], lift[0])
        k = (1 if f in (1, 3) else 0) * sx
        leg(cx - 2 + k, a, 'legfar', -1); leg(cx - k, b, 'legnear', 0)

    # tummy and a puffy diaper
    s.rect(cx - 3, GROUND - 5 + bob, cx + 2, GROUND - 3, 'skin', 'belly', 0.2)
    s.oval(cx, GROUND - 2, 4.3, 1.7, 'diaper', 'diaper', 0.4)
    if d == 'down': s.put(cx - 3, GROUND - 2, 'tape', 2, 'mark'); s.put(cx + 2, GROUND - 2, 'tape', 1, 'mark')
    if d == 'up': s.put(cx - 1, GROUND - 2, 'tape', 2, 'mark'); s.put(cx, GROUND - 2, 'tape', 1, 'mark')

    # stubby arms
    swing = [0, 1, 0, -1][f]
    def arm(ax, sw, part, bias):
        y = GROUND - 5 + bob + sw
        s.rect(ax, y, ax, y + 2, 'skin', part, bias)
    if not side:
        arm(cx - 4, swing, 'arml', 0.4); arm(cx + 3, -swing, 'armr', -0.6)
    else:
        arm(at(1) if f % 2 else at(0), 0, 'armnear', 0.5)

    # big round head
    hy = GROUND - 8 + bob
    if not side:
        for x, part in ((cx - 6, 'earl'), (cx + 5, 'earr')):
            s.put(x, hy, 'skin', 2, part); s.put(x, hy + 1, 'skin', 1, part)
    s.oval(cx, hy, 5.4, 4.3, 'skin', 'face', 1.0)
    if d == 'down':
        if happy:
            for ex in (cx - 3, cx + 2):                                        # eyes squeezed shut: ^ ^
                s.put(ex, hy - 1, 'dark', 0, 'face'); s.put(ex - 1, hy, 'dark', 0, 'face'); s.put(ex + 1, hy, 'dark', 0, 'face')
        else:
            for ex in (cx - 3, cx + 2): s.rect(ex, hy - 1, ex, hy, 'dark', 'face')
        for x in (cx - 4, cx + 3): s.put(x, hy + 1, 'blush', 2, 'face')        # rosy cheeks
        if happy:                                                              # laughing mouth
            for x in range(cx - 2, cx + 2): s.put(x, hy + 2, 'lip', 0, 'face')
            for x in (cx - 1, cx): s.put(x, hy + 3, 'lip', 2, 'face')
        else:                                                                  # little smile
            s.put(cx - 2, hy + 2, 'lip', 2, 'face'); s.put(cx + 1, hy + 2, 'lip', 2, 'face')
            for x in (cx - 1, cx): s.put(x, hy + 3, 'lip', 1, 'face')
    elif side:
        s.put(at(-1), hy, 'skin', 1, 'face'); s.put(at(-1), hy + 1, 'skin', 1, 'face')     # ear
        if happy:
            s.put(at(1), hy, 'dark', 0, 'face'); s.put(at(2), hy - 1, 'dark', 0, 'face'); s.put(at(3), hy, 'dark', 0, 'face')
        else:
            s.put(at(2), hy - 1, 'dark', 0, 'face'); s.put(at(2), hy, 'dark', 0, 'face')
        s.put(at(5), hy + 1, 'skin', 2, 'face')                                # button nose
        s.put(at(1), hy + 1, 'blush', 2, 'face')
        s.put(at(3), hy + 2, 'lip', 0 if happy else 1, 'face'); s.put(at(4), hy + 2, 'lip', 0 if happy else 1, 'face')
        if happy: s.put(at(3), hy + 3, 'lip', 2, 'face')
    # almost bald: just one little curl on top
    way, x0 = (sx, at(0)) if side else (1, cx - 1)
    for dx, dy, t in ((0, -5, 1), (0, -6, 2), (1, -7, 3), (2, -6, 1)):
        s.put(x0 + dx * way, hy + dy, 'fawn', t, 'hair')
    return s.render(GROUND, shadow=5)

if __name__ == '__main__':
    sheet(frame, FW, FH, sys.argv[1] if len(sys.argv) > 1 else 'baby_sheet_1x.png', also=[lambda d, f: frame(d, f, happy=True)])
