"""9-year-old kid sprite sheet: 4 walk frames x 4 directions (rows: down, left, right, up), 24x44 frames.
Brown hair, bright green t-shirt, dark grey pants, purple panama hat. Shading lives in sprite.py.
Output: kid_sheet_1x.png  (copy to game/assets/kid.png).  Needs Pillow."""
import sys
from sprite import Sprite, sheet

FW, FH, GROUND = 24, 44, 41          # frame size, and the row the feet touch

def frame(d, f):
    s = Sprite(FW, FH)
    cx = 12
    bob = 1 if f in (1, 3) else 0
    lift = [(0, 0), (2, 0), (0, 0), (0, 2)][f]
    side = d in ('left', 'right')
    sx = 1 if d == 'right' else -1
    top = GROUND - 19 + bob

    def leg(x, up, w, part, bias):
        y1 = GROUND - up
        s.rect(x, y1 - 9, x + w - 1, y1 - 2, 'pants', part, bias)
        s.put(x + 1, y1 - 6, 'pants', 3 + int(bias), part); s.put(x + w - 2, y1 - 5, 'pants', 0, part)   # knee crease
        s.rect(x, y1 - 2, x + w - 1, y1 - 2, 'pants', part, bias - 1)                                    # cuff
        toe = 0 if not side else sx
        s.rect(x + min(0, toe), y1 - 1, x + w - 1 + max(0, toe), y1, 'shoe', 'shoe' + part, bias)
        for i in range(x + min(0, toe), x + w + max(0, toe)): s.put(i, y1, 'shoe', 0 if i % 2 else 1, 'shoe' + part)
        s.put(x + 1, y1 - 1, 'shirt', 2, 'shoe' + part)                                                  # green lace

    if not side:
        leg(cx - 5, lift[0], 4, 'legl', 0); leg(cx + 1, lift[1], 4, 'legr', -0.3)
    else:
        a, b = (lift[0], lift[1]) if d == 'right' else (lift[1], lift[0])
        k = (1 if f in (1, 3) else 0) * sx
        leg(cx - 3 + k, a, 4, 'legfar', -1); leg(cx - 1 - k, b, 4, 'legnear', 0)

    # belt and green tee
    bl, br = (cx - 3, cx + 2) if side else (cx - 5, cx + 4)          # in profile the belt is only as wide as his hips
    s.rect(bl, top + 10, br, top + 10, 'belt', 'belt', -0.5)
    if d == 'down': s.put(cx - 1, top + 10, 'belt', 3, 'belt'); s.put(cx, top + 10, 'belt', 3, 'belt')
    tl, tr = (cx - 4, cx + 3) if side else (cx - 5, cx + 4)
    s.rect(tl, top, tr, top + 9, 'shirt', 'torso', round_=True)
    for x in range(tl + 1, tr): s.put(x, top + 9, 'shirt', 1, 'torso')                                   # hem
    for x, y in ((cx - 3, top + 7), (cx + 2, top + 6), (cx + 1, top + 7)): s.put(x, y, 'shirt', 1, 'torso')   # folds
    if d == 'down':
        for x in (cx - 2, cx + 1): s.put(x, top, 'shirt', 0, 'torso')
        s.put(cx - 1, top, 'skin', 1, 'torso'); s.put(cx, top, 'skin', 1, 'torso')                       # collar
        for x, y, t in ((cx - 1, top + 3, 3), (cx - 2, top + 4, 2), (cx - 1, top + 4, 2), (cx, top + 4, 1), (cx - 3, top + 5, 2), (cx - 2, top + 5, 2), (cx - 1, top + 5, 1), (cx, top + 5, 1), (cx + 1, top + 5, 1)):
            s.put(x, y, 'shoe', t, 'mark')                                                               # little print on the chest

    # arms
    sw = [0, 1, 0, -1][f]
    def arm(ax, w, swing, part, bias):
        s.rect(ax, top + 1, ax + w - 1, top + 3, 'shirt', part, bias, round_=False)
        for x in range(ax, ax + w): s.put(x, top + 3, 'shirt', 1, part)                                  # sleeve hem
        s.rect(ax, top + 4 + swing, ax + w - 1, top + 9 + swing, 'skin', part, bias, round_=True)
    if not side:
        arm(cx - 7, 2, sw, 'arml', 0.3); arm(cx + 5, 2, -sw, 'armr', -0.4)
    else:
        arm(cx - 2 + sw, 3, 0, 'armnear', 0)

    # head
    hy = top - 6
    s.rect(cx - 1, top - 2, cx, top - 1, 'skin', 'neck', -1)
    s.oval(cx, hy, 5.4, 5.6, 'skin', 'face', 0.5)
    if d == 'up':
        s.oval(cx - 5, hy + 1, 1.2, 1.6, 'skin', 'earl'); s.oval(cx + 5, hy + 1, 1.2, 1.6, 'skin', 'earr')
        s.oval(cx, hy, 5.6, 5.4, 'brown', 'hair')
        for x in range(cx - 4, cx + 4): s.put(x, hy + 4 + (x % 2), 'brown', 1, 'hair')                   # ragged nape
        for x, y in ((cx - 3, hy), (cx - 2, hy + 2), (cx + 1, hy + 1), (cx + 2, hy + 3)): s.put(x, y, 'brown', 1, 'hair')
    elif d == 'down':
        s.rect(cx - 5, hy - 3, cx + 4, hy - 2, 'brown', 'hair')
        for i, x in enumerate(range(cx - 5, cx + 5)):                                                    # tousled fringe
            if i in (0, 1, 3, 6, 9): s.put(x, hy - 1, 'brown', 2 if i < 5 else 1, 'hair')
        s.rect(cx - 6, hy - 2, cx - 5, hy + 1, 'brown', 'hair'); s.rect(cx + 4, hy - 2, cx + 5, hy + 1, 'brown', 'hair', -0.5)
        for ex in (cx - 3, cx + 2):
            s.put(ex, hy, 'dark', 0, 'face'); s.put(ex, hy + 1, 'dark', 0, 'face')
        s.put(cx - 4, hy + 2, 'blush', 2, 'face'); s.put(cx + 3, hy + 2, 'blush', 1, 'face')
        s.put(cx - 1, hy + 2, 'skin', 3, 'face'); s.put(cx, hy + 2, 'skin', 1, 'face')                   # nose
        s.put(cx - 1, hy + 4, 'lip', 1, 'face'); s.put(cx, hy + 4, 'lip', 2, 'face')
    else:
        s.rect(cx - 5, hy - 3, cx + 4, hy - 2, 'brown', 'hair')
        s.oval(cx - sx * 3, hy + 1, 3.1, 4.8, 'brown', 'hair')
        s.put(cx - sx * 2, hy + 1, 'skin', 1, 'ear'); s.put(cx - sx * 2, hy + 2, 'skin', 2, 'ear')
        s.put(cx + sx * 1, hy - 1, 'brown', 1, 'hair')
        ex = cx + sx * 3 - (1 if sx > 0 else 0)
        s.put(ex, hy, 'dark', 0, 'face'); s.put(ex, hy + 1, 'dark', 0, 'face')
        nose = cx + (5 if sx > 0 else -6)
        s.put(nose, hy + 2, 'skin', 2, 'face')
        s.put(ex - sx, hy + 2, 'blush', 2, 'face'); s.put(ex + sx, hy + 3, 'lip', 1, 'face')

    hat(s, cx, hy, d, sx)
    return s.render(GROUND)

def hat(s, cx, hy, d, sx):
    """purple panama: flat woven brim, tall tapered crown with a centre dent, and a wide dark band"""
    by = hy - 4                                      # the row the brim sits on
    side = d in ('left', 'right')
    crown = cx - sx if side else cx
    mid = cx + sx if side else cx
    weave = lambda x, y, t: t - (1 if x % 3 == 0 else 0)                    # the ridges of woven straw
    # brim: thin and flat, with a bright outer edge and a shaded underside
    for y, half in ((by - 1, 8), (by, 10), (by + 1, 9)):
        for x in range(mid - half, mid + half):
            if y == by + 1: t = 0 if x > mid + 2 else 1
            else: t = 3 if x < mid - 5 else 2 if x < mid + 5 else 1
            s.put(x, y, 'hat', weave(x, y, t) if y == by else t, 'brim')
    # crown: narrower at the top
    top = by - 8
    for i, half in enumerate((4, 5, 5, 5, 6, 6, 6)):
        y = top + 1 + i
        for x in range(crown - half, crown + half):
            s.put(x, y, 'hat', 3 if x < crown - half + 3 else 2 if x < crown + 2 else 1, 'crown')
    for x in range(crown - 3, crown + 3): s.put(x, top, 'hat', 3 if x < crown else 2, 'crown')
    if d in ('down', 'up'):                          # the pinched crease down the middle of the front
        for y in range(top, top + 3): s.put(crown - 1, y, 'hat', 1, 'crown'); s.put(crown, y, 'hat', 1, 'crown')
        s.put(crown - 2, top + 1, 'hat', 3, 'crown')
    else:                                            # seen side on, the crease runs along the top
        for x in range(crown - 2, crown + 3): s.put(x, top + 1, 'hat', 1, 'crown')
    for x in range(crown - 6, crown + 6):            # band
        s.put(x, by - 3, 'band', 3 if x < crown - 2 else 2, 'band'); s.put(x, by - 2, 'band', 2 if x < crown - 2 else 1, 'band')

if __name__ == '__main__':
    sheet(frame, FW, FH, sys.argv[1] if len(sys.argv) > 1 else 'kid_sheet_1x.png')
