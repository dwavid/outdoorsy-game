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
    oak: [-6, -8, 12, 8], oak2: [-6, -8, 12, 8],
    pine: [-5, -8, 10, 8], pine2: [-5, -8, 10, 8],
    bush: [-13, -9, 26, 9], bush_berry: [-13, -9, 26, 9],
    rock: [-14, -9, 28, 9], stump: [-9, -7, 18, 7],
    campfire: [-13, -9, 26, 9],
  };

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
    pond(61, 43, 4, 3, 3.1);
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
    const spawn = { x: 40, y: 37 }, camp = { x: 44, y: 34 };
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
    trail([[43, 36], [38, 33], [32, 32], [26, 31.5]]);               // west to the pond
    trail([[44, 36], [52, 33], [60, 29], [66, 23], [69, 16]]);        // north-east meadow
    trail([[43, 37], [46, 44], [52, 49], [58, 48]]);                  // south to the little pond
    trail([[40, 38], [40, 45], [36, 50]]);                            // south-west
    // campsite clearing: a small dirt patch
    for (let y = camp.y; y <= camp.y + 1; y++) for (let x = camp.x - 1; x <= camp.x + 1; x++)
      if (at(x, y) === GRASS) set(x, y, PATH);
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
    const placed = [];          // {x,y,r} in tile coords for spacing

    const near = (x, y, r) => placed.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < (p.r + r) ** 2);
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
      if (Math.hypot(tx - spawn.x, ty - spawn.y) < 3 || Math.hypot(tx - camp.x, ty - camp.y) < 2.2 && type !== 'stump') return false;
      const px = tx * T, py = ty * T;
      objects.push({ type, x: px, y: py });
      const f = FOOT[type];
      if (f) rects.push({ x: px + f[0], y: py + f[1], w: f[2], h: f[3] });
      placed.push({ x: tx, y: ty, r });
      return true;
    }
    const pickTree = () => rand() < 0.5 ? (rand() < 0.5 ? 'oak' : 'oak2') : (rand() < 0.5 ? 'pine' : 'pine2');

    // dense forest ring around the edge
    for (let ty = 0; ty < H; ty += 1.5) for (let tx = 0; tx < W; tx += 1.5) {
      const edge = Math.min(tx, ty, W - tx, H - ty);
      const thick = 4 + 2.5 * Math.sin(tx * 0.45) * Math.cos(ty * 0.4);
      if (edge < thick) add(pickTree(), tx + rand() * 1.2, ty + rand() * 1.2, 1.15, 0);
    }
    // groves
    for (let g = 0; g < 26; g++) {
      const gx = 8 + rand() * (W - 16), gy = 8 + rand() * (H - 16);
      if (Math.hypot(gx - spawn.x, gy - spawn.y) < 9) continue;
      const n = 6 + Math.floor(rand() * 9);
      for (let i = 0; i < n; i++) add(pickTree(), gx + (rand() + rand() - 1) * 5, gy + (rand() + rand() - 1) * 4, 1.6, 1);
    }
    for (let i = 0; i < 24; i++) add(rand() < 0.6 ? (rand() < 0.5 ? 'oak' : 'oak2') : 'pine', 5 + rand() * (W - 10), 5 + rand() * (H - 10), 2.2, 1);

    // campsite
    objects.push({ type: 'campfire', x: camp.x * T + 16, y: camp.y * T + 22, anim: true });
    rects.push({ x: camp.x * T + 16 + FOOT.campfire[0], y: camp.y * T + 22 + FOOT.campfire[1], w: FOOT.campfire[2], h: FOOT.campfire[3] });
    placed.push({ x: camp.x + 0.5, y: camp.y + 0.7, r: 1.2 });
    for (const [dx, dy] of [[-2.4, 0.9], [3.2, 1.2]]) {
      const px = (camp.x + dx) * T + 16, py = (camp.y + dy) * T + 16;
      objects.push({ type: 'stump', x: px, y: py });
      const f = FOOT.stump; rects.push({ x: px + f[0], y: py + f[1], w: f[2], h: f[3] });
    }

    // bushes, rocks, stumps
    let tries = 0, n = 0;
    while (n < 46 && tries++ < 800) if (add(rand() < 0.35 ? 'bush_berry' : 'bush', 3 + rand() * (W - 6), 3 + rand() * (H - 6), 1.3, 1)) n++;
    tries = 0; n = 0;
    while (n < 20 && tries++ < 600) if (add('rock', 3 + rand() * (W - 6), 3 + rand() * (H - 6), 1.4, 1)) n++;
    tries = 0; n = 0;
    while (n < 7 && tries++ < 400) if (add('stump', 3 + rand() * (W - 6), 3 + rand() * (H - 6), 1.3, 1)) n++;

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

    objects.sort((a, b) => a.y - b.y);
    flats.sort((a, b) => a.y - b.y);

    // ---- collision lookup
    const buckets = new Map();
    for (const r of rects) {
      for (let ty = Math.floor(r.y / T); ty <= Math.floor((r.y + r.h) / T); ty++)
        for (let tx = Math.floor(r.x / T); tx <= Math.floor((r.x + r.w) / T); tx++) {
          const k = ty * W + tx; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(r);
        }
    }
    function blocked(x, y, w, h) {
      if (x < 8 || y < 8 || x + w > W * T - 8 || y + h > H * T - 8) return true;
      const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 1) / T), y0 = Math.floor(y / T), y1 = Math.floor((y + h - 1) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (ground[ty * W + tx] === WATER) return true;
        const list = buckets.get(ty * W + tx);
        if (list) for (const r of list) if (x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y) return true;
      }
      return false;
    }

    return { W, H, T, ground, at, objects, flats, blocked, spawn: { x: spawn.x * T + 16, y: spawn.y * T + 16 }, camp };
  }

  window.buildWorld = buildWorld;
})();
