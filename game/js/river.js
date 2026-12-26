// The creek: a moving stream across the north of the map, with deep pools, shallow riffles you can wade,
// boulders and the eddies behind them. world.js carves it into the map; main.js draws it over the water tiles.
(function () {
  'use strict';
  const T = 32;
  // course in tiles, west to east (the water flows the same way)
  const COURSE = [[-3, 10], [1, 10], [9, 12.5], [17, 9.5], [27, 11.5], [36, 9], [46, 12.5], [56, 9.5], [66, 10.5], [74, 8.5], [81, 10], [85, 10]];
  const POOLS = [17, 46, 74];                        // x of each deep pool
  const RIFFLES = [31, 66];                          // x of each shallow crossing
  const ROCKS = [[8, -0.7], [13, 0.5], [21, 0.9], [29.6, -0.8], [32.4, 0.7], [40, 0.3], [43, -1.1], [51, -0.5], [60, 0.7], [64.6, -0.9], [67.5, 0.8], [71, -0.6]];   // [x, how far off the middle]

  function spline() {                                // Catmull-Rom, sampled about every 4 px
    const out = [];
    for (let i = 1; i < COURSE.length - 2; i++) {
      const [a, b, c, d] = [COURSE[i - 1], COURSE[i], COURSE[i + 1], COURSE[i + 2]];
      const n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 8);
      for (let k = 0; k < n; k++) {
        const t = k / n, f = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        out.push({ x: f(0) * T, y: f(1) * T });
      }
    }
    let s = 0;
    for (let i = 0; i < out.length; i++) {
      const p = out[i], q = out[Math.min(i + 1, out.length - 1)], o = out[Math.max(i - 1, 0)];
      const l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      p.fx = (q.x - o.x) / l; p.fy = (q.y - o.y) / l;
      s += Math.hypot(p.x - o.x, p.y - o.y); p.s = s;
      const bump = (list, r) => Math.max(...list.map(x => Math.exp(-(((p.x / T - x) / r) ** 2))));
      p.pool = bump(POOLS, 3); p.riffle = bump(RIFFLES, 2.2);
      p.half = (1.55 + 1.0 * p.pool - 0.1 * p.riffle) * T;          // wider at the pools
    }
    return out;
  }

  function createRiver(W, H) {
    const pts = spline();
    function nearest(px, py) {
      let best = null, bd = 1e12;
      for (let i = 0; i < pts.length; i += 2) { const d = (pts[i].x - px) ** 2 + (pts[i].y - py) ** 2; if (d < bd) { bd = d; best = pts[i]; } }
      return { p: best, d: Math.sqrt(bd) };
    }
    const depth = new Uint8Array(W * H), ford = new Uint8Array(W * H);
    for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
      const { p, d } = nearest(tx * T + T / 2, ty * T + T / 2);
      if (d >= p.half) continue;
      const i = ty * W + tx;
      depth[i] = p.riffle > 0.5 ? 1 : p.pool > 0.45 && d < p.half * 0.65 ? 3 : d < p.half * 0.55 ? 2 : 1;
      if (p.riffle > 0.5) ford[i] = 1;
    }
    // a point `off` (-1..1, across the stream) from the middle at sample p
    const across = (p, off) => ({ x: p.x - p.fy * off * p.half, y: p.y + p.fx * off * p.half });
    const rocks = ROCKS.map(([x, off], k) => {
      let p = pts[0];
      for (const q of pts) if (Math.abs(q.x - x * T) < Math.abs(p.x - x * T)) p = q;
      const c = across(p, off * 0.62);
      return { type: 'river_rock', x: Math.round(c.x), y: Math.round(c.y), r: 8 + (k * 7) % 5, p };
    });
    return { pts, depth, ford, rocks, nearest, across, length: pts[pts.length - 1].s };
  }

  // ---------------------------------------------------------------- drawing
  function createRiverArt(river, world, ctx, cam, VIEW_W, VIEW_H) {
    const wet = (x, y) => world.at(Math.floor(x / T), Math.floor(y / T)) === 1;
    const inside = (x, y, m) => wet(x - m, y) && wet(x + m, y) && wet(x, y - m) && wet(x, y + m);
    const ys = river.pts.map(p => p.y);
    const top = Math.floor(Math.min(...ys) - 120), bottom = Math.ceil(Math.max(...ys) + 120);
    // the stream bed, painted once: darker the deeper it is, pebbles showing through the shallows
    const bed = document.createElement('canvas'); bed.width = world.W * T; bed.height = bottom - top;
    const g = bed.getContext('2d');
    const holes = POOLS.map(x => river.pts.reduce((a, q) => Math.abs(q.x - x * T) < Math.abs(a.x - x * T) ? q : a));
    for (let y = top; y < bottom; y += 2) for (let x = 0; x < bed.width; x += 2) {
      if (!inside(x + 1, y + 1, 5)) continue;
      const { p, d } = river.nearest(x, y); if (d >= p.half + 14) continue;
      const u = d / p.half, n = Math.imul((x >> 1) * 73856093 ^ (y >> 1) * 19349663, 0x5bd1e995), h = ((n ^ (n >>> 15)) >>> 0) % 97;
      let col = null;
      // pools are rounded hollows with an uneven rim, wherever their middles lie
      const wob = 0.09 * Math.sin(x * 0.11 + y * 0.05) + 0.07 * Math.sin(y * 0.17 - x * 0.04);
      const hole = Math.min(...holes.map(c => Math.hypot((x - c.x) / (3.1 * T), (y - c.y) / (1.55 * T)))) + wob;
      if (hole < 1) col = hole < 0.6 ? 'rgba(6,22,48,0.55)' : 'rgba(8,30,60,0.3)';
      else if (p.riffle > 0.5 + wob + (h - 48) / 700) col = 'rgba(190,176,128,0.42)';
      else if (u > 0.6 + 0.08 * Math.sin(x * 0.09 + y * 0.05)) col = 'rgba(190,176,128,0.25)';
      if (col) { g.fillStyle = col; g.fillRect(x, y - top, 2, 2); }
      const shallow = p.riffle > 0.5 || u > 0.68;
      if (shallow && (h === 3 || h === 41)) { g.fillStyle = 'rgba(70,62,52,0.6)'; g.fillRect(x, y - top, 4, 3); g.fillStyle = 'rgba(214,200,164,0.7)'; g.fillRect(x, y - top, 3, 1); }
    }
    // flecks of light carried along by the current
    let a = 9973; const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647;
    const flecks = [];
    for (let i = 0; i < 520; i++) flecks.push({ s: rnd() * river.length, off: rnd() * 1.7 - 0.85, len: 3 + Math.floor(rnd() * 6), v: 0.8 + rnd() * 0.4 });
    function sample(s) {                             // the sample at distance s along the stream
      let lo = 0, hi = river.pts.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (river.pts[m].s < s) lo = m + 1; else hi = m; }
      return river.pts[lo];
    }
    const dot = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x - cam.x), Math.round(y - cam.y), w, h); };
    const seen = (x, y, m) => x > cam.x - m && x < cam.x + VIEW_W + m && y > cam.y - m && y < cam.y + VIEW_H + m;
    const speed = p => 26 + 46 * p.riffle - 15 * p.pool;              // fast over the shallows, lazy in the pools
    let last = 0;
    return function draw(time) {
      const dt = Math.min(0.05, Math.max(0, time - last)); last = time;
      if (cam.y > bottom || cam.y + VIEW_H < top) return;
      ctx.drawImage(bed, -cam.x, top - cam.y);
      for (const f of flecks) {
        const p = sample(f.s); f.s = (f.s + speed(p) * f.v * dt) % river.length;
        const c = river.across(p, f.off); if (!seen(c.x, c.y, 10) || !inside(c.x, c.y, 6)) continue;
        const col = p.riffle > 0.4 ? 'rgba(235,250,252,0.85)' : p.pool > 0.45 ? 'rgba(150,200,225,0.35)' : 'rgba(198,237,243,0.6)';
        for (let k = 0; k < f.len; k += 2) dot(c.x - p.fx * k, c.y - p.fy * k, 2, 1, col);
      }
      for (const r of river.rocks) {
        if (!seen(r.x, r.y, 80)) continue;
        const p = r.p;
        // the eddy: water curling back on itself in the slack behind the boulder
        const ex = r.x + p.fx * (r.r + 14), ey = r.y + p.fy * (r.r + 14) - 2;
        if (p.riffle < 0.5 && inside(ex, ey, 7)) for (let arm = 0; arm < 3; arm++) for (let k = 0; k < 9; k++) {
          const an = -time * 2.4 + arm * 2.09 + k * 0.28, rad = 3 + k * 1.1, x = ex + Math.cos(an) * rad, y = ey + Math.sin(an) * rad * 0.6;
          if (inside(x, y, 3)) dot(x, y, 2, 1, `rgba(214,242,248,${(0.75 - k * 0.07).toFixed(2)})`);
        }
        // white water where the current piles up and trails off
        for (let k = 0; k < 14; k++) {
          const side = k % 2 ? 1 : -1, u = (k / 14 + time * 0.9) % 1;
          const x = r.x - p.fx * r.r * (1 - u * 2.4) - p.fy * side * r.r * (0.55 + u * 0.6), y = r.y - 2 - p.fy * r.r * (1 - u * 2.4) * 0.6 + p.fx * side * r.r * (0.45 + u * 0.4);
          if (wet(x, y)) dot(x, y, 2 + (k % 3 === 0), 1, `rgba(240,252,255,${(0.9 - u * 0.7).toFixed(2)})`);
        }
      }
    };
  }

  // a wet boulder, sitting in the stream
  function drawRock(ctx, r, camX, camY) {
    const x = Math.round(r.x - camX), y = Math.round(r.y - camY), R = r.r;
    const row = (dy, w, c) => { ctx.fillStyle = c; ctx.fillRect(x - w, y + dy, w * 2, 1); };
    const h = Math.round(R * 0.95);
    for (let i = -h; i <= 3; i++) {
      const v = i < 0 ? -i / h : i / 5, w = Math.round(R * Math.sqrt(Math.max(0.12, 1 - v * v)));
      row(i, w + 1, '#2b2a2e');
      if (i > -h && i < 3) row(i, w, i < -h * 0.55 ? '#a9a8a4' : i < -h * 0.15 ? '#8a8986' : i < 1 ? '#6d6c6d' : '#46505a');
    }
    ctx.fillStyle = '#c9c8c2'; ctx.fillRect(x - Math.round(R * 0.45), y - h + 2, Math.round(R * 0.4), 2);
    ctx.fillStyle = '#55544f'; ctx.fillRect(x + Math.round(R * 0.2), y - Math.round(h * 0.5), 2, 4);
    row(3, R + 2, 'rgba(225,246,250,0.75)');
  }

  window.createRiver = createRiver; window.createRiverArt = createRiverArt; window.drawRiverRock = drawRock;
})();
