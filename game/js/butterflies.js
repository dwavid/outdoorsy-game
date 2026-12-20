// Butterflies: they flutter over the flower meadow by day, rest on flowers, and shy away from a toddler who gets too close.
// Drawn with plain rectangles. Position (x, y) is on the ground; z is how high above it the butterfly is flying.
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const PALETTES = [
    { a: '#f08a24', b: '#ffd36a', edge: '#2a1d12' },      // monarch orange
    { a: '#5aa9e6', b: '#b9e0fa', edge: '#1d2b44' },      // blue
    { a: '#f6e05a', b: '#fff7b0', edge: '#4a3a12' },      // sulphur yellow
    { a: '#f4f1ea', b: '#ffffff', edge: '#4a4a4a' },      // cabbage white
    { a: '#b07ae0', b: '#e1c6fa', edge: '#2d1a44' },      // purple
    { a: '#f58bb4', b: '#ffd0e2', edge: '#4a1d30' },      // pink
  ];
  const COUNT = 10;

  function createButterflies(o) {
    const { ctx, cam, world, env } = o;
    const M = world.meadow;
    const list = [];
    let respawn = [];                                  // seconds until each replacement appears
    let fade = 0;                                      // 0 = all tucked away, 1 = out and about

    const inMeadow = (x, y, k) => Math.hypot(x - M.x, (y - M.y) / 0.85) < M.r * (k || 1);
    function pointInMeadow() {
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * M.r * 0.95;
        const x = M.x + Math.cos(a) * d, y = M.y + Math.sin(a) * d * 0.85;
        if (!world.blocked(x - 3, y - 3, 6, 6)) return { x, y };
      }
      return { x: M.x, y: M.y };
    }
    function spawn() {
      const p = pointInMeadow(), pal = PALETTES[Math.floor(Math.random() * PALETTES.length)];
      list.push({ x: p.x, y: p.y, z: rnd(8, 24), tx: p.x, ty: p.y, tz: rnd(8, 24), pal, ph: Math.random() * 6, rest: Math.random() < 0.3 ? rnd(1, 4) : 0, speed: rnd(16, 26), startle: 0 });
    }
    for (let i = 0; i < COUNT; i++) spawn();

    const awake = () => env.dl > 0.35 && env.rain < 0.5;     // they sleep at night and hide from the rain

    function update(dt, who) {                               // who = the character on screen (the baby shoos them a little)
      const target = awake() ? 1 : 0;
      fade += (target - fade) * Math.min(1, dt * 1.2);
      if (fade < 0.05) return;
      respawn = respawn.filter(t => { t -= dt; if (t <= 0) { if (list.length < COUNT) spawn(); return false; } return true; });
      for (const b of list) {
        b.ph += dt;
        if (who) {                                           // startled when the toddler gets close
          const d = Math.hypot(b.x - who.x, b.y - who.y);
          if (d < 38 + (b.rest > 0 ? 6 : 0) && who.moving) { b.startle = 0.7; b.rest = 0; }
        }
        if (b.startle > 0) {                                  // dart away from him
          b.startle -= dt;
          if (who) { const dx = b.x - who.x, dy = b.y - who.y, d = Math.hypot(dx, dy) || 1; b.tx = b.x + dx / d * 40; b.ty = b.y + dy / d * 40; if (!inMeadow(b.tx, b.ty, 1.15)) { const p = pointInMeadow(); b.tx = p.x; b.ty = p.y; } b.tz = rnd(10, 26); }
        }
        if (b.rest > 0) { b.rest -= dt; b.z += (3 - b.z) * Math.min(1, dt * 5); continue; }
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
        if (d < 4) {
          if (Math.random() < 0.35) { b.rest = rnd(2, 5); }
          const p = pointInMeadow(); b.tx = p.x; b.ty = p.y; b.tz = Math.random() < 0.25 ? 3 : rnd(8, 26);
        } else {
          const sp = b.speed * (b.startle > 0 ? 2.4 : 1) * dt, nx = b.x + dx / d * sp, ny = b.y + dy / d * sp;
          if (!world.blocked(nx - 3, ny - 3, 6, 6)) { b.x = nx; b.y = ny; } else { const p = pointInMeadow(); b.tx = p.x; b.ty = p.y; }
          b.z += (b.tz - b.z) * Math.min(1, dt * 1.5);
        }
      }
    }

    // is anything inside the net hoop? (hx, hy is the hoop's centre on screen-space world coordinates)
    function catchAt(hx, hy, rad) {
      if (fade < 0.6) return null;
      let best = null, bd = rad;
      for (const b of list) {
        const d = Math.hypot(b.x - hx, (b.y - b.z - 2) - hy);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best) return null;
      list.splice(list.indexOf(best), 1);
      respawn.push(rnd(3, 6));
      return { x: best.x, y: best.y - best.z, pal: best.pal };
    }

    function draw() {
      if (fade < 0.05) return;
      ctx.globalAlpha = Math.min(1, fade);
      for (const b of list) {
        const x = Math.round(b.x - cam.x), gy = Math.round(b.y - cam.y);
        if (x < -10 || x > o.VIEW_W + 10 || gy < -40 || gy > o.VIEW_H + 40) continue;
        const bob = b.rest > 0 ? 0 : Math.round(Math.sin(b.ph * 5) * 1.2);
        const y = gy - Math.round(b.z) + bob;
        const open = b.rest > 0 ? Math.floor(b.ph * 1.6) % 2 === 0 : Math.floor(b.ph * 9) % 2 === 0;
        const { a, b: c, edge } = b.pal;
        if (b.z > 4) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x - 2, gy, 4, 1); }          // little shadow on the grass
        const dot = (px, py, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(px, py, w, h); };
        if (open) {
          dot(x - 5, y - 3, 5, 4, edge); dot(x + 1, y - 3, 5, 4, edge);
          dot(x - 4, y - 2, 4, 3, a); dot(x + 1, y - 2, 4, 3, a);
          dot(x - 3, y + 1, 3, 2, edge); dot(x + 1, y + 1, 3, 2, edge);
          dot(x - 3, y + 1, 2, 1, c); dot(x + 1, y + 1, 2, 1, c);
          dot(x - 1, y - 3, 2, 6, '#2a1d12');
        } else {
          dot(x - 2, y - 3, 4, 5, edge); dot(x - 1, y - 3, 2, 4, a); dot(x - 1, y, 2, 1, c);
          dot(x - 1, y - 4, 2, 7, '#2a1d12'); dot(x - 1, y - 3, 2, 4, a);
        }
        dot(x - 2, y - 5, 1, 1, '#2a1d12'); dot(x + 1, y - 5, 1, 1, '#2a1d12');                        // antennae
      }
      ctx.globalAlpha = 1;
    }

    return { list, update, catchAt, draw, inMeadow, get awake() { return awake(); }, get count() { return fade > 0.6 ? list.length : 0; } };
  }

  window.createButterflies = createButterflies;
})();
