"""Fishing poses: 3 poses (cast, hold, reel) x 4 directions, 48x60 per frame. The rod and line are drawn in-game.
Run:  python3 gen_fish.py <outdir>"""
import sys
from PIL import Image
import gen, gen2
from gen_chop import base, arm, finish, OW, OH, OX, OY
from gen2 import front, back, side

SIDE = [dict(h=(27, 30), l=(-1, 0)), dict(h=(31, 35), l=(1, 0)), dict(h=(29, 31), l=(0, 0))]
FB   = [dict(h=(33, 30), l=(0, 0)),  dict(h=(31, 37), l=(0, 0)), dict(h=(32, 33), l=(0, 0))]

def frame_side(i):
    s = SIDE[i]; c = base(side, s['l']); sh = (22 + s['l'][0], 34); h = s['h']
    arm(c, (sh[0] + 3, sh[1]), (h[0] - 2, h[1] + 2), far=True)
    arm(c, sh, h)
    return finish(c)

def frame_fb(fn, i):
    s = FB[i]; c = base(fn, s['l']); h = s['h']
    arm(c, (OX + 11, OY + 26), (h[0] - 3, h[1] + 2), far=True)
    arm(c, (OX + 24, OY + 26), h)
    return finish(c)

if __name__ == '__main__':
    out = sys.argv[1]
    fr = {'down': [frame_fb(front, i) for i in range(3)], 'up': [frame_fb(back, i) for i in range(3)],
          'right': [frame_side(i) for i in range(3)]}
    fr['left'] = [im.transpose(Image.FLIP_LEFT_RIGHT) for im in fr['right']]
    order = ['down', 'left', 'right', 'up']
    sheet = Image.new('RGBA', (OW * 3, OH * 4), (0, 0, 0, 0))
    for r, d in enumerate(order):
        for f in range(3): sheet.alpha_composite(fr[d][f], (f * OW, r * OH))
    sheet.save(f'{out}/fish_sheet_1x.png')
    S = 5; prev = Image.new('RGBA', (OW * S * 3 + 40, OH * S * 4 + 50), (90, 140, 70, 255))
    for r, d in enumerate(order):
        for f in range(3): prev.alpha_composite(fr[d][f].resize((OW * S, OH * S), Image.NEAREST), (10 + f * (OW * S + 10), 10 + r * (OH * S + 10)))
    prev.save(f'{out}/fish_preview.png'); print('ok')
