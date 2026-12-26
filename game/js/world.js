// World generation: deterministic from a seed, so the map is the same every run.
// Produces ground tiles (grass / water / path), placed objects and collision rects.
(function () {
  'use strict';
  const T = 32;
  const W = 80, H = 60;
  const GRASS = 0, WATER = 1, PATH = 2;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Collision footprints (in px, relative to the object's anchor on the ground).
  const FOOT = {
    oak: [-6, -8, 12, 8], oak2: [-6, -8, 12, 8], oak3: [-6, -8, 12, 8],
    pine: [-5, -8, 10, 8], pine2: [-5, -8, 10, 8],
    dead1: [-6, -8, 12, 8], dead2: [-6, -8, 12, 8],
    lean_dead_r: [-6, -8, 12, 8], lean_dead_l: [-6, -8, 12, 8], lean_half_r: [-6, -8, 12, 8], lean_half_l: [-6, -8, 12, 8],
    log_a: [-32, -9, 64, 9], log_v: [-7, -40, 14, 40],
    bush: [-13, -9, 26, 9], bush_berry: [-13, -9, 26, 9],
    rock: [-14, -9, 28, 9], stump: [-5, -6, 10, 6],
    campfire: [-13, -9, 26, 9], firepit: [-13, -9, 26, 9],
    tent: [-24, -10, 48, 10],
  };

  // Only dead, leaning and fallen wood can be chopped for firewood.
  const CHOP = {
    dead1: { wood: 2, hits: 4, left: 'stump' }, dead2: { wood: 2, hits: 4, left: 'stump' },
    lean_dead_r: { wood: 3, hits: 5, left: 'stump' }, lean_dead_l: { wood: 3, hits: 5, left: 'stump' },
    lean_half_r: { wood: 3, hits: 5, left: 'stump' }, lean_half_l: { wood: 3, hits: 5, left: 'stump' },
    log_a: { wood: 4, hits: 6, left: 'chips' }, log_v: { wood: 3, hits: 5, left: 'chips' },
  };
  const isLiving = t => /^(oak|pine)/.test(t);

  function buildWorld(seed) {
    const rand = mulberry32(seed || 1337);
    const ground = new Uint8Array(W * H);
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : ground[y * W + x];
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) ground[y * W + x] = v; };

    // ---- ponds
    function pond(cx, cy, rx, ry, seedShift) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const wob = 0.28 * Math.sin(x * 1.3 + seedShift) + 0.22 * Math.cos(y * 1.7 + seedShift * 2) + 0.12 * Math.sin((x + y) * 0.9);
        if (d + wob * 0.55 < 1) set(x, y, WATER);
      }
    }
    pond(23, 23, 8.5, 5.5, 1.0);
    pond(65, 43, 10, 4.8, 3.1);   // the little pond stretches east along the trail
    // tidy: no lonely water tiles / single-tile land nooks (keeps the autotiling clean)
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const n = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)].filter(v => v === WATER).length;
        const v = at(x, y);
        if (v === WATER && n <= 1) set(x, y, GRASS);
        else if (v === GRASS && n >= 3) set(x, y, WATER);
      }
    }

    // ---- paths (wobbly 2-wide trails between points of interest)
    const spawn = { x: 41, y: 50 };
    function trail(pts) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const x = x0 + (x1 - x0) * t + Math.sin(t * 5 + i) * 0.5;
          const y = y0 + (y1 - y0) * t + Math.cos(t * 4 + i * 2) * 0.5;
          for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
            const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy;
            if (at(tx, ty) === GRASS) set(tx, ty, PATH);
          }
        }
      }
    }
    trail([[41, 51], [41, 44], [42, 38]]);                            // from the trailhead up to a junction
    trail([[42, 38], [36, 33], [30, 31], [26, 31.5]]);                // west to the big pond
    trail([[42, 38], [52, 33], [60, 29], [66, 23], [69, 16]]);        // north-east through the meadow
    trail([[42, 40], [48, 44], [53, 49], [58, 48]]);                  // south-east to the little pond
    trail([[41, 46], [36, 46.5], [31, 46]]);                          // west to the flower meadow (baby's butterfly spot)
    // tidy single path tiles
    for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (at(x, y) !== PATH) continue;
      const n = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)].filter(v => v === PATH).length;
      if (n <= 1) set(x, y, GRASS);
    }

    // ---- objects
    const objects = [];         // sprites that get depth-sorted
    const flats = [];           // flowers etc. drawn flat on the ground
    const rects = [];           // collision rects in px
    const trees = [];           // trunk positions in px, for judging camp spots

    const grid = new Map();                       // spatial hash (3-tile cells) so spacing checks stay fast
    const cellKey = (cx, cy) => cx * 1000 + cy;
    function near(x, y, r) {
      const cx = Math.floor(x / 3), cy = Math.floor(y / 3);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const l = grid.get(cellKey(cx + dx, cy + dy)); if (!l) continue;
        for (const p of l) if ((p.x - x) ** 2 + (p.y - y) ** 2 < (p.r + r) ** 2) return true;
      }
      return false;
    }
    function remember(x, y, r) {
      const k = cellKey(Math.floor(x / 3), Math.floor(y / 3)); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push({ x, y, r });
    }
    function clearAround(tx, ty, rad) {
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        const v = at(Math.floor(tx) + dx, Math.floor(ty) + dy);
        if (v !== GRASS) return false;
      }
      return true;
    }
    function add(type, tx, ty, r, pad) {
      if (tx < 0.5 || ty < 0.5 || tx > W - 0.5 || ty > H - 0.5) return false;
      if (!clearAround(tx, ty, pad === undefined ? 1 : pad)) return false;
      if (near(tx, ty, r)) return false;
      if (Math.hypot(tx - spawn.x, ty - spawn.y) < 3) return false;
      const px = tx * T, py = ty * T;
      const obj = { type, x: px, y: py };
      objects.push(obj);
      if (isLiving(type) || CHOP[type]) trees.push(obj);
      const f = FOOT[type];
      if (f) { obj.rect = { x: px + f[0], y: py + f[1], w: f[2], h: f[3] }; rects.push(obj.rect); }
      remember(tx, ty, r);
      return true;
    }
    // Forest density: thick woods with open glades (mostly ringing the ponds so there are places to camp),
    // dense right to the map edge.
    // Glades: some sit 5-8 tiles from water (the camp-worthy ones), the rest are open meadows.
    const glades = [];
    {
      const wt = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ground[y * W + x] === WATER) wt.push([x + 0.5, y + 0.5]);
      const waterDist = (x, y) => { let d = 1e9; for (const [wx, wy] of wt) d = Math.min(d, Math.hypot(wx - x, wy - y)); return d; };
      const far = (x, y, gap) => glades.every(g => Math.hypot(g[0] - x, g[1] - y) > gap);
      for (let i = 0; i < 6000 && glades.length < 13; i++) {
        const x = 9 + rand() * (W - 18), y = 9 + rand() * (H - 18), wd = waterDist(x, y);
        if (wd < 5.5 || wd > 8 || Math.hypot(x - spawn.x, y - spawn.y) < 10 || !far(x, y, 13)) continue;
        if (at(Math.floor(x), Math.floor(y)) !== GRASS) continue;
        glades.push([x, y, 6]);
      }
      for (let i = 0; i < 4000 && glades.length < 19; i++) {
        const x = 9 + rand() * (W - 18), y = 9 + rand() * (H - 18);
        if (waterDist(x, y) < 9 || Math.hypot(x - spawn.x, y - spawn.y) < 9 || !far(x, y, 11)) continue;
        glades.push([x, y, 4.5]);
      }
    }
    const MEADOW = { x: 30, y: 46, r: 5.5 };                                    // a big open flower meadow, kept clear of trees
    glades.push([MEADOW.x, MEADOW.y, MEADOW.r]);
    function density(tx, ty) {
      const edge = Math.min(tx, ty, W - tx, H - ty);
      if (edge < 6) return 1;
      const n = (Math.sin(tx * 0.17 + 1) + Math.sin(ty * 0.15 + 2) + Math.sin((tx + ty) * 0.09 + 3) + Math.sin((tx - ty) * 0.11)) / 4;
      let f = 0.8 + 0.3 * n;
      for (const [gx, gy, gr] of glades) { if (!gr) continue; const d = Math.hypot(tx - gx, ty - gy); if (d < gr + 1.5) f -= 1.6 * Math.min(1, (gr + 1.5 - d) / 1.5); }
      return Math.max(0, Math.min(1, f));
    }
    const spot = () => [3 + rand() * (W - 6), 3 + rand() * (H - 6)];

    // dead, leaning and fallen wood first, so it claims its spots before the living trees fill in around it
    function scatterWood(types, count, r, minDensity) {
      let n = 0, tries = 0;
      while (n < count && tries++ < 3000) {
        const [tx, ty] = spot(); if (density(tx, ty) < minDensity) continue;
        if (add(types[Math.floor(rand() * types.length)], tx, ty, r, 1)) n++;
      }
    }
    scatterWood(['log_a', 'log_v'], 22, 1.5, 0.35);
    scatterWood(['lean_dead_r', 'lean_dead_l', 'lean_half_r', 'lean_half_l'], 22, 1.0, 0.35);
    scatterWood(['dead1', 'dead2'], 20, 0.9, 0.35);

    for (let i = 0; i < 26000; i++) {
      const [tx, ty] = spot();
      if (rand() > density(tx, ty)) continue;
      const pine = Math.sin(tx * 0.09 + 0.5) * Math.cos(ty * 0.08 + 1.2) + (rand() - 0.5) * 0.35 > 0.05;
      // (the 4% 'oak' branch keeps the seeded sequence, and so the map, as it was before the autumn oak was removed)
      const type = pine ? (rand() < 0.55 ? 'pine' : 'pine2')
                        : (rand() < 0.04 ? 'oak' : ['oak', 'oak2', 'oak3'][Math.floor(rand() * 3)]);
      add(type, tx, ty, 0.62, 1);
    }

    // bushes, rocks, stumps
    let tries = 0, n = 0;
    while (n < 60 && tries++ < 2500) { const [tx, ty] = spot(); if (density(tx, ty) < 0.7 && add(rand() < 0.35 ? 'bush_berry' : 'bush', tx, ty, 1.0, 1)) n++; }
    tries = 0; n = 0;
    while (n < 24 && tries++ < 2500) { const [tx, ty] = spot(); if (density(tx, ty) < 0.7 && add('rock', tx, ty, 1.1, 1)) n++; }
    tries = 0; n = 0;
    while (n < 7 && tries++ < 1500) { const [tx, ty] = spot(); if (density(tx, ty) < 0.7 && add('stump', tx, ty, 1.0, 1)) n++; }

    // flowers & mushrooms (walk-through)
    const flowerKinds = ['flower_white', 'flower_yellow', 'flower_pink', 'flower_blue'];
    for (let i = 0; i < 520; i++) {
      const tx = 2 + rand() * (W - 4), ty = 2 + rand() * (H - 4);
      if (at(Math.floor(tx), Math.floor(ty)) !== GRASS) continue;
      if (near(tx, ty, 0.2)) continue;
      // flowers like meadows: cluster around a few hot-spots
      const hot = Math.sin(tx * 0.21) * Math.cos(ty * 0.17) + Math.sin(tx * 0.07 + ty * 0.11);
      if (hot < 0.15 && rand() < 0.8) continue;
      flats.push({ type: rand() < 0.07 ? 'mushroom' : flowerKinds[Math.floor(rand() * 4)], x: tx * T, y: ty * T });
    }

    // the meadow is carpeted with flowers (butterflies live here)
    for (let i = 0; i < 260; i++) {
      const a = rand() * 6.283, d = Math.sqrt(rand()) * (MEADOW.r + 0.5), tx = MEADOW.x + Math.cos(a) * d, ty = MEADOW.y + Math.sin(a) * d * 0.85;
      if (at(Math.floor(tx), Math.floor(ty)) !== GRASS) continue;
      flats.push({ type: flowerKinds[Math.floor(rand() * 4)], x: tx * T, y: ty * T });
    }
    // ---- the creek, cut through afterwards so the rest of the seeded map stays as it was
    const river = window.createRiver(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (river.depth[y * W + x]) set(x, y, WATER);
    trail([[69, 16], [66.5, 12]]);                                   // the north-east trail carries on down to the crossing
    {
      // clear what now stands in the water, and hold the tall trees back from the near bank so the creek can be seen
      const inWay = o => {
        const { p, d } = river.nearest(o.x, o.y);
        const margin = o.y > p.y && isLiving(o.type) ? 3.2 * T : 1.1 * T;
        const r = o.rect, onIt = (x, y) => at(Math.floor(x / T), Math.floor(y / T));
        return d < p.half + margin || (r && [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].some(([x, y]) => onIt(x, y) === WATER)) || onIt(o.x, o.y - 1) === PATH;
      };
      for (let i = objects.length - 1; i >= 0; i--) {
        const o = objects[i]; if (!inWay(o)) continue;
        objects.splice(i, 1);
        if (o.rect) rects.splice(rects.indexOf(o.rect), 1);
        const j = trees.indexOf(o); if (j >= 0) trees.splice(j, 1);
      }
      for (let i = flats.length - 1; i >= 0; i--) if (at(Math.floor(flats[i].x / T), Math.floor(flats[i].y / T)) !== GRASS) flats.splice(i, 1);
    }
    for (const r of river.rocks) { r.rect = { x: r.x - r.r, y: r.y - 7, w: r.r * 2, h: 9 }; objects.push(r); rects.push(r.rect); }
    objects.sort((a, b) => a.y - b.y);
    flats.sort((a, b) => a.y - b.y);

    // ---- collision lookup
    const buckets = new Map();
    function insertRect(r) {
      for (let ty = Math.floor(r.y / T); ty <= Math.floor((r.y + r.h) / T); ty++)
        for (let tx = Math.floor(r.x / T); tx <= Math.floor((r.x + r.w) / T); tx++) {
          const k = ty * W + tx; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(r);
        }
    }
    for (const r of rects) insertRect(r);
    function blocked(x, y, w, h) {
      if (x < 8 || y < 8 || x + w > W * T - 8 || y + h > H * T - 8) return true;
      const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 1) / T), y0 = Math.floor(y / T), y1 = Math.floor((y + h - 1) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (ground[ty * W + tx] === WATER && !river.ford[ty * W + tx]) return true;   // the riffles can be waded
        const list = buckets.get(ty * W + tx);
        if (list) for (const r of list) if (x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y) return true;
      }
      return false;
    }

    // ---- camping: where is a good place to pitch a tent and build a fire?
    const waterTiles = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ground[y * W + x] === WATER) waterTiles.push({ x: x + 0.5, y: y + 0.5 });
    // The camp is laid out around the player's feet: tent to the left, fire pit to the right.
    const CAMP = { tent: [-30, -4], fire: [30, 4], pile: [16, -26], hw: 52, up: 34, down: 26 };
    function evalCamp(px, py) {
      const x0 = px - CAMP.hw, x1 = px + CAMP.hw, y0 = py - CAMP.up, y1 = py + CAMP.down;
      let clear = true, offTrail = true;
      for (let ty = Math.floor(y0 / T); ty <= Math.floor(y1 / T); ty++) for (let tx = Math.floor(x0 / T); tx <= Math.floor(x1 / T); tx++) {
        const g = at(tx, ty);
        if (g === -1 || g === WATER) clear = false;
        if (g === PATH) offTrail = false;
      }
      for (const r of rects) if (x0 - 3 < r.x + r.w && x1 + 3 > r.x && y0 - 3 < r.y + r.h && y1 + 3 > r.y) { clear = false; break; }
      // a tree standing just south would hang its canopy over the tent
      for (const t of trees) if (Math.abs(t.x - px) < CAMP.hw + 8 && t.y > py && t.y < py + CAMP.down + 50) { clear = false; break; }
      let water = Infinity;
      for (const w of waterTiles) water = Math.min(water, Math.hypot(w.x * T - px, w.y * T - py) / T);
      let near = 0, close = 0;
      for (const t of trees) { const d = Math.hypot(t.x - px, t.y - py) / T; if (d < 11) near++; if (d < 3) close++; }
      const waterOk = water >= 3 && water <= 16;
      const shelterOk = near >= 3 && close <= 4;
      const checks = [
        { id: 'clear', ok: clear, good: 'Flat, open ground with room for a tent and a fire', bad: 'Not enough room here: trees, rocks, bushes or water are in the way' },
        { id: 'trail', ok: offTrail, good: 'Off the trail, so nobody trips over your tent', bad: 'This is on the trail, so move off to the side' },
        { id: 'water', ok: waterOk, good: 'Fresh water close by, but not right at the edge',
          bad: water < 3 ? 'Too close to the water: the ground would be damp and buggy' : 'Too far from water: it would be a long walk for a drink' },
        { id: 'shelter', ok: shelterOk, good: 'Trees nearby for shelter and firewood',
          bad: near < 3 ? 'Too exposed: you want some trees nearby for shelter and firewood' : 'Too crowded: too many trees close overhead' },
      ];
      return { ok: checks.every(c => c.ok), checks };
    }
    function addObject(type, x, y, extra) {
      const o = Object.assign({ type, x, y }, extra || {});
      objects.push(o); objects.sort((a, b) => a.y - b.y);
      const f = FOOT[type];
      if (f) { o.rect = { x: x + f[0], y: y + f[1], w: f[2], h: f[3] }; rects.push(o.rect); insertRect(o.rect); }
      return o;
    }
    function removeObject(o) {
      const i = objects.indexOf(o); if (i >= 0) objects.splice(i, 1);
      const j = trees.indexOf(o); if (j >= 0) trees.splice(j, 1);
      if (o.rect) {
        const k = rects.indexOf(o.rect); if (k >= 0) rects.splice(k, 1);
        for (const list of buckets.values()) { const m = list.indexOf(o.rect); if (m >= 0) list.splice(m, 1); }
      }
    }
    // the nearest choppable thing within reach of (px, py), measured to its collision box
    function choppableNear(px, py, reach) {
      let best = null, bd = reach;
      for (const o of objects) {
        if (!CHOP[o.type] || !o.rect) continue;
        const r = o.rect, dx = Math.max(r.x - px, 0, px - (r.x + r.w)), dy = Math.max(r.y - py, 0, py - (r.y + r.h));
        const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = o; }
      }
      return best;
    }
    function livingNear(px, py, reach) {
      for (const o of trees) {
        if (!isLiving(o.type) || !o.rect) continue;
        const r = o.rect, dx = Math.max(r.x - px, 0, px - (r.x + r.w)), dy = Math.max(r.y - py, 0, py - (r.y + r.h));
        if (Math.hypot(dx, dy) < reach) return o;
      }
      return null;
    }

    return { river, W, H, T, ground, at, objects, flats, blocked, CAMP, evalCamp, addObject, removeObject, choppableNear, livingNear, CHOP, camp: null,
             meadow: { x: MEADOW.x * T + 16, y: MEADOW.y * T + 16, r: MEADOW.r * T },
             spawn: { x: spawn.x * T + 16, y: spawn.y * T + 16 } };
  }

  window.buildWorld = buildWorld;
})();
