"""Toddler sprite sheet: 4 walk frames x 4 directions (rows: down, left, right, up), 24x32 frames.
Output: baby_sheet_1x.png  (copy to game/assets/baby.png).  Needs Pillow."""
import sys
from PIL import Image, ImageColor

FW, FH, GROUND = 24, 36, 33          # frame size, and the row the feet touch

SKIN = ['#f6c9a2', '#e8b088', '#c98d66']       # light, mid, shade
HAIR = ['#8a5a30', '#6b4423']
DIAPER = ['#ffffff', '#dfe6ea', '#b9c5cc']
TAPE = '#7fb8e0'
OUT = '#3a2a22'
EYE = '#2a1d12'
CHEEK = '#f08a7a'

def put(im, x, y, c):
    if 0 <= x < FW and 0 <= y < FH: im.putpixel((x, y), ImageColor.getcolor(c, 'RGBA') if isinstance(c, str) else c)

def rect(im, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): put(im, x, y, c)

def oval(im, cx, cy, rx, ry, c):
    for y in range(int(cy - ry - 1), int(cy + ry + 2)):
        for x in range(int(cx - rx - 1), int(cx + rx + 2)):
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1: put(im, x, y, c)

def outline(im):
    src = im.copy()
    for y in range(FH):
        for x in range(FW):
            if src.getpixel((x, y))[3]: continue
            if (x, y) and any(0 <= x + dx < FW and 0 <= y + dy < FH and src.getpixel((x + dx, y + dy))[3] == 255 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))) is False: continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < FW and 0 <= ny < FH and src.getpixel((nx, ny))[3] == 255:
                    put(im, x, y, OUT); break

def frame(d, f):
    im = Image.new('RGBA', (FW, FH), (0, 0, 0, 0))
    # soft shadow
    for x in range(6, 18): put(im, x, GROUND + 1, (0, 0, 0, 50))
    for x in range(8, 16): put(im, x, GROUND + 2, (0, 0, 0, 40))
    bob = 1 if f in (1, 3) else 0                   # little waddle: the body dips on the passing frames
    lift = [(0, 0), (2, 0), (0, 0), (0, 2)][f]      # (left foot lift, right foot lift)
    sway = [0, 0, 0, 0][f]
    cx = 12
    # --- legs and feet
    def leg(x, lift_px):
        y1 = GROUND - lift_px
        rect(im, x, y1 - 4, x + 2, y1, SKIN[0]); rect(im, x, y1 - 1, x + 2, y1, SKIN[1])
        rect(im, x, y1, x + 2, y1, SKIN[2])
    if d in ('down', 'up'):
        leg(cx - 4, lift[0]); leg(cx + 2, lift[1])
    else:
        a, b = (lift[0], lift[1]) if d == 'right' else (lift[1], lift[0])
        sx = 1 if d == 'right' else -1
        leg(cx - 3 + (1 if f in (1, 3) else 0) * sx, a); leg(cx - 1 - (1 if f in (1, 3) else 0) * sx, b)
    top = GROUND - 11 + bob
    # --- belly / arms / diaper
    oval(im, cx, top - 2, 6.2, 5.2, SKIN[0])
    rect(im, cx - 5, top - 4, cx + 4, top - 3, SKIN[0])
    for x in range(cx - 5, cx + 6): put(im, x, top + 2, SKIN[2])
    # diaper: puffy white band with tape tabs
    oval(im, cx, top + 1, 6.8, 3.6, DIAPER[0]); rect(im, cx - 6, top + 3, cx + 5, top + 3, DIAPER[1])
    rect(im, cx - 5, top + 4, cx + 4, top + 4, DIAPER[2])
    if d == 'down': put(im, cx - 5, top - 1, TAPE); put(im, cx + 4, top - 1, TAPE)
    if d == 'up': rect(im, cx - 1, top - 1, cx, top, TAPE)
    # arms
    swing = [0, 1, 0, -1][f]
    if d in ('down', 'up'):
        rect(im, cx - 8, top - 5 + swing, cx - 7, top, SKIN[0]); rect(im, cx + 7, top - 5 - swing, cx + 8, top, SKIN[0])
        put(im, cx - 8, top + 1 + swing, SKIN[1]); put(im, cx + 8, top + 1 - swing, SKIN[1])
    else:
        sx = 1 if d == 'right' else -1
        rect(im, cx + sx * 4 - (1 if sx < 0 else 0), top - 5, cx + sx * 4 + (0 if sx < 0 else 1), top + (1 if f % 2 else 0), SKIN[0])
        put(im, cx + sx * 4, top + 2, SKIN[1])
    # --- big round head
    hy = top - 11
    oval(im, cx, hy, 8.6, 7.8, SKIN[0])
    for x in range(cx - 6, cx + 6): put(im, x, hy + 7, SKIN[1])
    # ears
    if d in ('down', 'up'):
        oval(im, cx - 9, hy + 1, 1.6, 2, SKIN[1]); oval(im, cx + 9, hy + 1, 1.6, 2, SKIN[1])
    # hair: a little tuft and wisps
    if d == 'up':
        oval(im, cx, hy - 1, 8.6, 7.4, HAIR[0]); rect(im, cx - 5, hy + 4, cx + 4, hy + 5, HAIR[0])
        for x in range(cx - 4, cx + 4): put(im, x, hy + 1 + (x % 2), HAIR[1])
    else:
        oval(im, cx, hy - 5, 7.6, 3.4, HAIR[0])
        rect(im, cx - 7, hy - 3, cx - 6, hy - 1, HAIR[0]); rect(im, cx + 6, hy - 3, cx + 7, hy - 1, HAIR[0])
        put(im, cx, hy - 9, HAIR[0]); put(im, cx + 1, hy - 10, HAIR[0]); put(im, cx + 1, hy - 9, HAIR[0])   # the tuft
        if d in ('left', 'right'):
            sx = 1 if d == 'right' else -1
            oval(im, cx - sx * 3, hy - 1, 5.4, 6.2, HAIR[0])
            oval(im, cx - sx * 7, hy + 1, 1.5, 2, SKIN[1])
    # face
    if d == 'down':
        rect(im, cx - 4, hy - 1, cx - 3, hy + 1, EYE); rect(im, cx + 3, hy - 1, cx + 4, hy + 1, EYE)
        put(im, cx - 4, hy - 1, '#ffffff'); put(im, cx + 3, hy - 1, '#ffffff')
        put(im, cx - 6, hy + 2, CHEEK); put(im, cx - 5, hy + 2, CHEEK); put(im, cx + 5, hy + 2, CHEEK); put(im, cx + 6, hy + 2, CHEEK)
        rect(im, cx - 1, hy + 4, cx, hy + 4, '#a9503f')
    elif d in ('left', 'right'):
        sx = 1 if d == 'right' else -1
        ex = cx + sx * 4
        rect(im, ex, hy - 1, ex, hy + 1, EYE); put(im, ex + sx, hy, SKIN[1])
        put(im, ex + sx * 2, hy + 2, SKIN[1])                      # tiny nose
        put(im, ex - sx * 1, hy + 2, CHEEK); put(im, ex - sx * 2, hy + 2, CHEEK)
        put(im, ex + sx, hy + 4, '#a9503f')
    outline(im)
    return im

def main(out):
    sheet = Image.new('RGBA', (FW * 4, FH * 4), (0, 0, 0, 0))
    for r, d in enumerate(('down', 'left', 'right', 'up')):
        for f in range(4): sheet.paste(frame(d, f), (f * FW, r * FH))
    sheet.save(out)
    big = sheet.resize((sheet.width * 6, sheet.height * 6), Image.NEAREST); big.save(out.replace('_1x', '_preview'))

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'baby_sheet_1x.png')
