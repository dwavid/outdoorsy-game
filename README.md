# Outdoorsy

A cozy top-down pixel-art game about enjoying the outdoors, in the spirit of Pokémon and Zelda.
You play a bearded wanderer in a flannel shirt, exploring a meadow with ponds, trails, groves and a campsite.

## Play

No build step. Either open `game/index.html` in a browser, or serve the folder:

```
cd game && python3 -m http.server 8000   # then visit http://localhost:8000
```

Arrow keys / WASD to walk, hold Shift to run, **E** (or Space) to interact. When more than one thing is possible where you stand (say, stacking firewood and cooking a fish at camp), the prompt shows the selected one and **Q** switches to the next.

## Playing the baby

Press **Tab** (or **C**) to cycle through the grownup, the baby toddler and the 9-year-old kid (not while you're in the middle of chopping, fishing, etc.). Whoever you aren't playing keeps themselves busy:

- **Daytime:** Dad wanders, skips rocks or relaxes on his stump at camp; the kid wanders, skips rocks, swims and jumps off rocks and logs; the toddler wanders, chases frogs into the pond and runs after butterflies (no net).
- **Dark, before 10 PM:** they sit round the campfire on stumps, poking it with sticks if it's lit.
- **10 PM to 6 AM:** asleep in the tent. Switch to a sleeper and they wake up and come out.


The toddler is slower (hold Shift to toddle faster), and wears a diaper. His small butterfly net only comes out when he is in the butterfly meadow while the butterflies are up, and that is when he squints and laughs. His goals:

1. **Find the flower meadow.** It's a big open field full of flowers, a little west of the trailhead (follow the trail west from the first bend).
2. **Catch 5 butterflies.** Press **E** to swing the net. Butterflies flutter and rest on the flowers, and dart away if you run up on them, so sneak up. They sleep at night and hide from the rain.
3. Press **Tab** to switch back to another character.

## Playing the kid

The third character is a 9-year-old with brown hair, a bright green t-shirt, dark grey pants and a purple panama hat. He has no fixed goals, but he can:

- **Dig for worms** (**E** on soft ground, no camp needed) and **fish** (same controls as Dad). Worms and fish are shared with Dad, so the kid can dig the bait for Dad's campfire goal.
- **Collect rocks and feathers** that lie around the meadow: smooth river stones (near water), speckled granite, rare quartz crystals, and sparrow, blue jay, cardinal and rare hawk feathers. Walk up and press **E**. Items glint now and then so they are easy to spot.
- Press **K** to open his collection (what he has found of each kind). Collected items are remembered in the browser.
- **Q** switches between the actions available where he stands, as it does for Dad.

## Foraging

All three characters can forage the berries and mushrooms growing around the meadow (mushrooms stick close to trees and dead wood). Walk up to one, then **E** to do the selected thing and **Q** to switch between looking closely and eating it.

- Looking closely names it, gives an identifying clue and adds it to the **foraging journal** (**F**: berries, then mushrooms, then close). The description stays on screen until you eat it, walk away or press **Esc**.
- Nothing tells you what is safe. Eat one to find out, and the journal (shared by all three) remembers the result.
- Eat a toxic one and you double over and puke; the puddle stays on the ground for 30 seconds. Eaten patches grow back after a game day or a night in the tent.

## Hunting

Press **H** (not while you're chopping, fishing, etc.) to switch to hunting mode. The view changes to a fixed first-person look across the meadow, and animals wander past from the left and right.

- **Aim** with the mouse or the arrow keys / WASD (hold **Shift** for slow, steady aim). **E**, Space or a click shoots. **Q** (or **1** / **2**) switches weapon. **J** opens your hunting log. **H** or **Esc** leaves.
- **Bow and arrow** works on every animal, but it is slow to ready and the arrow takes a moment to fly (longer the farther away the animal is), so lead moving targets. **Slingshot** is quick but only works on small critters (rabbit, squirrel, chipmunk, grouse). Hit a deer, bear, elk or moose with it and the game asks, "Are you trying to get killed?!" while the animal bolts.
- The **baby** can only use the slingshot; Dad and the kid can use either.
- Animals are infrequent and move at different speeds (grouse fly fast, moose plod). The rarer the animal, the less often it appears: rabbits, squirrels and chipmunks are common, then grouse and deer, and bears, elk, moose and a legendary white stag are very rare. Time of day matters (deer and elk like dawn and dusk, bears come out at night).

## How it starts

You arrive at a trailhead with a tent in your pack and no camp set up. The day's goals, in order:

1. **Set up camp.** Explore, then press **E** to check whether the spot you're standing on is a good place to camp. A good spot is open,
   off the trail, reasonably near water (but not at its edge) and has some trees around for shelter. Press **E** again to pitch the tent.
2. **Stack firewood.** Only dead standing trees, leaning trees and fallen logs can be chopped (stand next to one and press **E**).
   Carry the wood back to the firewood pile at camp and press **E** next to it to stack it. The pile holds up to 30; stack 10 to finish the goal.
3. **Dig up worms.** Press **E** on soft ground (facing away from the water) to dig. Damp ground near water gives the most worms. Dig up 5.
4. **Build a campfire** once it's early evening (about 5 PM). It uses 4 firewood from the pile. Then catch a fish and cook it over the fire.

**Fishing:** you need worms for bait; each cast uses one. Stand at the water's edge facing the pond and hold **E** to wind up a cast and release to throw it.
The farther you cast, the deeper the water, and deeper water holds bigger fish (bass, catfish, a rare golden trout). When the bobber dips and a **!** pops up,
press **E** to hook the fish, then hold **E** to reel it in (the longer the cast, the longer it takes). When the fish pulls hard (a red **!**, a red line, a warning sound and the strain bar flashing),
let go of **E**: keep reeling through a hard pull for more than 2-3 seconds and the line snaps. Bigger and rarer fish pull harder and more often.
Walking away or **Esc** reels the line in. Press **J** for your fishing journal (counts and personal-best weights, saved in the browser).

**Time and weather:** a day lasts 10 real minutes, starting at dawn. Dusk and night are dark (your campfire and a small headlamp glow light the way),
so set up camp before dark. Weather drifts between clear, cloudy, a light drizzle and rain (heavier weather brings darker skies), and may have changed by the time you wake in the tent. Trout bite best at dawn and dusk, catfish come out at night,
and rain makes fish bite sooner but damp wood makes the fire slower to light.

**Baby fishing:** the toddler digs up his own worms (all three characters share them) and fishes with a stick, a bit of line and a hook. He can only reach the shallows, and only catches bluegill.

**The creek:** a moving stream runs across the north of the map (the north-east trail leads to it). It has deep pools, boulders with eddies behind them, and shallow riffles you can wade across. Only rainbow and brook trout live there, and the bigger ones lie in the deep pools. The toddler's bluegill stay in the ponds.

**Cooking:** once the campfire is lit, stand next to it with a fish and press **E** to cook it on a stick and eat it. Fish are cooked in the order you caught them.

**Wildlife:** birds, squirrels, frogs and deer wander the meadow and flee if you get close. At night a raccoon may visit camp for your fish: walk up to scare it off.

**Sound:** all synthesised in the browser (wind, water, rain, fire, birds, crickets, frogs and effects). **M** mutes.

## Layout

- `game/` – the game (plain HTML5 canvas + JavaScript)
  - `js/world.js` – seeded world generation (ponds, trails, dense forest with glades, dead wood, scatter), collision and camp-spot judging
  - `js/hunting.js` – hunting mode (first-person view, crosshair, projectiles and the rarity table)
  - `js/foraging.js` – berry and mushroom species, their pixel art, where they grow, and the journal
  - `js/butterflies.js` – the meadow butterflies (flutter, rest, startle, get caught)
  - `js/audio.js` – Web Audio synthesised ambience and effects; `js/env.js` – day/night clock, weather and lighting; `js/wildlife.js` – critters; `js/animals.js` – draws the animal sprites for both the meadow and hunting
  - `js/main.js` – game loop, input, camera, rendering, depth sorting and the camp-setting flow
  - `assets/` – generated art: `tiles.png`, `objects.png`, `player.png`, `baby.png`, `kid.png`, `animals.png/js`, `catches.png/js`, `sit.png`, `puke.png/js`, `world.js/json`
- `art/` – the generators for that art (Python + Pillow)
  - `art/character/` – the Wanderer sprite: 4 directions x 4 walk frames (`gen.py`, `gen2.py`); the toddler (`gen_baby.py`); the kid (`gen_kid.py`); their sitting and being-sick poses (`gen_sit.py`, `gen_puke.py`, run last); their shared shading (`sprite.py`)
  - `art/animals/gen_animals.py` – all the animals (wildlife and hunting), shaded like the characters
  - `art/fish/gen_catches.py` – what you pull out of the pond: each fish species and the old boot
  - `art/tiles/gen_tiles.py` – ground tiles (grass, dirt, animated water, auto-tiled edges) and objects (trees, bushes, rocks, campfire…)

## Regenerating the art

```
pip install pillow
python3 art/character/gen2.py art/character && cp art/character/walk_sheet_1x.png game/assets/player.png
python3 art/character/gen_baby.py art/character/baby_sheet_1x.png && cp art/character/baby_sheet_1x.png game/assets/baby.png
python3 art/character/gen_kid.py art/character/kid_sheet_1x.png && cp art/character/kid_sheet_1x.png game/assets/kid.png
python3 art/character/gen_sit.py
python3 art/character/gen_puke.py
python3 art/tiles/gen_tiles.py
```

## Art style

Clean, flat-ish tones in the spirit of classic handheld RPGs: a few tones per material, hard tone bands
instead of dithering, light from the top-left, and a few small details for character. Foliage is built from
overlapping leaf tufts and boughs with sunlit crowns and deep, cool shadows.
