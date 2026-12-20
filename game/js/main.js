// Game loop, rendering, input and player movement.
(function () {
  'use strict';
  const VIEW_W = 480, VIEW_H = 270;       // internal resolution, scaled up by whole numbers
  const meta = window.WORLD_META;
  const T = meta.tile;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W; canvas.height = VIEW_H;

  const load = src => new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load ' + src)); i.src = src;
  });

  Promise.all([load('assets/tiles.png'), load('assets/objects.png'), load('assets/player.png'), load('assets/player_chop.png'), load('assets/player_fish.png')])
    .then(([tiles, objs, playerImg, chopImg, fishImg]) => start(tiles, objs, playerImg, chopImg, fishImg))
    .catch(e => { document.getElementById('msg').textContent = String(e); });

  function start(tilesImg, objsImg, playerImg, chopImg, fishImg) {
    const world = window.buildWorld(1337);
    const { W, H } = world;

    // ---------------------------------------------------------- scaling (whole-number only keeps pixels crisp)
    function resize() {
      const s = Math.max(1, Math.floor(Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H)));
      canvas.style.width = VIEW_W * s + 'px'; canvas.style.height = VIEW_H * s + 'px';
    }
    window.addEventListener('resize', resize); resize();

    // ---------------------------------------------------------- input
    const held = new Set(); let lastDir = 'down'; let usedControls = false;
    const KEYS = {
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    };
    window.addEventListener('keydown', e => {
      if (KEYS[e.code]) { e.preventDefault(); if (!held.has(KEYS[e.code])) lastDir = KEYS[e.code]; held.add(KEYS[e.code]); usedControls = true; }
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.add('run');
      else if ((e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); interact(); }
      else if (e.code === 'Escape') { if (fishing) stopFishing('You reel in the line.'); else cancelCheck(); }
    });
    window.addEventListener('keyup', e => {
      if ((e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') && fishing && fishing.state === 'charge') releaseCast();
      if (KEYS[e.code]) held.delete(KEYS[e.code]);
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.delete('run');
    });
    window.addEventListener('blur', () => { held.clear(); if (fishing && fishing.state === 'charge') stopFishing(); });

    // ---------------------------------------------------------- player
    const FW = 36, FH = 52, FOOT_Y = 44;                     // sprite frame size, and the row where his feet touch the ground
    const ROW = { down: 0, left: 1, right: 2, up: 3 };
    const player = { x: world.spawn.x, y: world.spawn.y, dir: 'down', frame: 0, t: 0, moving: false };
    const HB = { w: 12, h: 8 };                              // feet hitbox, centred on (x, y - 3)

    function tryMove(dx, dy) {
      const bx = player.x - HB.w / 2, by = player.y - HB.h + 1;
      // if something (a fresh stump, say) ended up under his feet, let him walk out of it rather than get wedged
      const stuck = world.blocked(bx, by, HB.w, HB.h);
      if (dx && (stuck || !world.blocked(bx + dx, by, HB.w, HB.h))) player.x += dx;
      if (dy && (stuck || !world.blocked(player.x - HB.w / 2, by + dy, HB.w, HB.h))) player.y += dy;
    }

    function update(dt) {
      let vx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      let vy = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      if (vx && vy) { if (lastDir === 'left' || lastDir === 'right') vy = 0; else vx = 0; }   // no diagonals: the most recently pressed axis wins
      if (fishing && (vx || vy)) stopFishing();            // walking away reels the line in
      if (task || fishing) { vx = 0; vy = 0; }
      player.moving = vx !== 0 || vy !== 0;
      if (player.moving) {
        const run = held.has('run');
        // whole-pixel steps on a fixed 60Hz tick: the same distance every tick, so scrolling never stutters
        const px = run ? 3 : 2;
        // face the most recently pressed direction that is still held
        player.dir = held.has(lastDir) ? lastDir : (vy < 0 ? 'up' : vy > 0 ? 'down' : vx < 0 ? 'left' : 'right');
        for (let i = 0; i < px; i++) tryMove(Math.sign(vx), Math.sign(vy));
        player.t += dt;
        const stepTime = run ? 0.075 : 0.11;
        player.frame = Math.floor(player.t / stepTime) % 4;
      } else { player.t = 0; player.frame = 0; }
    }

    // ---------------------------------------------------------- camera
    const cam = { x: player.x - VIEW_W / 2, y: player.y - VIEW_H / 2 };
    function updateCamera(dt, snap) {
      const tx = Math.max(0, Math.min(W * T - VIEW_W, player.x - VIEW_W / 2));
      const ty = Math.max(0, Math.min(H * T - VIEW_H, player.y - VIEW_H / 2 - 10));
      // follow rigidly and keep the camera on whole pixels: a smoothed, fractional camera makes every sprite
      // round at a different moment, which reads as the whole scene wobbling
      cam.x = Math.round(tx); cam.y = Math.round(ty);
    }

    // ---------------------------------------------------------- drawing
    const cols = meta.cols;
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0); };
    function tileAt(i, dx, dy) { ctx.drawImage(tilesImg, (i % cols) * T, Math.floor(i / cols) * T, T, T, dx, dy, T, T); }
    // 4 edge bits (N,E,S,W: neighbour is something else) + the corners that matter
    function edgeKey(kind, x, y) {
      const same = (a, b) => { const v = world.at(a, b); return v === -1 || v === kind; };
      let m = 0;
      if (!same(x, y - 1)) m |= 1; if (!same(x + 1, y)) m |= 2; if (!same(x, y + 1)) m |= 4; if (!same(x - 1, y)) m |= 8;
      if (!same(x + 1, y - 1)) m |= 16; if (!same(x + 1, y + 1)) m |= 32; if (!same(x - 1, y + 1)) m |= 64; if (!same(x - 1, y - 1)) m |= 128;
      let k = m & 15;
      if (!(m & 1) && !(m & 2) && (m & 16)) k |= 16;
      if (!(m & 4) && !(m & 2) && (m & 32)) k |= 32;
      if (!(m & 4) && !(m & 8) && (m & 64)) k |= 64;
      if (!(m & 1) && !(m & 8) && (m & 128)) k |= 128;
      return k;
    }
    const edgeCache = new Map();
    function cachedKey(kind, x, y) {
      const id = (y * W + x) * 4 + kind; let k = edgeCache.get(id);
      if (k === undefined) { k = edgeKey(kind, x, y); edgeCache.set(id, k); } return k;
    }

    function spr(name, x, y, alpha) {         // draw an object so its anchor lands on (x, y)
      const o = meta.objects[name];
      if (alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(objsImg, o.x, o.y, o.w, o.h, Math.round(x) - o.ax - cam.x, Math.round(y) - o.ay - cam.y, o.w, o.h);
      if (alpha < 1) ctx.globalAlpha = 1;
    }
    // leafy canopies fade out when he walks behind them, so he never disappears into the woods
    const CANOPY = /^(oak|pine|lean_half)/;

    function drawGround(time) {
      const x0 = Math.max(0, Math.floor(cam.x / T)), x1 = Math.min(W - 1, Math.floor((cam.x + VIEW_W) / T));
      const y0 = Math.max(0, Math.floor(cam.y / T)), y1 = Math.min(H - 1, Math.floor((cam.y + VIEW_H) / T));
      const wf = Math.floor(time / 0.7) % 2;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = Math.round(x * T - cam.x), dy = Math.round(y * T - cam.y);
        const g = world.ground[y * W + x], h = hash(x, y);
        tileAt(meta.grass[h % 4], dx, dy);
        if (g === 1) tileAt(meta.water[cachedKey(1, x, y)][wf], dx, dy);
        else if (g === 2) tileAt(meta.path[cachedKey(2, x, y)][(h >>> 3) % 4], dx, dy);
      }
    }

    function drawWorld(time) {
      drawGround(time);
      const margin = 80;
      const l = cam.x - margin, r = cam.x + VIEW_W + margin, t = cam.y - margin - 100, b = cam.y + VIEW_H + margin + 100;
      for (const f of world.flats) { if (f.x < l || f.x > r || f.y < cam.y - 20 || f.y > b) continue; spr(f.type, f.x, f.y); }
      // depth sort: everything standing on the ground is ordered by where its feet are
      const list = [];
      for (const o of world.objects) if (o.x > l && o.x < r && o.y > t && o.y < b) list.push(o);
      list.push({ type: '_player', y: player.y });
      list.sort((a, c) => a.y - c.y);
      for (const o of list) {
        if (o.type === '_player') drawPlayer();
        else if (o.type === 'campfire') spr('campfire' + (Math.floor(time / 0.12) % 4), o.x, o.y);
        else {
          let alpha = 1;
          if (o.y > player.y && CANOPY.test(o.type) && Math.abs(o.x - player.x) < 40 && player.y > o.y - 100 && player.y - 50 < o.y - 24) alpha = 0.5;
          const sh = o.shake > 0 ? (Math.floor(o.shake * 40) % 2 ? 1.5 : -1.5) : 0;
          spr(o.type, o.x + sh, o.y, alpha);
        }
      }
      drawChips();
    }
    // wood chips that fly when chopping
    const chipsFx = [];
    function burst(x, y, grey) {
      for (let i = 0; i < 7; i++) chipsFx.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: -40 - Math.random() * 70, life: 0.5 + Math.random() * 0.3, c: ['#d8b27a', '#b58b57', grey ? '#968978' : '#8a5a3a'][i % 3] });
    }
    function updateChips(dt) { for (const p of chipsFx) { p.life -= dt; p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } while (chipsFx.length && chipsFx[0].life <= 0) chipsFx.shift(); }
    function drawChips() { for (const p of chipsFx) { if (p.life <= 0) continue; ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x - cam.x), Math.round(p.y - cam.y), 2, 2); } }

    // chopping has its own, larger frames (48x60) so the axe fits: wind-up, swing, impact, recover
    const CW = 48, CH = 60, CFOOT = 52;
    function chopFrame(task) {
      const p = (task.t / task.hitEvery) % 1;               // a hit lands each time p wraps back to 0
      return p < 0.06 ? 2 : p < 0.2 ? 3 : p < 0.55 ? 0 : p < 0.86 ? 1 : 2;
    }
    function drawPlayer() {
      const px = Math.round(player.x) - cam.x, py = Math.round(player.y) - cam.y;
      if (fishing) { drawFishing(px, py); return; }
      if (task && task.chop) {
        ctx.drawImage(chopImg, chopFrame(task) * CW, ROW[player.dir] * CH, CW, CH, px - CW / 2, py - CFOOT, CW, CH);
        return;
      }
      ctx.drawImage(playerImg, player.frame * FW, ROW[player.dir] * FH, FW, FH, px - FW / 2, py - FOOT_Y, FW, FH);
    }

    // ---------------------------------------------------------- fishing
    // states: cast -> wait (random) -> bite (a short window to press E) -> reel -> caught.  Walking away reels in.
    let fishing = null, fishCaught = 0, meals = 0;
    const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const CATCH = [['Perch', 38], ['Bluegill', 26], ['Rainbow trout', 20], ['Largemouth bass', 11], ['Old boot', 5]];
    // where a cast would land: the first water ahead of him (power 0 = min distance), out to CAST_REACH px further
    // at full power; the line stops at the far shore if the pond is smaller than that
    const CAST_REACH = 200, CHARGE_TIME = 1.1;
    function waterSpot(power = 0) {
      if ((task || fishing) && !(fishing && fishing.state === 'charge')) return null;
      const [dx, dy] = DIRV[player.dir], sx = player.x, sy = player.y - 4;
      const isWater = d => world.at(Math.floor((sx + dx * d) / T), Math.floor((sy + dy * d) / T)) === 1;
      for (let d = 10; d <= 40; d += 3) {
        if (!isWater(d)) continue;
        const reach = d + 12 + power * CAST_REACH;
        let far = d;
        for (let e = d + 3; e <= reach; e += 3) { if (!isWater(e)) break; far = e; }
        return { x: Math.round(sx + dx * far), y: Math.round(sy + dy * far), dist: far, first: d };
      }
      return null;
    }
    // holding the button winds up the cast (state 'charge'); letting go throws it as far as the power allows
    function startCharge() {
      fishing = { state: 'charge', t: 0, power: 0, bx: 0, by: 0, nib: 0, nextNib: 0 };
      hideCheck(); updatePrompt();
    }
    function releaseCast() {
      const f = fishing, spot = waterSpot(f.power);
      if (!spot) { stopFishing(); return; }
      Object.assign(f, { state: 'cast', t: 0, bx: spot.x, by: spot.y, wait: 2.5 + Math.random() * 4.5, nib: 0, nextNib: 1 + Math.random() * 1.5 });
      updatePrompt();
    }
    function stopFishing(msg) { fishing = null; if (msg) toast(msg); updatePrompt(); }
    function fishAction() {
      const f = fishing;
      if (f.state === 'bite') {
        let r = Math.random() * 100, pick = CATCH[0];
        for (const c of CATCH) { if ((r -= c[1]) < 0) { pick = c; break; } }
        f.state = 'reel'; f.t = 0; f.catch = pick[0]; splash(f.bx, f.by);
      } else if (f.state === 'wait') stopFishing('You reel in the line. Nothing yet.');
    }
    function splash(x, y) { for (let i = 0; i < 8; i++) chipsFx.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -50 - Math.random() * 50, life: 0.4 + Math.random() * 0.25, c: i % 2 ? '#dff1f5' : '#a9d4e0' }); }
    function updateFishing(dt) {
      const f = fishing; if (!f) return;
      f.t += dt;
      if (f.state === 'charge') { f.power = Math.min(1, f.t / CHARGE_TIME); return; }
      if (f.state === 'cast' && f.t >= 0.65) { f.state = 'wait'; f.t = 0; splash(f.bx, f.by); updatePrompt(); }
      else if (f.state === 'wait') {
        if (f.nib > 0) f.nib -= dt;
        if (f.t > f.nextNib && f.t < f.wait - 0.6) { f.nib = 0.22; f.nextNib = f.t + 0.9 + Math.random() * 1.6; }   // little nibbles keep you watching
        if (f.t >= f.wait) { f.state = 'bite'; f.t = 0; splash(f.bx, f.by); updatePrompt(); }
      } else if (f.state === 'bite' && f.t >= 1.0) stopFishing('It got away…');
      else if (f.state === 'reel' && f.t >= 0.85) {
        const what = f.catch; fishing = null;
        if (what === 'Old boot') toast('You reeled in an old boot. Better luck next time.', 3200);
        else { fishCaught++; renderSteps(); toast(`You caught a ${what}!`, 3000); }
        updatePrompt();
      }
    }
    // rod hand/tip positions in the 48x60 fishing frames (facing right; left is mirrored); [hand, tip] per pose: cast, hold, reel
    const ROD = {
      right: [[[27, 30], [16, 9]], [[31, 35], [50, 25]], [[29, 31], [44, 12]]],
      down:  [[[33, 30], [36, 12]], [[31, 37], [37, 52]], [[32, 33], [38, 19]]],
      up:    [[[33, 30], [34, 12]], [[31, 37], [35, 23]], [[32, 33], [35, 15]]],
    };
    const dot = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    function pline(x0, y0, x1, y1, c, sag) {                   // pixel line, optionally drooping in the middle
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      ctx.fillStyle = c;
      for (let i = 0; i <= n; i++) { const t = i / n; ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t + (sag || 0) * 4 * t * (1 - t)), 1, 1); }
    }
    function drawCharge(f, px, py) {                                          // power meter + a marker where the bobber would land
      const spot = waterSpot(f.power);
      if (spot) {
        const mx = Math.round(spot.x - cam.x), my = Math.round(spot.y - cam.y);
        ctx.strokeStyle = 'rgba(255,244,207,0.8)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(mx + 0.5, my + 3.5, 5, 2.5, 0, 0, 7); ctx.stroke();
        dot(mx, my + 3, 1, 1, '#fff4cf');
      }
      const w = 30, x0 = px - w / 2, y0 = py + 6;
      dot(x0 - 1, y0 - 1, w + 2, 6, '#2a1d12'); dot(x0, y0, w, 4, '#5a4632');
      dot(x0, y0, Math.round(w * f.power), 4, f.power >= 1 ? '#e0a23a' : '#8fc46a');
    }
    function drawFishing(px, py) {
      const f = fishing, d = player.dir;
      const pose = f.state === 'reel' ? 2 : (f.state === 'charge' || (f.state === 'cast' && f.t < 0.3)) ? 0 : 1;
      const mirror = d === 'left', key = mirror ? 'right' : d;
      const [hnd, tip] = ROD[key][pose];
      const X = x => px - 24 + (mirror ? 48 - x : x), Y = y => py - 52 + y;
      let tx = X(tip[0]), ty = Y(tip[1]);
      if (f.state === 'bite') ty += (Math.floor(time * 20) % 2) * 2 - 1;       // rod tip shakes
      const hx = X(hnd[0]), hy = Y(hnd[1]);
      const rod = () => { pline(hx, hy + 1, tx, ty + 1, '#6b4a2a'); pline(hx, hy, tx, ty, '#cfa264'); };
      if (d === 'up') rod();                                                   // facing away: the rod is out in front of him, behind his body
      const row = ROW[d], col = pose;
      ctx.drawImage(fishImg, col * CW, row * CH, CW, CH, px - CW / 2, py - CFOOT, CW, CH);
      if (d !== 'up') rod();
      if (f.state === 'charge') { drawCharge(f, px, py); return; }
      // line and bobber
      let bx = f.bx - cam.x, by = f.by - cam.y;
      const bob = f.state === 'wait' ? (f.nib > 0 ? 1 : Math.floor(time * 1.6) % 2 ? 0 : 0) : f.state === 'bite' ? 2 : 0;
      if (f.state === 'cast') {
        if (f.t < 0.3) return;
        const u = Math.min(1, (f.t - 0.3) / 0.35); bx = tx + (bx - tx) * u; by = ty + (by - ty) * u - Math.sin(u * Math.PI) * 16;
      } else if (f.state === 'reel') {
        const u = Math.min(1, f.t / 0.85); bx = bx + (tx - bx) * u; by = by + (ty - by) * u - Math.sin(u * Math.PI) * 10;
      }
      pline(tx, ty, bx, by + bob, 'rgba(240,236,220,0.85)', f.state === 'wait' || f.state === 'cast' ? 7 : 2);
      const water = f.state === 'wait' || f.state === 'bite';
      if (water) {                                                              // ripples on the water
        const r = f.state === 'bite' ? (time * 14) % 8 : (time * 2.2) % 6, a = 1 - r / (f.state === 'bite' ? 8 : 6);
        ctx.strokeStyle = `rgba(225,245,250,${0.6 * a})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(Math.round(bx) + 0.5, Math.round(by) + 3.5, 3 + r * 1.4, 1.5 + r * 0.6, 0, 0, 7); ctx.stroke();
      }
      if (f.state === 'reel' && f.t > 0.4) {                                    // the catch, dangling on the line
        const boot = f.catch === 'Old boot';
        dot(bx - 3, by + 1, 7, 3, boot ? '#4b3425' : '#9fb4bc'); dot(bx - 3, by + 3, 6, 1, boot ? '#30211a' : '#e9a24a');
        dot(bx + 4, by + 1, 2, 3, boot ? '#4b3425' : '#7f98a2'); if (!boot) dot(bx - 2, by + 1, 1, 1, '#1a1a1a');
      } else {
        dot(bx - 1, by - 2 + bob, 3, 2, '#d8402e'); if (f.state !== 'bite') dot(bx - 1, by + bob, 3, 1, '#f2efe6');   // bobber (dunked on a bite)
      }
      if (f.state === 'bite') {                                                 // "!" bubble: press E now
        const bxx = px - 4, byy = py - 66;
        dot(bxx - 1, byy - 1, 9, 12, '#2a1d12'); dot(bxx, byy, 7, 10, '#fff4cf'); dot(bxx + 3, byy + 1, 1, 5, '#c0392b'); dot(bxx + 3, byy + 7, 1, 1, '#c0392b');
      }
    }

    // ---------------------------------------------------------- cooking: a fish on a stick over the campfire
    const MEAL_LINES = ['Crispy skin, flaky inside. Perfect.', 'Smoky and delicious. Nothing beats a fish fresh from the pond.', 'That hits the spot.', 'Simple, hot and tasty. Camp life is good.'];
    function cookFish() {
      const dx = pit.x - player.x, dy = pit.y - player.y;
      player.dir = Math.abs(dx) > Math.abs(dy) * 1.3 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      startTask('Cooking your fish…', 3.4, () => {
        fishCaught--; meals++; renderSteps(); updatePrompt();
        toast(MEAL_LINES[(meals - 1) % MEAL_LINES.length], 3600);
      }, { cook: true });
    }
    function drawCooking() {
      if (!task || !task.cook || !pit) return;
      const u = Math.min(1, task.t / task.secs), x = Math.round(pit.x - cam.x), y = Math.round(pit.y - cam.y);
      const sy = y - 14 + Math.round(Math.sin(time * 5) * 0.4);
      dot(x - 14, y - 12, 2, 12, '#5a3b22'); dot(x + 12, y - 12, 2, 12, '#5a3b22');          // two forked sticks
      dot(x - 15, y - 13, 2, 2, '#5a3b22'); dot(x + 12, y - 13, 2, 2, '#5a3b22');
      dot(x - 14, sy, 28, 2, '#8a6338'); dot(x - 14, sy, 28, 1, '#a97c45');                   // the spit
      // the fish goes from silvery to golden to brown as it cooks
      const body = u < 0.35 ? '#9fb4bc' : u < 0.7 ? '#d6a65a' : '#a8662c', belly = u < 0.35 ? '#e6eef0' : u < 0.7 ? '#f0cc7e' : '#c98a42';
      dot(x - 6, sy - 3, 12, 5, body); dot(x - 6, sy + 1, 11, 1, belly);
      dot(x + 6, sy - 2, 3, 3, body); dot(x + 8, sy - 4, 2, 7, body);                         // tail
      dot(x - 5, sy - 2, 1, 1, '#1a1a1a');
      if (u > 0.45) for (let i = 0; i < 3; i++) dot(x - 4 + i * 4, sy - 2 + (i % 2), 1, 1, '#6b3d1a');   // grill marks
    }
    function steam(dt) {
      if (task && task.cook && pit && Math.random() < dt * 14) chipsFx.push({ x: pit.x - 6 + Math.random() * 12, y: pit.y - 18, vx: (Math.random() - 0.5) * 12, vy: -60 - Math.random() * 25, life: 0.45 + Math.random() * 0.3, c: Math.random() < 0.5 ? '#f2efe6' : '#d8d2c2' });
    }

    function drawGlow(time) {
      const c = world.camp;
      if (!c) return;
      const fx = c.x - cam.x, fy = c.y - 22 - cam.y;
      if (fx < -120 || fx > VIEW_W + 120 || fy < -120 || fy > VIEW_H + 120) return;
      const flick = 0.9 + 0.1 * Math.sin(time * 9) + 0.05 * Math.sin(time * 23);
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 78 * flick);
      g.addColorStop(0, 'rgba(255,170,70,0.20)'); g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
      ctx.fillRect(fx - 90, fy - 90, 180, 180); ctx.globalCompositeOperation = 'source-over';
    }

    // ---------------------------------------------------------- camping: find a spot, pitch the tent, build the fire
    // phase: search -> confirm (a good spot was found) -> pitch -> fire -> light -> done
    let phase = 'search', task = null, check = null, checkSpot = null, ghostUntil = 0, pit = null;
    const $ = id => document.getElementById(id);
    let wood = 0; const WOOD_NEEDED = 3;
    function renderSteps() {
      const tentDone = phase === 'fire' || phase === 'light' || phase === 'done';
      const fireDone = phase === 'done';
      const done = [phase !== 'search' && phase !== 'confirm', tentDone, fireDone || wood >= WOOD_NEEDED, fireDone];
      const labels = ['Find a good spot to camp', 'Pitch your tent', `Gather firewood (${done[2] ? WOOD_NEEDED : Math.min(wood, WOOD_NEEDED)}/${WOOD_NEEDED})`, 'Build a campfire'];
      const now = done.indexOf(false);
      $('steps').innerHTML = labels.map((s, i) =>
        `<li class="${done[i] ? 'done' : i === now ? 'now' : ''}"><span class="box">${done[i] ? '✓' : i === now ? '›' : '·'}</span><span>${s}</span></li>`).join('') +
        (phase === 'done' ? '<li class="now"><span class="box">★</span><span>Camp is set. Time to relax.</span></li>' : '');
      $('inv').innerHTML = `<span>Firewood <b>${wood}</b></span>` + (fishCaught ? `<span>Fish <b>${fishCaught}</b></span>` : '') + (meals ? `<span>Meals <b>${meals}</b></span>` : '');
    }
    let toastTimer = 0;
    function toast(msg, ms) {
      const t = $('toast'); t.textContent = msg; t.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2600);
    }
    function showCheck(res) {
      const rows = res.checks.map(c => `<div class="row"><span class="${c.ok ? 'yes' : 'no'}">${c.ok ? '✓' : '✗'}</span><span>${c.ok ? c.good : c.bad}</span></div>`).join('');
      const foot = res.ok ? '<div class="foot">A great spot! Press <kbd>E</kbd> again to make camp here.</div>'
                          : '<div class="foot">Keep looking. Ponds and groves are a good place to start.</div>';
      $('check').innerHTML = `<h3>${res.ok ? 'This looks like a good spot' : 'Not quite right here'}</h3>${rows}${foot}`;
      $('check').classList.add('show');
    }
    function hideCheck() { $('check').classList.remove('show'); }
    function cancelCheck() { if (phase === 'confirm') phase = 'search'; check = null; ghostUntil = 0; hideCheck(); updatePrompt(); }
    function startTask(label, secs, done, extra) { task = Object.assign({ label, secs, t: 0, done }, extra || {}); $('ptext').textContent = label; $('progress').classList.add('show'); hideCheck(); updatePrompt(); }
    function nearPit() { return pit && Math.hypot(player.x - pit.x, player.y - pit.y) < 58; }

    const reach = () => ({ x: player.x, y: player.y - 4 });
    const chopTarget = () => (task || phase === 'confirm') ? null : world.choppableNear(player.x, player.y - 4, 30);
    const CHOP_SWING = 0.65;                                  // seconds per axe swing
    function chop(o) {
      const spec = world.CHOP[o.type];
      // face the thing he is chopping
      const r = o.rect, cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = cx - player.x, dy = cy - player.y;
      player.dir = Math.abs(dx) > Math.abs(dy) * 1.3 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      const label = o.type.startsWith('log') ? 'Chopping up the log…' : 'Chopping the dead tree…';
      startTask(label, spec.hits * CHOP_SWING, () => {
        world.removeObject(o); world.addObject(spec.left, o.x, o.y);
        wood += spec.wood; renderSteps(); updatePrompt();
        toast(`+${spec.wood} firewood${wood >= WOOD_NEEDED ? ' (enough for a fire!)' : ''}`);
      }, { chop: o, hitEvery: CHOP_SWING, nextHit: CHOP_SWING, hits: 0, grey: true });
    }
    function interact() {
      if (task) return;
      if (fishing) { fishAction(); return; }
      if (phase === 'fire' && nearPit()) {
        if (wood < WOOD_NEEDED) { toast(`You need ${WOOD_NEEDED} firewood for the fire. You have ${wood}.`, 3200); return; }
        wood -= WOOD_NEEDED; phase = 'light'; renderSteps();
        startTask('Building the fire…', 2.2, () => {
          pit.type = 'campfire'; pit.anim = true; world.camp = { x: pit.x, y: pit.y };
          phase = 'done'; renderSteps(); updatePrompt();
          $('check').innerHTML = '<h3>Camp is set</h3><div class="row"><span>Your tent is up and the fire is crackling. Nicely done. Catch a fish at the pond and cook it here.</span></div>';
          $('check').classList.add('show'); setTimeout(hideCheck, 6000);
        });
        return;
      }
      if (phase === 'done' && nearPit() && fishCaught > 0) { cookFish(); return; }
      const target = chopTarget();
      if (target) { chop(target); return; }
      const spot = phase === 'confirm' ? null : waterSpot();
      if (spot) { startCharge(); return; }
      if (phase !== 'confirm' && world.livingNear(player.x, player.y - 4, 26)) toast('That tree is alive. Look for dead, leaning or fallen wood to chop.', 3200);
      if (phase === 'search' || phase === 'confirm') {
        if (phase === 'confirm' && check && check.ok) {
          // commit: lay the camp out around where he is standing
          phase = 'pitch'; const spot = checkSpot; renderSteps();
          startTask('Pitching your tent…', 2.6, () => {
            world.addObject('tent', spot.x + world.CAMP.tent[0], spot.y + world.CAMP.tent[1]);
            pit = world.addObject('firepit', spot.x + world.CAMP.fire[0], spot.y + world.CAMP.fire[1]);
            phase = 'fire'; check = null; ghostUntil = 0; renderSteps(); updatePrompt();
          });
          return;
        }
        check = world.evalCamp(player.x, player.y); checkSpot = { x: player.x, y: player.y };
        ghostUntil = performance.now() + (check.ok ? 1e9 : 3000);
        phase = check.ok ? 'confirm' : 'search';
        showCheck(check); renderSteps(); updatePrompt();
      }
    }
    function updatePrompt() {
      const p = $('prompt'); let html = '';
      if (task) html = '';
      else if (phase === 'fire' && nearPit()) html = wood >= WOOD_NEEDED ? '<kbd>E</kbd> Build the fire' : `Need ${WOOD_NEEDED} firewood for the fire (you have ${wood})`;
      else if (phase === 'done' && nearPit() && fishCaught > 0) html = '<kbd>E</kbd> Cook a fish over the fire';
      else if (chopTarget()) html = '<kbd>E</kbd> Chop for firewood';
      else if (fishing && fishing.state === 'charge') html = 'Release <kbd>E</kbd> to cast &nbsp;·&nbsp; hold longer to cast farther';
      else if (fishing) html = fishing.state === 'bite' ? '<kbd>E</kbd> Hook it!' : fishing.state === 'wait' ? 'Waiting for a bite… &nbsp;·&nbsp; <kbd>E</kbd> Reel in' : '';
      else if (phase !== 'confirm' && waterSpot()) html = 'Hold <kbd>E</kbd> to cast a line';
      else if (phase === 'search') html = '<kbd>E</kbd> Check this spot for camping';
      else if (phase === 'confirm') html = '<kbd>E</kbd> Make camp here &nbsp;·&nbsp; <kbd>Esc</kbd> Cancel';
      else if (phase === 'fire') html = wood >= WOOD_NEEDED ? 'Walk over to the fire pit' : 'Chop dead, leaning or fallen wood for the fire';
      p.innerHTML = html; p.classList.toggle('show', !!html && !$('check').classList.contains('show'));
    }
    function updateCamp(dt) {
      updateFishing(dt); steam(dt);
      if (task) {
        task.t += dt;
        if (task.chop) {                                         // each swing: chips fly, the tree shudders, he swings his arms
          const o = task.chop; if (o.shake > 0) o.shake -= dt;
          while (task.t >= task.nextHit && task.hits < world.CHOP[o.type].hits) {
            task.hits++; task.nextHit += task.hitEvery; o.shake = 0.18;
            burst(o.rect.x + o.rect.w / 2, o.rect.y - 6 - Math.random() * 12, true);
          }
        }
        $('pfill').style.width = Math.min(100, task.t / task.secs * 100) + '%';
        if (task.t >= task.secs) { const d = task.done; task = null; player.frame = 0; $('progress').classList.remove('show'); d(); }
        return;
      }
      for (const o of world.objects) if (o.shake > 0) o.shake -= dt;
      // walking away from a good spot (or letting a failed check fade) closes the panel
      if (check && checkSpot && Math.hypot(player.x - checkSpot.x, player.y - checkSpot.y) > 36 && phase !== 'pitch') cancelCheck();
      updatePrompt();
    }
    function drawGhost(time) {
      if (!check || !checkSpot || performance.now() > ghostUntil) return;
      const C = world.CAMP, ok = check.ok;
      ctx.save(); ctx.globalAlpha = 0.55;
      spr('tent', checkSpot.x + C.tent[0], checkSpot.y + C.tent[1]); spr('firepit', checkSpot.x + C.fire[0], checkSpot.y + C.fire[1]);
      ctx.globalAlpha = 1;
      const x = Math.round(checkSpot.x - C.hw - cam.x), y = Math.round(checkSpot.y - C.up - cam.y), w = C.hw * 2, h = C.up + C.down;
      ctx.fillStyle = ok ? 'rgba(140,201,101,0.16)' : 'rgba(255,110,90,0.16)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = ok ? '#b6ec86' : '#ff8a72'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.lineDashOffset = -time * 10;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.restore();
    }

    // ---------------------------------------------------------- main loop
    const hint = document.getElementById('hint');
    let last = performance.now(), time = 0, moved = 0;
    updateCamera(0, true);
    const STEP = 1 / 60; let acc = 0;
    function frame(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; time += dt;
      acc += dt; while (acc >= STEP) { update(STEP); acc -= STEP; }
      updateCamp(dt); updateChips(dt); updateCamera(dt, false);
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      drawWorld(time); drawCooking(); drawGhost(time); drawGlow(time);
      if (usedControls && player.moving) moved += dt;
      if (moved > 4) hint.classList.add('hide');
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    renderSteps(); updatePrompt();
    window.__game = { player, world, cam, held, get phase() { return phase; }, get wood() { return wood; }, get fishing() { return fishing; }, get fishCaught() { return fishCaught; }, set fishCaught(v) { fishCaught = v; renderSteps(); }, get meals() { return meals; }, set wood(v) { wood = v; renderSteps(); }, interact };   // handy for debugging in the console
    document.getElementById('msg').textContent = '';
  }
})();
