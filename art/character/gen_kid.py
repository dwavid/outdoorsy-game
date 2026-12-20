"""9-year-old kid sprite sheet: 4 walk frames x 4 directions (rows: down, left, right, up), 24x44 frames.
Brown hair, bright green t-shirt, dark grey pants, purple sun hat.
Output: kid_sheet_1x.png  (copy to game/assets/kid.png).  Needs Pillow."""
import sys
from PIL import Image, ImageColor

FW, FH, GROUND = 24, 44, 41          # frame size, and the row the feet touch

SKIN = ['#f6c9a2', '#e8b088', '#c98d66']
HAIR = ['#7a4a26', '#5a3418']
SHIRT = ['#3fd23c', '#2aa82e', '#7cf06a']      # base, shade, light
PANTS = ['#4b4e58', '#383b44', '#60646f']
SHOE = ['#e9e6dc', '#b9b4a6']                  # white sneakers
HAT = ['#8c52d4', '#6b3aa8', '#ab78ec']        # base, shade, light
BAND = '#4f2a85'
OUT = '#2e2420'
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
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < FW and 0 <= ny < FH and src.getpixel((nx, ny))[3] == 255:
                    put(im, x, y, OUT); break

def hat(im, cx, hy, d):
    """wide-brimmed sun hat: floppy brim, rounded crown, darker band. hy = head centre row."""
    by = hy - 4                                    # brim row
    if d in ('down', 'up'):
        oval(im, cx, by, 9.4, 2.8, HAT[0]); rect(im, cx - 9, by + 1, cx + 8, by + 2, HAT[1])
        for x in range(cx - 8, cx + 8): put(im, x, by - 2, HAT[2]) if x < cx else None
        oval(im, cx, by - 3, 5.8, 4.2, HAT[0])
        rect(im, cx - 5, by - 1, cx + 4, by - 1, BAND); rect(im, cx - 5, by, cx + 4, by, BAND)
        oval(im, cx - 2, by - 5, 2.6, 1.4, HAT[2])
    else:
        sx = 1 if d == 'right' else -1
        oval(im, cx + sx, by, 9.4, 2.7, HAT[0]); rect(im, cx + sx - 9, by + 1, cx + sx + 8, by + 2, HAT[1])
        oval(im, cx - sx, by - 3, 5.6, 4.2, HAT[0])
        rect(im, cx - sx - 5, by - 1, cx - sx + 4, by, BAND)
        oval(im, cx - sx - 1, by - 5, 2.4, 1.4, HAT[2])

def frame(d, f):
    im = Image.new('RGBA', (FW, FH), (0, 0, 0, 0))
    for x in range(6, 18): put(im, x, GROUND + 1, (0, 0, 0, 50))
    for x in range(8, 16): put(im, x, GROUND + 2, (0, 0, 0, 40))
    bob = 1 if f in (1, 3) else 0
    lift = [(0, 0), (2, 0), (0, 0), (0, 2)][f]
    cx = 12
    # --- legs: dark grey pants, white sneakers
    def leg(x, lift_px, w=3):
        y1 = GROUND - lift_px
        rect(im, x, y1 - 9, x + w - 1, y1 - 2, PANTS[0]); rect(im, x, y1 - 9, x, y1 - 2, PANTS[2]); rect(im, x + w - 1, y1 - 9, x + w - 1, y1 - 2, PANTS[1])
        rect(im, x, y1 - 1, x + w - 1, y1, SHOE[0]); rect(im, x, y1, x + w - 1, y1, SHOE[1])
    if d in ('down', 'up'):
        leg(cx - 5, lift[0]); leg(cx + 2, lift[1])
    else:
        a, b = (lift[0], lift[1]) if d == 'right' else (lift[1], lift[0])
        sx = 1 if d == 'right' else -1
        k = (1 if f in (1, 3) else 0) * sx
        leg(cx - 3 + k, a, 4); leg(cx - 1 - k, b, 4)
    top = GROUND - 19 + bob                        # top of the torso
    # --- torso (green tee) and shorts waist
    rect(im, cx - 5, top, cx + 4, top + 9, SHIRT[0])
    rect(im, cx - 5, top, cx - 5, top + 9, SHIRT[2]); rect(im, cx + 4, top, cx + 4, top + 9, SHIRT[1])
    rect(im, cx - 5, top + 9, cx + 4, top + 9, SHIRT[1])
    # --- arms: short sleeves, skin forearms, little swing
    sw = [0, 1, 0, -1][f]
    if d in ('down', 'up'):
        for sx in (-1, 1):
            ax = cx - 7 if sx < 0 else cx + 5
            s = sw * sx * -1
            rect(im, ax, top + 1, ax + 1, top + 3, SHIRT[0]); rect(im, ax, top + 4 + s, ax + 1, top + 8 + s, SKIN[0]); put(im, ax, top + 8 + s, SKIN[1]); put(im, ax + 1, top + 8 + s, SKIN[1])
    else:
        sx = 1 if d == 'right' else -1
        ax = cx - 1 + sw
        rect(im, ax - 1, top + 1, ax + 1, top + 3, SHIRT[0]); rect(im, ax - 1, top + 4, ax + 1, top + 8, SKIN[0]); rect(im, ax - 1, top + 8, ax + 1, top + 8, SKIN[1])
    # --- head
    hy = top - 6
    rect(im, cx - 1, top - 1, cx, top, SKIN[1])    # neck
    oval(im, cx, hy, 5.2, 5.4, SKIN[0])
    if d in ('down', 'up'):
        oval(im, cx - 5, hy + 1, 1.2, 1.6, SKIN[1]); oval(im, cx + 5, hy + 1, 1.2, 1.6, SKIN[1])
    # hair
    if d == 'up':
        oval(im, cx, hy, 5.4, 5.4, HAIR[0]); rect(im, cx - 4, hy + 3, cx + 3, hy + 4, HAIR[1])
        for x in range(cx - 3, cx + 3): put(im, x, hy + 1 + (x % 2), HAIR[1])
    else:
        if d == 'down':
            rect(im, cx - 5, hy - 3, cx + 4, hy - 1, HAIR[0])            # fringe under the brim
            rect(im, cx - 5, hy, cx - 5, hy + 2, HAIR[0]); rect(im, cx + 4, hy, cx + 4, hy + 2, HAIR[0])
            for x in range(cx - 4, cx + 4, 2): put(im, x, hy - 1, HAIR[1])
        if d in ('left', 'right'):
            sx = 1 if d == 'right' else -1
            rect(im, cx - 5, hy - 3, cx + 4, hy - 2, HAIR[0])
            oval(im, cx - sx * 3, hy + 1, 2.9, 4.6, HAIR[0])          # hair over the back of the head
    # face
    if d == 'down':
        rect(im, cx - 3, hy, cx - 3, hy + 1, EYE); rect(im, cx + 2, hy, cx + 2, hy + 1, EYE)
        put(im, cx - 4, hy + 2, CHEEK); put(im, cx + 3, hy + 2, CHEEK)
        rect(im, cx - 1, hy + 3, cx, hy + 3, '#a9503f')
    elif d in ('left', 'right'):
        sx = 1 if d == 'right' else -1
        ex = cx + sx * 3
        rect(im, ex, hy, ex, hy + 1, EYE); put(im, ex + sx, hy + 2, SKIN[1])
        put(im, ex - sx, hy + 2, CHEEK); put(im, ex + sx, hy + 3, '#a9503f')
    hat(im, cx, hy, d)
    outline(im)
    return im

def main(out):
    sheet = Image.new('RGBA', (FW * 4, FH * 4), (0, 0, 0, 0))
    for r, d in enumerate(('down', 'left', 'right', 'up')):
        for f in range(4): sheet.paste(frame(d, f), (f * FW, r * FH))
    sheet.save(out)
    big = sheet.resize((sheet.width * 6, sheet.height * 6), Image.NEAREST); big.save(out.replace('_1x', '_preview'))

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'kid_sheet_1x.png')
