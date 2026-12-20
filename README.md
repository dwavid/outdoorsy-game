# Outdoorsy

A cozy top-down pixel-art game about enjoying the outdoors, in the spirit of Pokémon and Zelda.
You play a bearded wanderer in a flannel shirt, exploring a meadow with ponds, trails, groves and a campsite.

## Play

No build step. Either open `game/index.html` in a browser, or serve the folder:

```
cd game && python3 -m http.server 8000   # then visit http://localhost:8000
```

Arrow keys / WASD to walk, hold Shift to run, **E** (or Space) to interact.

## How it starts

You arrive at a trailhead with a tent in your pack and no camp set up. Explore, then press **E** to check
whether the spot you're standing on is a good place to camp. A good spot is flat and open, off the trail,
near fresh water (but not at its edge) and has trees nearby for shelter and firewood. Once you find one,
press **E** again to pitch the tent. The fire needs 3 firewood, and only dead standing trees, leaning trees and
fallen logs can be chopped (stand next to one and press **E**). Once you have the wood, walk to the fire pit and
press **E** to build the fire.

**Fishing:** stand at the water's edge facing the pond and hold **E** to wind up a cast and release to throw it (the longer you hold, the farther it lands). Watch the bobber; when it
dips and a **!** pops up, press **E** to hook the fish. Walking away or **Esc** reels the line in.

**Cooking:** once the campfire is lit, stand next to it with a fish and press **E** to cook it on a stick and eat it.

## Layout

- `game/` – the game (plain HTML5 canvas + JavaScript)
  - `js/world.js` – seeded world generation (ponds, trails, dense forest with glades, dead wood, scatter), collision and camp-spot judging
  - `js/main.js` – game loop, input, camera, rendering, depth sorting and the camp-setting flow
  - `assets/` – generated art: `tiles.png`, `objects.png`, `player.png`, `world.js/json`
- `art/` – the generators for that art (Python + Pillow)
  - `art/character/` – the Wanderer sprite: 4 directions x 4 walk frames (`gen.py`, `gen2.py`)
  - `art/tiles/gen_tiles.py` – ground tiles (grass, dirt, animated water, auto-tiled edges) and objects (trees, bushes, rocks, campfire…)

## Regenerating the art

```
pip install pillow
python3 art/character/gen2.py art/character && cp art/character/walk_sheet_1x.png game/assets/player.png
python3 art/tiles/gen_tiles.py
```

## Art style

Clean, flat-ish tones in the spirit of classic handheld RPGs: a few tones per material, hard tone bands
instead of dithering, light from the top-left, and a few small details for character.
