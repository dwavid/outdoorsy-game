// Hunting mode: the view switches to a fixed first-person look across the meadow. Move the crosshair (mouse or arrow keys / WASD)
// and shoot the animals that wander past. Bow and arrow works on everything; the slingshot only works on small critters.
// Animals come by only now and then, at different speeds, and the rarer the animal the less often it shows up.
// Everything is drawn with plain rectangles, like the rest of the game, so there is no art to load.
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hexRgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const mix = (a, b, t) => { const p = hexRgb(a), q = hexRgb(b); t = clamp(t, 0, 1); return `rgb(${Math.round(lerp(p[0], q[0], t))},${Math.round(lerp(p[1], q[1], t))},${Math.round(lerp(p[2], q[2], t))})`; };
  const SAVE_KEY = 'outdoorsy-hunting';
  const HORIZON = 116;                                     // where the meadow meets the tree line

  // ---------------------------------------------------------------- the animals
  // size: 'small' critters can be taken with a slingshot, 'large' ones cannot. w = how often it comes by (bigger = more common),
  // speed = px/s range, hit = [half width, height] of its body in sprite pixels. twi/night/day tweak w by time of day.
  // All sprites face right and are drawn from their feet up; `R` draws a rectangle in that local space.
  const quad = (R, o, a) => {                               // a four-legged animal: deer, elk, bear, moose
    const L = o.len, h = o.h, lg = o.leg, top = -(lg + h), lw = o.lw || 3, sw = Math.round(a.sw * lg * 0.3);
    R(-L / 2 + 2 - sw, -lg, lw, lg, o.dark); R(L / 2 - lw - 2 + sw, -lg, lw, lg, o.dark);        // far legs
    R(-L / 2, top, L, h, o.col);                                                                      // body
    if (o.hump) R(-L / 2 + 6, top - o.hump, Math.round(L / 3), o.hump + 1, o.col);
    R(-L / 2 + 2, top + h - 2, L - 4, 2, o.belly);
    R(-L / 2 + lw + 3 + sw, -lg, lw, lg, o.col); R(L / 2 - lw * 2 - 3 - sw, -lg, lw, lg, o.col);  // near legs
    R(-L / 2 - 2, top + 1, 3, o.tailH || 4, o.tail || o.col);
    const look = a.look ? 3 : 0, nk = o.neck, hx = L / 2 - 2, hy = top - nk - 3 - look;
    R(L / 2 - 4, top - nk - look + 1, o.nw || 5, Math.max(0, nk + look) + 4, o.col);                 // neck
    R(hx, hy, o.headL, o.headH, o.col);                                                               // head
    R(hx + o.headL - 2, hy + o.headH - 2, 2, 2, o.nose || '#2a1a10'); R(hx + o.headL - 5, hy + 1, 1, 1, '#111');
    if (o.muzzle) R(hx + o.headL - 4, hy + o.headH - 3, 4, 3, o.muzzle);
    R(hx + 1, hy - 3, 2, 3, o.col); if (o.ear2) R(hx + 4, hy - 3, 2, 3, o.col);                      // ears
    const A = o.antler, ax = hx + 2, ay = hy - 1;
    if (o.antlers === 1) { R(ax, ay - 7, 1, 7, A); R(ax - 2, ay - 5, 3, 1, A); R(ax + 1, ay - 9, 2, 1, A); R(ax + 2, ay - 6, 2, 1, A); }
    else if (o.antlers === 2) { R(ax, ay - 10, 1, 10, A); R(ax - 3, ay - 8, 4, 1, A); R(ax - 1, ay - 13, 3, 1, A); R(ax + 1, ay - 11, 4, 1, A); R(ax + 4, ay - 14, 1, 4, A); R(ax - 3, ay - 12, 1, 4, A); }
    else if (o.antlers === 3) { R(ax - 4, ay - 8, 11, 5, A); R(ax - 5, ay - 11, 2, 4, A); R(ax + 4, ay - 11, 2, 4, A); R(ax - 1, ay - 10, 2, 3, A); R(ax + 1, ay - 4, 1, 4, A); }
  };
  const DEER = { len: 24, h: 9, leg: 9, neck: 8, headL: 7, headH: 4, col: '#a9743f', dark: '#7c5229', belly: '#ead9b8', tail: '#fff', antler: '#e8d8b0', antlers: 1, ear2: true };
  const SPECIES = [
    { id: 'rabbit', n: 'Rabbit', size: 'small', w: 30, speed: [40, 120], gait: 'hop', pause: 0.3, hit: [7, 10], twi: 1.8, night: 0.5, solo: false,
      draw(R, a) { const sw = a.sw;
        R(-4 + sw, -2, 3, 2, '#7a6347'); R(2 - sw, -2, 3, 2, '#7a6347');
        R(-6, -7, 10, 6, '#9c8466'); R(-7, -8, 5, 7, '#8a7254'); R(-8, -5, 2, 2, '#f3efe3'); R(1, -4, 3, 3, '#b39d80');
        R(3, -10, 5, 5, '#a89070'); R(7, -9, 1, 1, '#111'); R(8, -8, 1, 1, '#e3a3a3');
        R(4, -16, 2, 6 - (a.look ? 0 : 1), '#a89070'); R(6, -15, 2, 5, '#a89070'); R(5, -15, 1, 4, '#d9b0a8'); } },
    { id: 'squirrel', n: 'Squirrel', size: 'small', w: 26, speed: [35, 95], gait: 'run', pause: 0.5, hit: [8, 13], day: 1.3, night: 0.05,
      draw(R, a) { const sw = a.sw;
        R(-4 + sw, -2, 3, 2, '#6e4a2a'); R(2 - sw, -2, 3, 2, '#6e4a2a');
        R(-9, -19, 4, 14, '#c27a3d'); R(-8, -21, 4, 3, '#c27a3d'); R(-9, -19, 1, 12, '#e2a25f');
        R(-5, -8, 9, 6, '#9a6b3e'); R(-3, -4, 6, 2, '#e9d9b8'); R(4, -12, 5, 5, '#a8764a'); R(8, -11, 1, 1, '#111'); R(5, -14, 1, 2, '#8a5f36'); R(6, -14, 1, 2, '#8a5f36'); R(2, -10, 3, 2, '#9a6b3e'); } },
    { id: 'chipmunk', n: 'Chipmunk', size: 'small', w: 22, speed: [50, 130], gait: 'run', pause: 0.6, hit: [6, 8], day: 1.3, night: 0.05,
      draw(R, a) { const sw = a.sw;
        R(-3 + sw, -1, 2, 1, '#5a3d24'); R(2 - sw, -1, 2, 1, '#5a3d24');
        R(-6, -10, 2, 6, '#8a6238'); R(-4, -5, 8, 4, '#b88a5a'); R(-3, -5, 6, 1, '#3b2a1a'); R(-3, -3, 6, 1, '#3b2a1a'); R(-3, -4, 6, 1, '#f1e4c8');
        R(3, -7, 4, 4, '#c09462'); R(6, -6, 1, 1, '#111'); R(4, -9, 1, 2, '#9a7348'); } },
    { id: 'grouse', n: 'Ruffed grouse', size: 'small', w: 18, speed: [110, 190], gait: 'fly', hit: [9, 8], night: 0.1, twi: 1.3,
      draw(R, a) { const up = a.sw > 0;
        R(-10, -6, 5, 3, '#5a3e26'); R(-6, -5, 12, 6, '#7a5a3a'); R(2, -4, 4, 4, '#a98a62'); R(-4, -3, 7, 1, '#9a7a52');
        R(6, -9, 4, 4, '#6a4a2e'); R(10, -8, 2, 1, '#e0a23a'); R(8, -8, 1, 1, '#111');
        if (up) { R(-4, -12, 8, 6, '#5f452c'); R(-2, -14, 5, 3, '#6e5236'); } else { R(-4, -1, 9, 4, '#5f452c'); R(-2, 1, 5, 2, '#6e5236'); } } },
    { id: 'deer', n: 'Whitetail deer', size: 'large', w: 14, speed: [28, 75], gait: 'walk', pause: 0.3, hit: [14, 28], twi: 2.2, night: 0.4,
      look: true, variant() { return Math.random() < 0.55; }, draw(R, a) { quad(R, Object.assign({}, DEER, { antlers: a.buck ? 1 : 0 }), a); } },
    { id: 'bear', n: 'Black bear', size: 'large', w: 4.5, speed: [18, 45], gait: 'walk', pause: 0.25, hit: [16, 22], night: 1.6, day: 0.8,
      draw(R, a) { quad(R, { len: 28, h: 14, leg: 6, lw: 4, neck: -3, nw: 6, headL: 9, headH: 8, col: '#2b2420', dark: '#1a1512', belly: '#201a16', hump: 3, muzzle: '#8a6a4a', tailH: 3 }, a); } },
    { id: 'elk', n: 'Bull elk', size: 'large', w: 3, speed: [24, 55], gait: 'walk', pause: 0.3, hit: [19, 36], twi: 2, night: 0.4,
      draw(R, a) { quad(R, { len: 32, h: 12, leg: 12, lw: 3, neck: 10, nw: 7, headL: 9, headH: 5, col: '#8a6038', dark: '#5a3d22', belly: '#c9b48c', tail: '#d9c8a0', antler: '#ede0bf', antlers: 2, ear2: true }, a); } },
    { id: 'moose', n: 'Moose', size: 'large', w: 1.4, speed: [14, 34], gait: 'walk', pause: 0.35, hit: [20, 44], twi: 1.6, night: 0.6,
      draw(R, a) { quad(R, { len: 36, h: 15, leg: 16, lw: 4, neck: 6, nw: 8, headL: 12, headH: 7, col: '#4a3426', dark: '#2c1f16', belly: '#3a2a1e', hump: 5, muzzle: '#5a4638', antler: '#d8c28a', antlers: 3, tailH: 3 }, a); } },
    { id: 'stag', n: 'White stag', size: 'large', w: 0.5, speed: [55, 105], gait: 'walk', pause: 0.2, hit: [14, 30], twi: 3, night: 0.8, legend: true,
      draw(R, a) { quad(R, Object.assign({}, DEER, { len: 26, leg: 11, col: '#f1f1ea', dark: '#d2d2c8', belly: '#ffffff', antler: '#ffe08a', antlers: 2, nose: '#8a7a70' }), a); } },
  ];
  const BY_ID = {}; SPECIES.forEach(s => { BY_ID[s.id] = s; s.rare = s.w <= 5; });
  const WEAPONS = {
    bow: { id: 'bow', n: 'Bow and arrow', cool: 1.1, fly: 0.34, sway: 2.2 },
    sling: { id: 'sling', n: 'Slingshot', cool: 0.6, fly: 0.17, sway: 1.2 },
  };

  function createHunting(o) {
    const { ctx, env, audio, VIEW_W: W, VIEW_H: H, toast, onChange } = o;
    const h = { active: false };
    let who = 'dad', weapon = WEAPONS.bow, t = 0, cool = 0, spawnT = 3, shake = 0, redFlash = 0, bagged = 0, fade = 0;
    let cx = W / 2, cy = 150, ax = cx, ay = cy, mouseT = 0;
    let animals = [], shots = [], parts = [], log = {};
    try { log = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) { log = {}; }
    const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(log)); } catch (e) { /* private mode */ } };

    // ---------------------------------------------------------------- the meadow, pre-rendered once
    let seed = 4242; const srnd = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const bg = mk(), fg = mk(), stars = Array.from({ length: 70 }, () => ({ x: srnd() * W, y: srnd() * 92, a: 0.4 + srnd() * 0.6 }));
    (function build() {
      const b = bg.getContext('2d'), f = fg.getContext('2d');
      const R = (c, x, y, w, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(hh)); };
      for (const L of [{ base: 104, amp: 16, fr: 0.011, ph: 1, col: '#86a8b8' }, { base: 112, amp: 11, fr: 0.021, ph: 3, col: '#628c6c' }])
        for (let x = 0; x < W; x++) { const y = L.base - L.amp * (0.5 + 0.5 * Math.sin(x * L.fr + L.ph) * Math.cos(x * L.fr * 0.37)); R(b, x, y, 1, HORIZON + 4 - y, L.col); }
      // boughs in layers, matching the meadow trees: lit on the left, ragged dark underside   (cols: shadow, body, light)
      const pine = (c, x, y, hh, cols) => {
        const n = Math.round(hh / 4); R(c, x, y - hh, 1, hh, '#35191a');
        for (let k = n - 1; k >= 0; k--) {
          const w = 3 + k * 2, yy = y - hh + k * 4;
          for (let i = 0; i < w; i++) {
            const e = i / (w - 1) * 2 - 1, top = Math.round(Math.abs(e) * 2), low = 5 + (i % 2);
            R(c, x - w / 2 + i, yy + top, 1, low - top, e < 0.2 ? cols[1] : cols[0]);
            if (e < 0 && i % 3 !== 2) R(c, x - w / 2 + i, yy + top, 1, 2, cols[2]);
            R(c, x - w / 2 + i, yy + low - 1, 1, 1, cols[0]);
          }
        }
      };
      for (let x = -4; x < W + 6; x += 4 + srnd() * 5) pine(b, x, HORIZON + 3, 18 + srnd() * 16, ['#1b4636', '#2a6045', '#4a8656']);
      for (let x = 0; x < W + 6; x += 9 + srnd() * 12) pine(b, x, HORIZON + 6, 14 + srnd() * 12, ['#0a2e24', '#12452e', '#2f7040']);
      for (let y = HORIZON + 2; y < H; y++) R(b, 0, y, W, 1, mix('#7fb35c', '#3d7c33', (y - HORIZON) / (H - HORIZON)));
      for (let i = 0; i < 520; i++) {                                                    // grass tufts, bigger and sparser toward the viewer
        const d = Math.pow(srnd(), 1.4), y = HORIZON + 6 + d * (H - HORIZON - 8), x = srnd() * W, s = 1 + Math.floor(d * 3);
        const c = srnd() < 0.5 ? mix('#4d9140', '#7fc05a', srnd() * 0.5) : '#2f6a2a';
        R(b, x, y, 1, s + 1, c); R(b, x - 1, y + 1, 1, s, c); R(b, x + 1, y + 1, 1, s, c);
      }
      for (let i = 0; i < 110; i++) {                                                    // wildflowers
        const d = srnd(), y = HORIZON + 6 + d * (H - HORIZON - 14), x = srnd() * W, c = ['#f3e66a', '#f6f1e6', '#c9a0e8', '#f08a7a'][Math.floor(srnd() * 4)], s = d > 0.5 ? 2 : 1;
        R(b, x, y, s, s, c);
      }
      // foreground cover: leafy bushes in the bottom corners and a fringe of grass blades along the bottom, like looking out from a blind
      const bush = (cx0, cy0, rx, ry) => {                  // overlapping leaf tufts, drawn top down, brighter toward the crown
        const tufts = Array.from({ length: 90 }, () => { const a = srnd() * 6.283, r = Math.sqrt(srnd()); return [cx0 + Math.cos(a) * rx * r, cy0 + Math.sin(a) * ry * r]; }).sort((p, q) => p[1] - q[1]);
        const tones = ['#06210f', '#0c3a1c', '#17592a', '#2a7d30', '#5ea336', '#a4c746'];
        for (const [x, y] of tufts) {
          const L = Math.max(1, Math.min(4, Math.round(2.4 - (y - cy0) / ry * 1.6 - (x - cx0) / rx * 0.5)));
          R(f, x - 3, y - 1, 7, 4, tones[L]); R(f, x - 2, y - 3, 5, 2, tones[L]); R(f, x - 2, y - 3, 3, 2, tones[L + 1]); R(f, x - 1, y + 3, 4, 1, tones[L - 1]);
        }
      };
      bush(18, H - 8, 40, 26); bush(W - 22, H - 6, 44, 28);
      for (let x = 0; x < W; x += 2) { const hh = 6 + srnd() * 10; R(f, x, H - hh, 2, hh, srnd() < 0.5 ? '#2c6a2c' : '#3f8a36'); R(f, x, H - hh, 1, 2, '#6fb85a'); }
    })();

    // ---------------------------------------------------------------- spawning and movement
    const weightOf = sp => { let w = sp.w; const ph = env.phase; if (sp.twi && (ph === 'dawn' || ph === 'dusk')) w *= sp.twi; if (sp.night !== undefined && ph === 'night') w *= sp.night; if (sp.day !== undefined && ph === 'day') w *= sp.day; return w; };
    function pickSpecies() {
      const ws = SPECIES.map(weightOf); let r = Math.random() * ws.reduce((s, v) => s + v, 0);
      for (let i = 0; i < SPECIES.length; i++) { if ((r -= ws[i]) < 0) return SPECIES[i]; }
      return SPECIES[0];
    }
    function spawn(sp) {
      sp = sp || pickSpecies();
      const dir = Math.random() < 0.5 ? 1 : -1, d = sp.size === 'small' ? rnd(0.3, 1) : rnd(0.02, 0.95), s = lerp(0.5, 1.2, d);
      const a = { sp, dir, d, s, y: lerp(128, 240, d), x: dir > 0 ? -45 * s : W + 45 * s, alt: sp.gait === 'fly' ? rnd(26, 70) * s : 0, v: rnd(sp.speed[0], sp.speed[1]) * (0.6 + 0.4 * s),
        st: 'walk', wt: Math.random() * 6, sw: 0, hopT: Math.random(), pauseT: 0, look: false, buck: sp.variant ? sp.variant() : false, dying: 0 };
      animals.push(a); return a;
    }
    function updateAnimals(dt) {
      for (const a of animals) {
        const sp = a.sp;
        if (a.st === 'dead') { a.dying += dt; if (sp.gait === 'fly') a.alt = Math.max(0, a.alt - 150 * dt); continue; }
        const flee = a.st === 'flee';
        if (a.pauseT > 0) { a.pauseT -= dt; a.look = true; a.sw = 0; if (a.pauseT <= 0) a.look = false; continue; }
        if (!flee && sp.pause && Math.random() < sp.pause * dt) { a.pauseT = rnd(0.8, 2.2); continue; }   // stops, sniffs, looks around: your chance to aim
        let v = a.v * (flee ? 2.6 : 1);
        if (sp.gait === 'hop') { a.hopT += dt * (flee ? 2.4 : 1.6); const ph = a.hopT % 1; v *= ph < 0.5 ? 1.7 : 0.15; a.hop = ph < 0.5 ? Math.sin(ph * 2 * Math.PI) * 5 * a.s : 0; a.sw = ph < 0.5 ? 1 : -1; }
        else if (sp.gait === 'fly') { a.wt += dt * 20; a.sw = Math.sin(a.wt); a.bob = Math.sin(a.wt * 0.2) * 3 * a.s; }
        else { a.wt += dt * (flee ? 16 : 7 * (0.5 + v / 80)); a.sw = Math.sin(a.wt); a.hop = flee && sp.size === 'large' ? Math.abs(Math.sin(a.wt * 0.5)) * 4 * a.s : 0; }
        a.x += a.dir * v * dt;
      }
      animals = animals.filter(a => a.dying < 1.4 && a.x > -90 * a.s && a.x < W + 90 * a.s);
    }
    function maybeSpawn(dt) {
      spawnT -= dt; if (spawnT > 0) return;
      if (animals.filter(a => a.st !== 'dead').length >= 2) { spawnT = 3; return; }
      spawn(); spawnT = rnd(7, 17);                         // animals are infrequent
    }

    // ---------------------------------------------------------------- shooting
    function hitBox(a) { const s = a.s, b = a.sp.hit, base = a.y - a.alt - (a.hop || 0) - (a.bob || 0); return { l: a.x - (b[0] + 3) * s, r: a.x + (b[0] + 3) * s, t: base - (b[1] + 3) * s, b: base + 3 * s }; }
    function fire() {
      if (!h.active || cool > 0 || fade > 0.5) return;
      cool = weapon.cool; audio.sfx(weapon.id === 'bow' ? 'twang' : 'sling');
      shots.push({ x0: W * 0.74 + (ax - W * 0.74) * 0.25, y0: H - 14, x1: ax, y1: ay, t: 0, dur: weapon.fly, w: weapon.id });
      onChange();
    }
    function land(s) {
      let hit = null, best = 1e9;
      for (const a of animals) {
        if (a.st === 'dead') continue; const b = hitBox(a);
        if (s.x1 >= b.l && s.x1 <= b.r && s.y1 >= b.t && s.y1 <= b.b) { const d = Math.abs(s.x1 - a.x) + Math.abs(a.y - s.y1) * 0.3; if (d < best) { best = d; hit = a; } }
      }
      if (!hit) {                                           // a miss: dirt flies and anything nearby bolts
        audio.sfx('thunk'); for (let i = 0; i < 6; i++) parts.push({ x: s.x1, y: s.y1, vx: rnd(-30, 30), vy: rnd(-60, -15), life: 0.45, c: i % 2 ? '#6b4a2e' : '#4d8a3e' });
        if (s.w === 'bow') parts.push({ arrow: true, x: s.x1, y: s.y1, life: 4 });
        for (const a of animals) if (a.st === 'walk' && Math.hypot(a.x - s.x1, (a.y - s.y1) * 0.6) < 85 * a.s) { a.st = 'flee'; a.pauseT = 0; a.look = false; }
        return;
      }
      const sp = hit.sp;
      if (s.w === 'sling' && sp.size === 'large') {         // a stone against a bear or a moose: all it does is make it angry
        audio.sfx('grunt'); shake = 0.45; redFlash = 0.5; hit.st = 'flee'; hit.pauseT = 0; hit.look = false; hit.v *= 1.4;
        for (let i = 0; i < 5; i++) parts.push({ x: s.x1, y: s.y1, vx: rnd(-25, 25), vy: rnd(-40, -10), life: 0.3, c: '#d8c8a8' });
        toast('Are you trying to get killed?!', 3400); return;
      }
      hit.st = 'dead'; hit.dying = 0; audio.sfx(sp.rare ? 'rare' : 'hit'); bagged++;
      for (let i = 0; i < 9; i++) parts.push({ x: s.x1, y: s.y1, vx: rnd(-45, 45), vy: rnd(-70, -10), life: 0.5, c: i % 3 ? '#f3ecdc' : '#c9a36b' });
      const j = log[sp.id] || (log[sp.id] = { count: 0 }); j.count++; save();
      toast(`You bagged a ${sp.n.toLowerCase()}!` + (sp.legend ? ' A legendary white stag. Almost nobody sees one!' : sp.rare ? ' A rare one!' : '') + (j.count === 1 ? ' (new for your hunting log)' : ''), sp.legend || sp.rare ? 4200 : 2800);
      onChange();
    }
    function updateShots(dt) {
      for (const s of shots) { s.t += dt; if (s.t >= s.dur && !s.done) { s.done = true; land(s); } }
      shots = shots.filter(s => !s.done);
      for (const p of parts) { p.life -= dt; if (!p.arrow) { p.vy += 240 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } }
      parts = parts.filter(p => p.life > 0).slice(-60);
    }

    // ---------------------------------------------------------------- public controls
    h.enter = function (character) {
      who = character; weapon = who === 'baby' ? WEAPONS.sling : WEAPONS.bow;
      h.active = true; animals = []; shots = []; parts = []; cool = 0.4; spawnT = rnd(2.5, 4.5); shake = 0; redFlash = 0; fade = 1; bagged = 0;
      cx = ax = W / 2; cy = ay = 150;
      toast(who === 'baby' ? 'You settle into the tall grass with your slingshot. Wait for a small critter to wander by.' : 'You settle into the tall grass and wait for something to wander by…', 4200);
      onChange();
    };
    h.exit = function () { h.active = false; animals = []; shots = []; parts = []; onChange(); };
    h.setWeapon = function (id) {
      if (id === 'bow' && who === 'baby') { toast('You are too little to pull a bow. Slingshot only!', 2600); return; }
      if (weapon.id === id || !WEAPONS[id]) return; weapon = WEAPONS[id]; cool = Math.max(cool, 0.25); audio.sfx('tick'); onChange();
    };
    h.cycleWeapon = function () { h.setWeapon(weapon.id === 'bow' ? 'sling' : 'bow'); };
    h.fire = fire;
    h.pointer = function (x, y) { cx = clamp(x, 0, W); cy = clamp(y, 0, H); mouseT = 1.5; };
    h.spawn = id => spawn(id ? BY_ID[id] : null);          // handy for debugging in the console
    Object.defineProperty(h, 'weapon', { get() { return weapon; } });
    Object.defineProperty(h, 'bagged', { get() { return bagged; } });
    Object.defineProperty(h, 'animals', { get() { return animals; } });
    Object.defineProperty(h, 'aim', { get() { return { x: ax, y: ay }; } });
    h.aimAt = (x, y) => { cx = x; cy = y; ax = x; ay = y; };

    h.promptHtml = function () {
      const small = weapon.id === 'sling' ? ' <span class="warn">small critters only</span>' : '';
      return `<kbd>E</kbd> / click Shoot &nbsp;·&nbsp; mouse or arrows to aim &nbsp;·&nbsp; <kbd>Q</kbd> ${weapon.n}${small} &nbsp;·&nbsp; <kbd>H</kbd> Leave`;
    };
    h.logHtml = function () {
      const rows = SPECIES.map(s => { const j = log[s.id];
        return j ? `<div class="row"><span>${s.n}${s.rare ? ' ★' : ''}</span><span>${j.count} bagged</span></div>` : `<div class="row dim"><span>???</span><span>not seen yet</span></div>`; });
      return '<h3>Hunting log</h3>' + rows.join('') + '<div class="foot">Press J to close</div>';
    };

    h.update = function (dt, held) {
      t += dt; cool = Math.max(0, cool - dt); fade = Math.max(0, fade - dt * 2.5); shake = Math.max(0, shake - dt); redFlash = Math.max(0, redFlash - dt);
      const slow = held.has('run') ? 0.4 : 1, sp = 150 * slow * dt;
      const kx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), ky = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      if (kx || ky) { cx = clamp(cx + kx * sp, 0, W); cy = clamp(cy + ky * sp, 0, H); }
      mouseT = Math.max(0, mouseT - dt);
      const A = held.has('run') ? 0 : weapon.sway;                           // hold Shift to steady your aim
      ax = cx + Math.sin(t * 1.7) * A + Math.sin(t * 0.6) * A * 0.6; ay = cy + Math.sin(t * 2.3 + 1) * A * 0.8;
      maybeSpawn(dt); updateAnimals(dt); updateShots(dt);
    };

    // ---------------------------------------------------------------- drawing
    const dot = (x, y, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, hh); };
    function drawSky(time) {
      const dl = env.dl, tw = 4 * dl * (1 - dl), gray = clamp(env.cloud * 0.5 + env.rain * 0.4, 0, 1), gcol = mix('#1c2432', '#9aa6b0', dl);
      let top = mix('#070c24', '#5aa9e6', dl), bot = mix('#17244a', '#c4e4f3', dl);
      const topC = mix(rgbHex(top), '#6f6fa8', tw * 0.25), botC = mix(rgbHex(bot), env.hour < 12 ? '#f6a98a' : '#f59a54', tw * 0.8);
      const g = ctx.createLinearGradient(0, 0, 0, HORIZON); g.addColorStop(0, mix(rgbHex(topC), rgbHex(gcol), gray)); g.addColorStop(1, mix(rgbHex(botC), rgbHex(gcol), gray));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, HORIZON + 4);
      if (env.night > 0.3) for (const s of stars) { ctx.globalAlpha = s.a * (env.night - 0.3) * (1 - gray) * (0.7 + 0.3 * Math.sin(time * 2 + s.x)); dot(s.x, s.y, 1, 1, '#fff'); }
      ctx.globalAlpha = 1;
      const hr = env.hour;
      if (hr >= 5.5 && hr <= 19) {                                            // the sun crosses the sky
        const u = (hr - 5.5) / 13.5, x = 24 + u * (W - 48), y = HORIZON - 6 - Math.sin(u * Math.PI) * 84;
        ctx.globalAlpha = 0.35 * (1 - gray); dot(x - 13, y - 13, 26, 26, '#fff3b0'); ctx.globalAlpha = (1 - gray * 0.8); dot(x - 8, y - 6, 16, 12, '#fff3b0'); dot(x - 6, y - 8, 12, 16, '#fff3b0'); dot(x - 5, y - 5, 10, 10, '#ffe27a'); ctx.globalAlpha = 1;
      } else {
        const hh = hr >= 19 ? hr - 19 : hr + 5, u = clamp(hh / 10.5, 0, 1), x = 24 + u * (W - 48), y = HORIZON - 6 - Math.sin(u * Math.PI) * 80;
        ctx.globalAlpha = 1 - gray * 0.7; dot(x - 6, y - 4, 12, 8, '#e8ecf5'); dot(x - 4, y - 6, 8, 12, '#e8ecf5'); dot(x - 1, y - 4, 4, 3, '#cfd6e6'); dot(x + 2, y - 6, 4, 5, mix('#070c24', '#17244a', 0.5)); ctx.globalAlpha = 1;
      }
      const ca = 0.3 + 0.55 * gray;                                           // slow clouds
      for (let i = 0; i < 6; i++) {
        const x = ((i * 97 + time * (3 + i * 1.3)) % (W + 120)) - 60, y = 14 + (i * 23) % 62;
        ctx.globalAlpha = ca * (0.5 + 0.5 * dl); const c = gray > 0.4 ? mix('#c0c8d0', '#6a7580', 1 - dl * 0.8) : mix('#7a86a0', '#ffffff', dl);
        dot(x, y, 34, 6, c); dot(x + 6, y - 5, 20, 6, c); dot(x + 22, y - 3, 16, 5, c); ctx.globalAlpha = 1;
      }
    }
    function rgbHex(c) { const m = c.match(/\d+/g); return '#' + m.slice(0, 3).map(v => ('0' + (+v).toString(16)).slice(-2)).join(''); }

    function drawAnimal(a) {
      const sp = a.sp, s = a.s, f = a.dir;
      const base = a.y - a.alt - (a.hop || 0) - (a.bob || 0);
      // shadow on the grass
      ctx.globalAlpha = a.st === 'dead' ? 0.15 : 0.25; dot(a.x - sp.hit[0] * s * 0.9, a.y, Math.round(sp.hit[0] * 1.8 * s), Math.max(1, Math.round(2 * s)), '#12260f'); ctx.globalAlpha = 1;
      let ox = a.x, oy = base, rot = 0;
      if (a.st === 'dead') { rot = f * Math.min(1, a.dying / 0.35) * (sp.size === 'large' ? 1.25 : 1.45); ctx.save(); ctx.translate(Math.round(a.x), Math.round(a.y - a.alt)); ctx.rotate(rot); ctx.globalAlpha = clamp(1.4 - a.dying, 0, 1); ox = 0; oy = 0; }
      const R = (x, y, w, hh, c) => { ctx.fillStyle = c; const X = f > 0 ? x : -x - w; ctx.fillRect(Math.round(ox + X * s), Math.round(oy + y * s), Math.max(1, Math.round(w * s)), Math.max(1, Math.round(hh * s))); };
      sp.draw(R, a);
      if (sp.legend && a.st !== 'dead') { for (let i = 0; i < 3; i++) { const k = (t * 1.3 + i / 3) % 1; ctx.globalAlpha = 1 - k; dot(a.x + Math.sin(i * 5 + t) * 18 * s, base - 8 * s - k * 40 * s, 2, 2, '#fff7c4'); } ctx.globalAlpha = 1; }
      if (a.st === 'dead') ctx.restore();
    }
    function drawShots() {
      for (const s of shots) {
        const u = clamp(s.t / s.dur, 0, 1), x = lerp(s.x0, s.x1, u), y = lerp(s.y0, s.y1, u) - Math.sin(u * Math.PI) * (s.w === 'bow' ? 6 : 12), k = lerp(1, 0.45, u);
        if (s.w === 'bow') {
          const dx = s.x1 - s.x0, dy = s.y1 - s.y0, L = Math.hypot(dx, dy) || 1, len = 14 * k;
          ctx.strokeStyle = '#d9c8a0'; ctx.lineWidth = Math.max(1, 2 * k); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dx / L * len, y - dy / L * len); ctx.stroke();
          dot(x - 1, y - 1, 2, 2, '#9aa4ad');
        } else { dot(x - 1, y - 1, Math.max(2, Math.round(3 * k)), Math.max(2, Math.round(3 * k)), '#cbc6b8'); }
      }
      for (const p of parts) {
        if (p.arrow) {                                       // a missed arrow stands in the grass for a while
          ctx.globalAlpha = Math.min(1, p.life); dot(p.x, p.y - 6, 1, 7, '#d9c8a0'); dot(p.x - 1, p.y - 8, 3, 2, '#e8e2d0'); ctx.globalAlpha = 1;
        } else dot(p.x, p.y, 2, 2, p.c);
      }
    }
    function drawWeapon() {
      const bx = W * 0.74 + (ax - W * 0.74) * 0.25, by = H + 6, dx = ax - bx, dy = ay - by, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux;
      const ready = cool < 0.3, pull = ready ? 1 : 0;
      const line = (x0, y0, x1, y1, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, Math.round(y0) + 0.5); ctx.lineTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5); ctx.stroke(); };
      ctx.lineCap = 'butt';
      if (weapon.id === 'bow') {
        const grip = [bx + ux * 34, by + uy * 34];
        const tipA = [grip[0] + px * 38 - ux * 12, grip[1] + py * 38 - uy * 12], tipB = [grip[0] - px * 38 - ux * 12, grip[1] - py * 38 - uy * 12];
        ctx.strokeStyle = '#5a3b22'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tipA[0], tipA[1]); ctx.quadraticCurveTo(grip[0] + ux * 16, grip[1] + uy * 16, tipB[0], tipB[1]); ctx.stroke();
        ctx.strokeStyle = '#a97c45'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(tipA[0], tipA[1]); ctx.quadraticCurveTo(grip[0] + ux * 16, grip[1] + uy * 16, tipB[0], tipB[1]); ctx.stroke();
        const nock = [bx + ux * (ready ? 14 : 30), by + uy * (ready ? 14 : 30)];
        line(tipA[0], tipA[1], nock[0], nock[1], 'rgba(240,236,220,0.9)'); line(tipB[0], tipB[1], nock[0], nock[1], 'rgba(240,236,220,0.9)');
        if (pull) { line(nock[0], nock[1], grip[0] + ux * 30, grip[1] + uy * 30, '#d9c8a0', 2); line(grip[0] + ux * 30, grip[1] + uy * 30, grip[0] + ux * 34, grip[1] + uy * 34, '#9aa4ad', 2); }
        dot(bx - 5, by - 12, 10, 14, '#f0b98a');                                              // the hand on the string
      } else {
        const g0 = [bx, by], g1 = [bx + ux * 28, by + uy * 28];
        line(g0[0], g0[1], g1[0], g1[1], '#6b4a2a', 4); line(g0[0], g0[1], g1[0], g1[1], '#a97c45', 2);
        const a1 = [g1[0] + px * 9 + ux * 12, g1[1] + py * 9 + uy * 12], a2 = [g1[0] - px * 9 + ux * 12, g1[1] - py * 9 + uy * 12];
        line(g1[0], g1[1], a1[0], a1[1], '#6b4a2a', 3); line(g1[0], g1[1], a2[0], a2[1], '#6b4a2a', 3);
        const pouch = [g1[0] + ux * (ready ? 2 : 14) + 0, g1[1] + uy * (ready ? 2 : 14)];
        line(a1[0], a1[1], pouch[0], pouch[1], '#c0392b', 1); line(a2[0], a2[1], pouch[0], pouch[1], '#c0392b', 1);
        if (ready) dot(pouch[0] - 1, pouch[1] - 1, 3, 3, '#cbc6b8');
        dot(bx - 6, by - 10, 12, 14, who === 'baby' ? '#f6c9a2' : '#f0b98a');
      }
    }
    function drawCrosshair() {
      const r = 7, c = cool > 0.3 ? 'rgba(255,170,150,0.9)' : 'rgba(255,248,214,0.95)', x = Math.round(ax), y = Math.round(ay);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 0.5, y + 0.5, r, 0, 7); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + 0.5, y + 0.5, r, 0, 7); ctx.stroke();
      for (const [a, b, w, hh] of [[-r - 4, 0, 6, 1], [r - 1, 0, 6, 1], [0, -r - 4, 1, 6], [0, r - 1, 1, 6]]) { dot(x + a - (w === 1 ? 0 : 0), y + b, w, hh, c); }
      dot(x, y, 1, 1, c);
    }

    h.draw = function (time) {
      ctx.save();
      if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * 6 * shake / 0.45), Math.round((Math.random() - 0.5) * 6 * shake / 0.45));
      drawSky(time); ctx.drawImage(bg, 0, 0);
      const list = animals.slice().sort((p, q) => p.y - q.y);
      for (const a of list) drawAnimal(a);
      drawShots(); ctx.drawImage(fg, 0, 0);
      env.drawLighting([{ x: ax, y: ay, r: 90, a: 0.5 }, { x: W / 2, y: H - 20, r: 60, a: 0.35 }]);
      env.drawWeather();
      drawWeapon(); drawCrosshair();
      ctx.restore();
      if (redFlash > 0) { ctx.fillStyle = `rgba(190,30,20,${(0.35 * redFlash / 0.5).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
      if (fade > 0) { ctx.fillStyle = `rgba(16,23,15,${fade.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    };
    return h;
  }
  window.createHunting = createHunting;
})();
