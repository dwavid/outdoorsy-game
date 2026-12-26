"""What comes up on the fishing line: one small sprite per species (and the old boot), sized against the grownup.
The art is drawn side on, head to the left; fish are turned head up to hang from the line.

Run from anywhere:  python3 art/fish/gen_catches.py
Writes game/assets/catches.png and catches.js.  Needs Pillow."""
import json, os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'assets')
def C(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (255,)

# head to the left in every sprite
ART = {
 'Perch': ("""
.....dddd....
...bbbbbbb..f
.bmBmmBmmBmff
bemBmmBmmBmmf
.wwwwwwwwwwff
...ff...f...f
""", dict(d='6f7f1e', b='7a8a1c', m='c8c23c', B='2b3a12', w='f4e8b0', f='ea8420', e='140c06')),
 'Bluegill': ("""
....ddd...
..bbbbbbd.
.bmmmmmmbd.t
bemmgmBmmbtt
ccmmgmBmBmtt
.ooowwwwm.tt
..ooowww...t
...f..dd....
""", dict(d='47604a', b='55745a', m='8fac7a', B='5c7c58', g='101820', c='3a9ac4', o='f29428', w='f0e4ac', t='6b8862', f='c45a14', e='140c06')),
 'Rainbow trout': ("""
.......dd.......
....bbbbbbbb...t
..bbkbbkbbkbbbtt
.bebbbbkbbbkbbtt
bpppppppppppppt.
.wwwwwwwwwwww.tt
...ww..p..p....t
""", dict(d='7c9078', b='7c9078', k='2b3a12', e='140c06', p='e2708a', w='e4ecee', t='94a890')),
 'Brook trout': ("""
.......dd.......
....bbbbbbbb...t
..bbmbbmbmmbbbtt
.bebrbbmbrbbmbtt
bbbbbuBbbbuBbbt.
.oooooooooooo.tt
..wff..ff..f...t
""", dict(d='2f4a2c', b='3a5a34', m='a8b86a', r='e0342c', u='5a8ad8', B='e0342c', e='140c06', o='e87028', w='f4ead8', f='f08838', t='4a6a3c')),
 'Largemouth bass': ("""
.......ddd..dd....
.....bbbbbbbbbb...
...bbbbbbbbbbbbb.t
..bebbmmmmmmmmmmtt
.mmmmBBmBBBmBBBBtt
kkkkwBmwwBBwwBwmtt
.wwwwwwwwwwwwww.tt
...wwwwwwwww....t.
......f...f.......
""", dict(d='4f7a2c', b='31521f', m='68963a', B='1c3216', k='241008', w='e4dec8', t='4f7a2c', f='4f7a2c', e='f4d040')),
 'Catfish': ("""
..........dd............
.........ddd...........t
.......bbbbbbbbb......tt
..bbbbbbbbbbbbbbbbb..tt.
.bbebbbbbbbbbbbbbbbbttt.
.bbbbmmmmmmmmmmmmmmmtt..
..wwwwwwwwwwwwwwwmm.ttt.
...wwwwwwwwwwww......ttt
........f....aaaa......tt
""", dict(d='2b303c', b='3a4050', m='5a6478', w='d8d0bc', t='353b4a', a='353b4a', f='353b4a', e='f4d040')),
 'Golden trout': ("""
.....dd......
...ggggggg..t
.gggggkgkkgtt
gegrrBrrBrrrt
.yyyyyyyyyytt
..ooooooooo.t
....r...r....
""", dict(d='ea8420', g='f2aa18', k='241008', e='140c06', r='dc4424', B='5c7c58', y='ffe060', o='ea8420', t='f08c18')),
 'Old boot': ("""
.....cccccc.
.....hhhhhh.
.....lLllLg.
.....lLllLg.
....llLllgl.
..llllllllg.
lhhlllllllll
lllllllllldd
kssssssssssk
s.s.s...sssk
""", dict(c='3a2414', h='b07c44', l='7a4c24', L='e0cc94', g='388036', d='4c2c16', s='2a201a', k='14100c')),
}
def sprite(name):
    art, pal = ART[name]; rows = art.strip('\n').split('\n'); w = max(map(len, rows))
    im = Image.new('RGBA', (w + 2, len(rows) + 2)); px = im.load()
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c != '.': px[x + 1, y + 1] = C(pal[c])
    edge = {}
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3]: continue
            n = [px[i, j] for i, j in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)) if 0 <= i < im.width and 0 <= j < im.height and px[i, j][3]]
            if n: edge[x, y] = tuple(int(v * 0.3) + 6 for v in n[0][:3]) + (255,)
    for p, c in edge.items(): px[p] = c
    if name == 'Catfish':                            # thin whiskers, added after the outline so they stay fine
        pad = Image.new('RGBA', (im.width + 1, im.height + 1)); pad.alpha_composite(im, (1, 0)); q = pad.load()
        for p in ((2,4),(1,3),(0,2),(0,1), (2,7),(1,8),(1,9), (5,9),(5,10)): q[p] = C('20242e')
        return pad
    return im

def build():
    ims = {}
    for name in ART:
        im = sprite(name)
        ims[name] = im if name == 'Old boot' else im.transpose(Image.ROTATE_270)     # quarter turn clockwise: head up
    atlas = Image.new('RGBA', (sum(i.width + 1 for i in ims.values()), max(i.height for i in ims.values())), (0, 0, 0, 0))
    meta, x = {}, 0
    for name, im in ims.items():
        atlas.paste(im, (x, 0)); meta[name] = dict(x=x, w=im.width, h=im.height); x += im.width + 1
    atlas.save(os.path.join(OUT, 'catches.png'))
    with open(os.path.join(OUT, 'catches.js'), 'w') as fh: fh.write('window.CATCH_META = ' + json.dumps(meta) + ';\n')

if __name__ == '__main__':
    build()
