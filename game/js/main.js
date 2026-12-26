// Game loop, rendering, input and player movement.
(function () {
  'use strict';
  const VIEW_W = 480, VIEW_H = 270;       // internal resolution, scaled up by whole numbers
  const meta = window.WORLD_META;
  const T = meta.tile;
  const audio = window.GameAudio;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W; canvas.height = VIEW_H;

  const load = src => new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load ' + src)); i.src = src;
  });

  Promise.all([load('assets/tiles.png'), load('assets/objects.png'), load('assets/player.png'), load('assets/player_chop.png'), load('assets/player_fish.png'), load('assets/baby.png'), load('assets/kid.png')])
    .then(([tiles, objs, playerImg, chopImg, fishImg, babyImg, kidImg]) => start(tiles, objs, playerImg, chopImg, fishImg, babyImg, kidImg))
    .catch(e => { document.getElementById('msg').textContent = String(e); });

  function start(tilesImg, objsImg, playerImg, chopImg, fishImg, babyImg, kidImg) {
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
    const isAct = c => c === 'KeyE' || c === 'Space' || c === 'Enter';
    window.addEventListener('keydown', e => {
      audio.init();
      if (hunting.active) { huntKey(e); return; }
      if (isAct(e.code)) held.add('act');
      if (KEYS[e.code]) { e.preventDefault(); if (!held.has(KEYS[e.code])) lastDir = KEYS[e.code]; held.add(KEYS[e.code]); usedControls = true; }
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.add('run');
      else if ((e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); interact(); }
      else if (e.code === 'KeyQ' && !e.repeat) { e.preventDefault(); cycleAction(); }
      else if ((e.code === 'Tab' || e.code === 'KeyC') && !e.repeat) { e.preventDefault(); switchChar(); }
      else if (e.code === 'Tab') e.preventDefault();
      else if (e.code === 'KeyJ' && !e.repeat) toggleJournal('fish');
      else if (e.code === 'KeyK' && !e.repeat) toggleJournal('collection');
      else if (e.code === 'KeyF' && !e.repeat) forageJournal();
      else if (e.code === 'KeyH' && !e.repeat) startHunting();
      else if (e.code === 'KeyM' && !e.repeat) toast(audio.toggleMute() ? 'Sound off' : 'Sound on', 1200);
      else if (e.code === 'Escape') { noted = null; if (fishing) stopFishing('You reel in the line.'); else cancelCheck(); }
    });
    window.addEventListener('keyup', e => {
      if (isAct(e.code)) held.delete('act');
      if (isAct(e.code) && fishing && fishing.state === 'charge') releaseCast();
      if (KEYS[e.code]) held.delete(KEYS[e.code]);
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.delete('run');
    });
    window.addEventListener('blur', () => { held.clear(); if (fishing && fishing.state === 'charge') stopFishing(); });

    // ---------------------------------------------------------- player
    const FW = 36, FH = 52, FOOT_Y = 44;                     // sprite frame size, and the row where his feet touch the ground
    const ROW = { down: 0, left: 1, right: 2, up: 3 };
    const player = { x: world.spawn.x, y: world.spawn.y, dir: 'down', frame: 0, t: 0, moving: false };
    const HB_DAD = { w: 12, h: 8 }, HB_BABY = { w: 8, h: 6 }, HB_KID = { w: 10, h: 7 };
    let HB = HB_DAD;                                         // feet hitbox, centred on (x, y - 3)
    // three playable characters: the grownup (dad), the baby toddler and the 9-year-old kid. `player` is whoever you are controlling right now;
    // the other one stands where you left them.
    const BW = 18, BH = 22, BFOOT = 19;                      // toddler sprite frame, and the row where his feet touch the ground
    const KW = 24, KH = 44, KFOOT = 41;                      // kid sprite frame, and the row where his feet touch the ground
    const ORDER = ['dad', 'baby', 'kid'];                    // Tab cycles through these
    const chars = { dad: null, baby: { x: world.spawn.x + 28, y: world.spawn.y + 6, dir: 'down' }, kid: { x: world.spawn.x - 26, y: world.spawn.y + 8, dir: 'down' } };
    let active = 'dad', swapFx = null, swing = null;
    const isBaby = () => active === 'baby', isKid = () => active === 'kid', isDad = () => active === 'dad';
    const BUTTERFLY_GOAL = 5, SWING_T = 0.55;
    let butterflyCount = 0, meadowFound = false, babyGoalMet = false, babyReturned = false, babyTime = 0, babyHinted = false, babyIntro = false;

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
      if (task || fishing || swapFx || swing || hunting.active) { vx = 0; vy = 0; }
      player.moving = vx !== 0 || vy !== 0;
      if (player.moving) {
        const run = held.has('run');
        // whole-pixel steps on a fixed 60Hz tick: the same distance every tick, so scrolling never stutters
        const px = isBaby() ? (run ? 2 : 1) : (run ? 3 : 2);   // kid walks like dad
        // face the most recently pressed direction that is still held
        player.dir = held.has(lastDir) ? lastDir : (vy < 0 ? 'up' : vy > 0 ? 'down' : vx < 0 ? 'left' : 'right');
        for (let i = 0; i < px; i++) tryMove(Math.sign(vx), Math.sign(vy));
        player.t += dt;
        const stepTime = isBaby() ? (run ? 0.1 : 0.17) : isKid() ? (run ? 0.08 : 0.12) : run ? 0.075 : 0.11;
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
    const CANOPY = /^(oak|pine|lean_half)/, FLAT = /^log_/;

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
      for (const d of dug) {                                                   // freshly dug patches
        if (d.x < l || d.x > r || d.y < cam.y - 10 || d.y > b) continue;
        const x = Math.round(d.x - cam.x), y = Math.round(d.y - cam.y);
        dot(x - 4, y - 1, 9, 3, '#5a3f27'); dot(x - 3, y - 2, 7, 1, '#6b4a2e'); dot(x - 2, y, 5, 1, '#46301e'); dot(x + 4, y - 3, 2, 1, '#6b4a2e');
      }
      drawRiver(time);
      drawPuddles();
      idle.drawWater();
      // logs lie flat on the ground: they go down before anything that stands or flies, so nothing passes behind one
      const shaking = o => o.shake > 0 ? (Math.floor(o.shake * 40) % 2 ? 1.5 : -1.5) : 0;
      for (const o of world.objects) if (FLAT.test(o.type) && o.x > l && o.x < r && o.y > t && o.y < b) spr(o.type, o.x + shaking(o), o.y);
      // depth sort: everything standing on the ground is ordered by where its feet are
      const list = [];
      for (const o of world.objects) if (!FLAT.test(o.type) && o.x > l && o.x < r && o.y > t && o.y < b) list.push(o);
      list.push({ type: '_player', y: player.y });
      for (const d of idle.drawables(active)) list.push(d);
      for (const d of wildlife.drawables(l, r, t, b)) list.push(d);
      if (pilePos) list.push({ type: '_pile', y: pilePos.y });
      for (const it of items) if (!collected.has(it.i) && it.x > l - 8 && it.x < r + 8 && it.y > t && it.y < b + 8) list.push({ type: '_item', it, y: it.y });
      for (const p of foraging.patches) if (foraging.ripe(p) && p.x > l && p.x < r && p.y > t && p.y < b) list.push({ type: '_forage', p, y: p.y });
      list.sort((a, c) => a.y - c.y);
      for (const o of list) {
        if (o.type === '_player') wading(player.x, player.y, drawPlayer);
        else if (o.type === '_other') wading(chars[o.who].x, chars[o.who].y, () => idle.draw(o.who));
        else if (o.type === '_stump') idle.drawStump(o.who);
        else if (o.type === '_critter') { if (o.c.flying || o.c.kind === 'frog') wildlife.draw(o.c); else wading(o.c.x, o.c.y, () => wildlife.draw(o.c)); }
        else if (o.type === '_pile') drawPile();
        else if (o.type === '_item') drawItem(o.it);
        else if (o.type === '_forage') foraging.draw(ctx, o.p, cam.x, cam.y);
        else if (o.type === 'river_rock') window.drawRiverRock(ctx, o, cam.x, cam.y);
        else if (o.type === 'campfire') spr('campfire' + (Math.floor(time / 0.12) % 4), o.x, o.y);
        else {
          let alpha = 1;
          if (o.y > player.y && CANOPY.test(o.type) && Math.abs(o.x - player.x) < 40 && player.y > o.y - 100 && player.y - 50 < o.y - 24) alpha = 0.5;
          spr(o.type, o.x + shaking(o), o.y, alpha);
        }
      }
      butterflies.draw();
      drawChips();
    }
    // standing in a shallow crossing: the water hides their feet
    const fordAt = (x, y) => world.river.ford[Math.floor((y - 3) / T) * W + Math.floor(x / T)];
    function wading(x, y, draw) {
      if (!fordAt(x, y)) { draw(); return; }
      const px = Math.round(x - cam.x), py = Math.round(y - cam.y);
      ctx.save(); ctx.beginPath(); ctx.rect(px - 40, py - 90, 80, 85); ctx.clip(); draw(); ctx.restore();
      const b = Math.floor(time * 5) % 2;
      dot(px - 9, py - 5, 18, 1, 'rgba(225,246,250,0.9)'); dot(px - 13 - b, py - 3, 7, 1, 'rgba(225,246,250,0.6)'); dot(px + 6 + b, py - 3, 7, 1, 'rgba(225,246,250,0.6)');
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
      if (task && task.puke) { drawPuking(px, py); return; }
      if (fishing) { drawFishing(px, py); return; }
      if (isBaby()) { drawBaby(px, py, player.dir, player.frame, swing); return; }
      if (isKid()) { ctx.drawImage(kidImg, player.frame * KW, ROW[player.dir] * KH, KW, KH, px - KW / 2, py - KFOOT, KW, KH); return; }
      if (task && task.chop) {
        ctx.drawImage(chopImg, chopFrame(task) * CW, ROW[player.dir] * CH, CW, CH, px - CW / 2, py - CFOOT, CW, CH);
        return;
      }
      ctx.drawImage(playerImg, player.frame * FW, ROW[player.dir] * FH, FW, FH, px - FW / 2, py - FOOT_Y, FW, FH);
    }

    // ---------------------------------------------------------- the toddler's butterfly net
    // pose of the net in world coordinates: wx, wy = his feet; t = seconds into a swing (null = held upright at his side)
    function netPose(wx, wy, dir, t) {
      const side = dir === 'left' ? -1 : 1, hx = wx + (dir === 'left' ? -4 : dir === 'right' ? 4 : 5), hy = wy - 4;
      let tx, ty;
      if (t === null) { tx = hx + side * 2; ty = hy - 13; }
      else {
        const phi = { right: 0, down: 90, left: 180, up: 270 }[dir];
        const u = t < 0.12 ? 0 : t < 0.4 ? (t - 0.12) / 0.28 : 1, e = u * u * (3 - 2 * u);
        const th = (phi - 70 + 140 * e) * Math.PI / 180;
        tx = hx + Math.cos(th) * 16; ty = hy + Math.sin(th) * 10;
      }
      const L = Math.hypot(tx - hx, ty - hy) || 1;
      return { hx, hy, tx, ty, cx: tx + (tx - hx) / L * 3, cy: ty + (ty - hy) / L * 3 };
    }
    // he only has the net while he is catching butterflies: in their meadow while they are up (or to finish a swing)
    const netOut = (wx, wy) => butterflies.awake && butterflies.inMeadow(wx, wy, 1.05);
    function drawNet(wx, wy, dir, t) {
      const n = netPose(wx, wy, dir, t), X = v => Math.round(v - cam.x), Y = v => Math.round(v - cam.y);
      pline(X(n.hx), Y(n.hy) + 1, X(n.tx), Y(n.ty) + 1, '#6b4a2a'); pline(X(n.hx), Y(n.hy), X(n.tx), Y(n.ty), '#cfa264');
      ctx.fillStyle = 'rgba(236,246,255,0.45)'; ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(X(n.cx) + 0.5, Y(n.cy) + 0.5, 4, 4, 0, 0, 7); ctx.fill(); ctx.stroke();
      dot(X(n.cx) - 1, Y(n.cy) - 1, 1, 1, 'rgba(255,255,255,0.7)');
    }
    function drawBaby(px, py, dir, frame, sw, rec) {
      const wx = rec ? rec.x : player.x, wy = rec ? rec.y : player.y, t = sw ? sw.t : null;
      const net = !!sw || netOut(wx, wy);
      if (net && dir === 'up') drawNet(wx, wy, dir, t);                           // facing away: the net is behind him
      // after butterflies he gets his laughing face: rows 4-7 of the sheet
      const chasing = !rec && net;
      ctx.drawImage(babyImg, frame * BW, (ROW[dir] + (chasing ? 4 : 0)) * BH, BW, BH, px - BW / 2, py - BFOOT, BW, BH);
      if (net && dir !== 'up') drawNet(wx, wy, dir, t);
    }

    // ---------------------------------------------------------- fishing
    // states: cast -> wait (random) -> bite (a short window to press E) -> reel -> caught.  Walking away reels in.
    let fishing = null, meals = 0;
    const creel = [];                                        // species names of the fish you are carrying, oldest first
    const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    // species: w = how common in [shallow, mid, deep] water; lb = weight range; d = how hard it fights
    const FISH = [
      { n: 'Perch', w: [40, 22, 5], lb: [0.3, 1.4], d: 0.2 },
      { n: 'Bluegill', w: [34, 20, 6], lb: [0.2, 1.0], d: 0.2 },
      { n: 'Rainbow trout', w: [8, 26, 22], lb: [1, 4.5], d: 0.5, twi: 2.2, night: 0.4 },
      { n: 'Largemouth bass', w: [2, 16, 34], lb: [2, 9], d: 0.7 },
      { n: 'Catfish', w: [0, 5, 18], lb: [3, 14], d: 0.75, night: 4, day: 0.3 },
      { n: 'Golden trout', w: [0, 1, 6], lb: [1, 3], d: 1, twi: 3, rare: true },
      { n: 'Brook trout', w: [0, 0, 0], lb: [0.3, 3], d: 0.45 },        // only in the creek
      { n: 'Old boot', w: [10, 5, 1], lb: [1, 2], d: 0.1, boot: true },
    ];
    const DEPTH = ['shallow', 'mid-depth', 'deep'];
    // the creek holds trout and nothing else, and the deeper the water the bigger they run: lb = [shallow, mid, pool]
    const CREEK = { 'Rainbow trout': [[0.4, 1.2], [0.9, 2.4], [2.2, 4.5]], 'Brook trout': [[0.3, 0.8], [0.6, 1.4], [1.3, 3]] };
    const creekDepth = (x, y) => world.river.depth[Math.floor(y / T) * W + Math.floor(x / T)];      // 0 = not the creek
    function pickCreek(depth) {
      const name = Math.random() < 0.55 ? 'Rainbow trout' : 'Brook trout', sp = FISH.find(s => s.n === name);
      return Object.assign({}, sp, { lb: CREEK[sp.n][depth] });
    }
    let journal = {};
    try { journal = JSON.parse(localStorage.getItem('outdoorsy-journal') || '{}') || {}; } catch (e) { journal = {}; }
    function saveJournal() { try { localStorage.setItem('outdoorsy-journal', JSON.stringify(journal)); } catch (e) { /* private mode */ } }
    function pickFish(depth) {
      const ph = env.phase; let total = 0;
      const ws = FISH.map(f => {
        let w = f.w[depth];
        if (f.twi && (ph === 'dawn' || ph === 'dusk')) w *= f.twi;
        if (f.night !== undefined && ph === 'night') w *= f.night;
        if (f.day !== undefined && ph === 'day') w *= f.day;
        total += w; return w;
      });
      let r = Math.random() * total;
      for (let i = 0; i < FISH.length; i++) { if ((r -= ws[i]) < 0) return FISH[i]; }
      return FISH[0];
    }
    const journalEl = () => document.getElementById('journal');
    function renderJournal() {
      const rows = FISH.filter(f => !f.boot).map(f => { const j = journal[f.n];
        return j ? `<div class="row"><span>${f.n}</span><span>${j.count} caught &middot; best ${j.best.toFixed(1)} lb</span></div>` : `<div class="row dim"><span>???</span><span>not caught yet</span></div>`; });
      journalEl().innerHTML = '<h3>Fishing journal</h3>' + rows.join('') + '<div class="foot">Press J to close</div>';
    }
    let journalMode = null;
    function toggleJournal(mode) {
      const el = journalEl();
      if (el.classList.contains('show') && journalMode === mode) { el.classList.remove('show'); return; }
      journalMode = mode; if (mode === 'collection') renderCollection(); else if (mode === 'hunt') el.innerHTML = hunting.logHtml(); else renderJournal(); el.classList.add('show');
    }
    // where a cast would land: the first water ahead of him (power 0 = min distance), out to CAST_REACH px further
    // at full power; the line stops at the far shore if the pond is smaller than that
    const BABY_REACH = 30, CAST_REACH = 200, CHARGE_TIME = 1.1;
    const REEL_REF = 110;                                   // px of line: a cast this long reels in at the base speed
    function waterSpot(power = 0) {
      if ((task || fishing) && !(fishing && fishing.state === 'charge')) return null;
      const [dx, dy] = DIRV[player.dir], sx = player.x, sy = player.y - 4;
      const isWater = d => world.at(Math.floor((sx + dx * d) / T), Math.floor((sy + dy * d) / T)) === 1;
      for (let d = 10; d <= 40; d += 3) {
        if (!isWater(d)) continue;
        // the toddler's stick only ever gets the hook into the shallows
        const reach = isBaby() ? d + 12 + power * BABY_REACH : d + 12 + power * CAST_REACH;
        let far = d;
        for (let e = d + 3; e <= reach; e += 3) { if (!isWater(e)) break; far = e; }
        return { x: Math.round(sx + dx * far), y: Math.round(sy + dy * far), dist: far, first: d };
      }
      return null;
    }
    // holding the button winds up the cast (state 'charge'); letting go throws it as far as the power allows
    function startCharge() {
      if (worms <= 0) { toast('You need a worm for bait. Dig on soft ground away from the water (E).', 3400); return; }
      fishing = { state: 'charge', t: 0, power: 0, bx: 0, by: 0, nib: 0, nextNib: 0 };
      hideCheck(); updatePrompt();
    }
    function releaseCast() {
      const f = fishing, spot = waterSpot(f.power);
      if (!spot) { stopFishing(); return; }
      worms--; renderSteps();
      const span = spot.dist - spot.first, creek = creekDepth(spot.x, spot.y);
      // in a pond the depth goes with how far out you cast; in the creek it is whatever water the hook lands in
      const depth = creek ? creek - 1 : span < 50 ? 0 : span < 120 ? 1 : 2;
      Object.assign(f, { creek: !!creek, state: 'cast', t: 0, len: spot.dist, bx: spot.x, by: spot.y, depth, wait: (2.5 + Math.random() * 4.5) * env.biteMul(), nib: 0, nextNib: 1 + Math.random() * 1.5 });
      audio.sfx('cast'); updatePrompt();
    }
    function stopFishing(msg) {
      if (fishing && fishing.state === 'reel') { keepCatch(); return; }          // already landed: walking off doesn't lose it
      fishing = null; if (msg) toast(msg); updatePrompt();
    }
    const REEL_SECS = 2, LIFT_SECS = 0.85;                  // the catch swings up out of the water, then hangs where you can see it
    const catchImg = new Image(); catchImg.src = 'assets/catches.png';
    function keepCatch() {
      const { catch: what, sp, lb } = fishing; fishing = null;
      if (sp.boot) { audio.sfx('boot'); toast('You reeled in an old boot. Better luck next time.', 3200); }
      else {
        creel.push(what); const j = journal[what] || (journal[what] = { count: 0, best: 0 }); j.count++;
        const record = lb > j.best; if (record) j.best = lb; saveJournal();
        audio.sfx(sp.rare ? 'rare' : 'catch'); renderSteps();
        toast(`You caught a ${lb.toFixed(1)} lb ${what}!` + (sp.rare ? ' A rare one!' : '') + (record && j.count > 1 ? ' New personal best.' : ''), 3600);
      }
      updatePrompt();
    }
    function fishAction() {
      const f = fishing;
      if (f.state === 'bite') {
        const sp = f.creek ? pickCreek(f.depth) : isBaby() ? FISH.find(s => s.n === 'Bluegill') : pickFish(f.depth);   // bluegill are all he can catch
        f.sp = sp; f.catch = sp.n;
        f.lb = Math.round((sp.lb[0] + (sp.lb[1] - sp.lb[0]) * Math.pow(Math.random(), 1.5)) * 10) / 10;
        const wf = (f.lb - sp.lb[0]) / (sp.lb[1] - sp.lb[0]);
        f.str = Math.min(1, 0.65 * sp.d + 0.35 * wf);                           // bigger and rarer fish are stronger
        f.state = 'fight'; f.t = 0; audio.sfx('splash'); splash(f.bx, f.by);
        f.fight = { prog: 0.12, tension: 0, mode: 'calm', mt: 1 + Math.random() * 1.2, tick: 0, spl: 0, k: 1 };
        updatePrompt();
      } else if (f.state === 'wait') stopFishing('You reel in the line. Nothing yet.');
    }
    function landFish(f) { f.state = 'reel'; f.t = 0; f.rk = f.fight.k; splash(f.fx || f.bx, f.fy || f.by); updatePrompt(); }
    function splash(x, y) { for (let i = 0; i < 8; i++) chipsFx.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -50 - Math.random() * 50, life: 0.4 + Math.random() * 0.25, c: i % 2 ? '#dff1f5' : '#a9d4e0' }); }
    function updateFishing(dt) {
      const f = fishing; if (!f) return;
      f.t += dt;
      if (f.state === 'charge') { f.power = Math.min(1, f.t / CHARGE_TIME); return; }
      if (f.state === 'cast' && f.t >= 0.65) { f.state = 'wait'; f.t = 0; splash(f.bx, f.by); audio.sfx('splash'); updatePrompt(); }
      else if (f.state === 'wait') {
        if (f.creek) {                                       // the current carries the line downstream until it swings in to the bank
          const { p } = world.river.nearest(f.bx, f.by), nx = f.bx + p.fx * 7 * dt, ny = f.by + p.fy * 7 * dt;
          if (world.at(Math.floor(nx / T), Math.floor((ny + 4) / T)) === 1 && Math.hypot(nx - player.x, ny - player.y) < f.len + 30) { f.bx = nx; f.by = ny; }
        }
        if (f.nib > 0) f.nib -= dt;
        if (f.t > f.nextNib && f.t < f.wait - 0.6) { f.nib = 0.22; f.nextNib = f.t + 0.9 + Math.random() * 1.6; audio.sfx('nibble'); }   // little nibbles keep you watching
        if (f.t >= f.wait) { f.state = 'bite'; f.t = 0; splash(f.bx, f.by); audio.sfx('bite'); updatePrompt(); }
      } else if (f.state === 'bite' && f.t >= 1.0) { audio.sfx('lost'); stopFishing('It got away…'); }
      else if (f.state === 'fight') {
        // Reel with E while the fish is calm. When it pulls hard, let go: reel through a pull for ~2-3 seconds and the line snaps.
        const g = f.fight, st = f.str, reeling = held.has('act');
        g.mt -= dt;
        if (g.mt <= 0) {
          if (g.mode === 'calm') { g.mode = 'warn'; g.mt = 0.4; audio.sfx('pull'); splash(f.bx, f.by); }
          else if (g.mode === 'warn') { g.mode = 'pull'; g.mt = (2.2 + Math.random() * 1.4) * (0.85 + 0.3 * st); }
          else { g.mode = 'calm'; g.mt = (1.5 + Math.random() * 1.7) * (1.35 - 0.75 * st); }
        }
        const pulling = g.mode === 'pull';
        if (pulling) { g.spl -= dt; if (g.spl <= 0) { splash(f.fx || f.bx, f.fy || f.by); g.spl = 0.25; } }
        // how far out the fish is, as a fraction of the cast: reeling brings it in, a hard pull makes it run back out
        const tk = Math.max(0.06, 1 - (g.prog - 0.12) / 0.88 * 0.94) + (pulling ? 0.1 : 0);
        g.k += (tk - g.k) * Math.min(1, dt * (pulling ? 3 : 6));
        if (pulling && reeling) g.tension += dt / (2.7 - 0.6 * st); else g.tension = Math.max(0, g.tension - 1.6 * dt);
        // reel time goes with the length of line out: a long cast takes longer to bring in than a short one
        const line = Math.max(0.4, Math.min(2, f.len / REEL_REF));
        if (!pulling && reeling) g.prog += 0.34 * (1.1 - 0.4 * st) / line * dt;
        else if (pulling && !reeling) g.prog = Math.max(0.03, g.prog - 0.05 * dt);
        g.tick -= dt;
        if (reeling && g.tick <= 0) { if (pulling) { audio.sfx('strain', g.tension); g.tick = 0.3 - 0.2 * Math.min(1, g.tension); } else { audio.sfx('reel'); g.tick = 0.1; } }
        if (g.tension >= 1) { audio.sfx('snap'); stopFishing('The line snapped! The fish got away…'); }
        else if (g.prog >= 1) landFish(f);
      }
      else if (f.state === 'reel' && f.t >= REEL_SECS) keepCatch();
    }
    // rod hand/tip positions in the 48x60 fishing frames (facing right; left is mirrored); [hand, tip] per pose: cast, hold, reel
    const ROD = {
      right: [[[27, 30], [16, 9]], [[31, 35], [50, 25]], [[29, 31], [44, 12]]],
      down:  [[[33, 30], [36, 12]], [[31, 37], [37, 52]], [[32, 33], [38, 19]]],
      up:    [[[33, 30], [34, 12]], [[31, 37], [35, 23]], [[32, 33], [35, 15]]],
    };
    // the toddler's stick, from his feet: [hand, tip] per pose, as above
    const STICK = {
      right: [[[3, -7], [-9, -24]], [[5, -6], [24, -15]], [[3, -7], [17, -24]]],
      down:  [[[5, -7], [8, -26]], [[5, -5], [9, 9]], [[5, -6], [10, -21]]],
      up:    [[[5, -7], [6, -26]], [[5, -8], [8, -26]], [[5, -8], [7, -29]]],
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
    function drawFightBars(f, px, py) {                                        // top bar: line reeled in; lower bar: strain on the line
      const g = f.fight, w = 48, x0 = px - w / 2, y0 = py - (isBaby() ? 40 : 64), hard = g.mode === 'pull', warn = g.mode !== 'calm';
      dot(x0 - 1, y0 - 1, w + 2, 6, '#2a1d12'); dot(x0, y0, w, 4, '#35505a');
      dot(x0, y0, Math.round(w * Math.min(1, g.prog)), 4, g.prog > 0.66 ? '#9be06a' : '#8fc46a');
      if (warn || g.tension > 0.02) {
        const flash = hard && Math.floor(time * 10) % 2 === 0;
        dot(x0 - 1, y0 + 6, w + 2, 6, flash ? '#c0392b' : '#2a1d12'); dot(x0, y0 + 7, w, 4, '#4a2a22');
        dot(x0, y0 + 7, Math.round(w * Math.min(1, g.tension)), 4, g.tension > 0.66 ? '#ff4a36' : '#f58c3c');
      }
    }
    function drawFishing(px, py) {
      const f = fishing, d = player.dir;
      const pose = f.state === 'reel' ? 2 : (f.state === 'charge' || (f.state === 'cast' && f.t < 0.3)) ? 0 : 1;
      const mirror = d === 'left', key = mirror ? 'right' : d;
      const kid = isKid(), baby = isBaby();
      const [hnd, tip] = (baby ? STICK : ROD)[key][pose];
      // rod positions are in the fishing frames; the toddler's are measured from his feet
      const X = x => baby ? px + (mirror ? -x : x) : px - 24 + (mirror ? 48 - x : x), Y = y => baby ? py + y : py - 52 + y + (kid ? 9 : 0);   // the kid is shorter, so his hands are lower
      let tx = X(tip[0]), ty = Y(tip[1]);
      const biting = f.state === 'bite' || f.state === 'fight';
      const strain = f.state === 'fight' && f.fight.mode !== 'calm';
      if (biting) ty += ((Math.floor(time * (strain ? 34 : 20)) % 2) * 2 - 1) * (strain ? 2 : 1);       // rod tip shakes
      const hx = X(hnd[0]), hy = Y(hnd[1]);
      const rod = () => {
        if (!baby) { pline(hx, hy + 1, tx, ty + 1, '#6b4a2a'); pline(hx, hy, tx, ty, '#cfa264'); return; }
        const kx = Math.round((hx + tx) / 2), ky = Math.round((hy + ty) / 2) - 1;       // a knobbly stick, with a twig
        pline(hx, hy + 1, kx, ky + 1, '#4a3018'); pline(kx, ky + 1, tx, ty + 1, '#4a3018');
        pline(hx, hy, kx, ky, '#8a6338'); pline(kx, ky, tx, ty, '#8a6338'); pline(kx, ky, kx + (tx < hx ? -1 : 1), ky - 3, '#8a6338');
        dot(tx - 1, ty, 2, 2, '#efe9da');                                              // the string, knotted on
      };
      if (d === 'up') rod();                                                   // facing away: the rod is out in front of him, behind his body
      const row = ROW[d], col = pose;
      if (baby) ctx.drawImage(babyImg, 0, ROW[d] * BH, BW, BH, px - BW / 2, py - BFOOT, BW, BH);
      else if (kid) ctx.drawImage(kidImg, 0, ROW[d] * KH, KW, KH, px - KW / 2, py - KFOOT, KW, KH);
      else ctx.drawImage(fishImg, col * CW, row * CH, CW, CH, px - CW / 2, py - CFOOT, CW, CH);
      if (d !== 'up') rod();
      if (kid && d !== 'up') dot(hx - 1, hy - 1, 2, 2, '#f6c9a2');
      if (f.state === 'charge') { drawCharge(f, px, py); return; }
      // line and bobber
      let bx = f.bx - cam.x, by = f.by - cam.y;
      const bob = f.state === 'wait' ? (f.nib > 0 ? 1 : Math.floor(time * 1.6) % 2 ? 0 : 0) : biting ? 2 : 0;
      if (f.state === 'fight') { bx = tx + (bx - tx) * f.fight.k; by = ty + (by - ty) * f.fight.k; f.fx = bx + cam.x; f.fy = by + cam.y; }
      if (f.state === 'cast') {
        if (f.t < 0.3) return;
        const u = Math.min(1, (f.t - 0.3) / 0.35); bx = tx + (bx - tx) * u; by = ty + (by - ty) * u - Math.sin(u * Math.PI) * 16;
      } else if (f.state === 'reel') {
        bx = tx + (bx - tx) * f.rk; by = ty + (by - ty) * f.rk;                 // start from where the fish was when it was landed
        const u = Math.min(1, f.t / LIFT_SECS), side = d === 'left' ? -1 : d === 'right' ? 1 : 0;      // ends just clear of the rod tip
        bx = bx + (tx + side * 9 - bx) * u; by = by + (ty + (side ? 4 : 7) - by) * u - Math.sin(u * Math.PI) * 10;
      }
      pline(tx, ty, bx, by + bob, strain ? 'rgba(255,96,76,0.95)' : 'rgba(240,236,220,0.85)', f.state === 'wait' || f.state === 'cast' ? 7 : 2);
      const water = f.state === 'wait' || biting;
      if (water) {                                                              // ripples on the water
        const r = biting ? (time * 14) % 8 : (time * 2.2) % 6, a = 1 - r / (biting ? 8 : 6);
        ctx.strokeStyle = `rgba(225,245,250,${0.6 * a})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(Math.round(bx) + 0.5, Math.round(by) + 3.5, 3 + r * 1.4, 1.5 + r * 0.6, 0, 0, 7); ctx.stroke();
      }
      if (f.state === 'reel' && f.t > 0.4) {                                    // the catch, dangling on the line
        const c = window.CATCH_META[f.catch];
        ctx.drawImage(catchImg, c.x, 0, c.w, c.h, Math.round(bx - c.w / 2), Math.round(by) - 1, c.w, c.h);
      } else if (baby) {                                                        // no bobber: just a little hook at the water
        if (!biting) { dot(bx, by - 1 + bob, 1, 4, '#c9d0d6'); dot(bx - 2, by + 2 + bob, 2, 1, '#c9d0d6'); dot(bx - 2, by + 1 + bob, 1, 1, '#c9d0d6'); }
      } else {
        dot(bx - 1, by - 2 + bob, 3, 2, '#d8402e'); if (!biting) dot(bx - 1, by + bob, 3, 1, '#f2efe6');   // bobber (dunked on a bite)
      }
      if (f.state === 'fight') drawFightBars(f, px, py);
      if (f.state === 'bite' || (strain && Math.floor(time * 8) % 2 === 0)) {  // "!" bubble: press E now, or (red) the fish is pulling: let go
        const bxx = px - 4, byy = (f.state === 'bite' ? py - 66 : py - 82) + (baby ? 26 : 0), red = f.state === 'fight';
        dot(bxx - 1, byy - 1, 9, 12, '#2a1d12'); dot(bxx, byy, 7, 10, red ? '#ff6a52' : '#fff4cf'); dot(bxx + 3, byy + 1, 1, 5, red ? '#fff' : '#c0392b'); dot(bxx + 3, byy + 7, 1, 1, red ? '#fff' : '#c0392b');
      }
    }

    // ---------------------------------------------------------- cooking: a fish on a stick over the campfire
    const MEAL_LINES = ['Crispy skin, flaky inside. Perfect.', 'Smoky and delicious. Nothing beats a fish fresh from the pond.', 'That hits the spot.', 'Simple, hot and tasty. Camp life is good.'];
    function cookFish() {
      const dx = pit.x - player.x, dy = pit.y - player.y;
      player.dir = Math.abs(dx) > Math.abs(dy) * 1.3 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      audio.sfx('sizzle');
      const fish = creel.shift(); renderSteps();             // first caught, first cooked
      startTask(`Cooking your ${fish.toLowerCase()}…`, 3.4, () => {
        audio.sfx('eat'); meals++; renderSteps(); updatePrompt();
        toast(MEAL_LINES[(meals - 1) % MEAL_LINES.length], 3600);
      }, { cook: true, fish });
    }
    // the firewood pile: logs seen end-on, stacked in a pyramid (8, 7, 6, 5, 4 across = 30)
    function drawPile() {
      const x = Math.round(pilePos.x - cam.x), y = Math.round(pilePos.y - cam.y);
      dot(x - 18, y - 1, 36, 3, 'rgba(0,0,0,0.2)'); dot(x - 17, y - 3, 34, 3, '#6b4a2a');
      let n = pile;
      for (let row = 0; row < 5 && n > 0; row++) {
        const wRow = 8 - row, left = x - wRow * 2;
        for (let i = 0; i < wRow && n > 0; i++, n--) {
          const lx = left + i * 4, ly = y - 7 - row * 4;
          dot(lx, ly, 4, 4, (i + row) % 2 ? '#8a5a30' : '#9a6a3a'); dot(lx + 1, ly + 1, 2, 2, '#e0bb82'); dot(lx + 1, ly + 1, 1, 1, '#c99a5f');
        }
      }
      dot(x - 18, y - 26, 2, 25, '#5a3b22'); dot(x + 16, y - 26, 2, 25, '#5a3b22');   // stakes
    }
    function drawCooking() {
      if (!task || !task.cook || !pit) return;
      const u = Math.min(1, task.t / task.secs), x = Math.round(pit.x - cam.x), y = Math.round(pit.y - cam.y);
      const sy = y - 14 + Math.round(Math.sin(time * 5) * 0.4);
      dot(x - 14, y - 12, 2, 12, '#5a3b22'); dot(x + 12, y - 12, 2, 12, '#5a3b22');          // two forked sticks
      dot(x - 15, y - 13, 2, 2, '#5a3b22'); dot(x + 12, y - 13, 2, 2, '#5a3b22');
      dot(x - 14, sy, 28, 2, '#8a6338'); dot(x - 14, sy, 28, 1, '#a97c45');                   // the spit
      drawCookingFish(task.fish, x, sy + 1, u);
    }
    // the very fish you caught, turned side on and threaded on the spit, browning as it cooks
    const panFish = document.createElement('canvas');
    function drawCookingFish(name, x, y, u) {
      const c = window.CATCH_META[name];
      panFish.width = c.h; panFish.height = c.w;             // the atlas holds them head up: a quarter turn back
      const g = panFish.getContext('2d'); g.imageSmoothingEnabled = false;
      g.translate(0, c.w); g.rotate(-Math.PI / 2); g.drawImage(catchImg, c.x, 0, c.w, c.h, 0, 0, c.w, c.h); g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(150,78,22,${(0.68 * u).toFixed(3)})`; g.fillRect(0, 0, c.h, c.w);
      if (u > 0.45) { g.fillStyle = 'rgba(60,28,10,0.7)'; for (let i = Math.round(c.h * 0.35); i < c.h * 0.75; i += 4) g.fillRect(i, Math.floor(c.w / 2) - 1, 1, 3); }   // grill marks
      ctx.drawImage(panFish, x - Math.floor(c.h / 2), y - Math.ceil(c.w / 2));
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
    // phase: search -> confirm (a good spot was found) -> pitch -> camp (gather wood, dig worms) -> fire (it is evening) -> light -> done
    let phase = 'search', task = null, check = null, checkSpot = null, ghostUntil = 0, pit = null;
    const $ = id => document.getElementById(id);
    let wood = 0, pile = 0, pilePos = null, worms = 0, wormsDug = 0, woodMet = false, wormMet = false;
    const PILE_MAX = 30, PILE_GOAL = 10, WORM_GOAL = 5, FIRE_WOOD = 4;
    const dug = [];
    const campUp = () => phase !== 'search' && phase !== 'confirm' && phase !== 'pitch';
    const NAMES = { dad: 'Dad', baby: 'the baby', kid: 'the kid' };
    function renderBabySteps() {
      const done = [meadowFound, babyGoalMet, babyReturned];
      const labels = ['Find the flower meadow', `Catch ${BUTTERFLY_GOAL} butterflies with your net (${Math.min(butterflyCount, BUTTERFLY_GOAL)}/${BUTTERFLY_GOAL})`, 'Done! Press Tab to switch characters'];
      const now = done.indexOf(false);
      $('steps').innerHTML = labels.map((s, i) =>
        `<li class="${done[i] ? 'done' : i === now ? 'now' : ''}"><span class="box">${done[i] ? '✓' : i === now ? '›' : '·'}</span><span>${s}</span></li>`).join('');
      $('inv').innerHTML = `<span>Butterflies caught <b>${butterflyCount}</b></span>`;
    }
    function renderSteps() {
      $('objective').querySelector('h2').textContent = isBaby() ? "Baby's day" : isKid() ? "Kid's day" : 'Today';
      $('swhint').innerHTML = `<kbd>Tab</kbd> play as ${NAMES[ORDER[(ORDER.indexOf(active) + 1) % ORDER.length]]} &nbsp;·&nbsp; <kbd>H</kbd> hunt` + (isKid() ? '' : ' &nbsp;·&nbsp; <kbd>F</kbd> forage');
      if (hunting.active) {
        $('objective').querySelector('h2').textContent = 'Hunting';
        $('swhint').innerHTML = '<kbd>1</kbd> bow &nbsp;<kbd>2</kbd> slingshot &nbsp;·&nbsp; <kbd>J</kbd> hunting log &nbsp;·&nbsp; <kbd>H</kbd> leave';
        $('steps').innerHTML = '<li class="now"><span class="box">›</span><span>Wait for animals to wander by, then take your shot</span></li>' +
          `<li><span class="box">·</span><span>${hunting.weapon.id === 'bow' ? 'Bow and arrow: works on any animal' : 'Slingshot: small critters only'}</span></li>`;
        $('inv').innerHTML = `<span>Weapon <b>${hunting.weapon.n}</b></span> <span>Bagged today <b>${hunting.bagged}</b></span>`;
        return;
      }
      if (isBaby()) { renderBabySteps(); return; }
      if (isKid()) {
        $('swhint').innerHTML += ' &nbsp;·&nbsp; <kbd>K</kbd> collection &nbsp;·&nbsp; <kbd>F</kbd> forage';
        $('steps').innerHTML = '<li class="now"><span class="box">›</span><span>Dig for worms, fish, forage, and collect rocks and feathers</span></li>';
        $('inv').innerHTML = `<span>Worms <b>${worms}</b></span> <span>Fish <b>${creel.length}</b></span> <span>Rocks <b>${countOf('rock')}</b></span> <span>Feathers <b>${countOf('feather')}</b></span>`;
        return;
      }
      const fireDone = phase === 'done';
      const done = [campUp(), woodMet, wormMet, fireDone];
      const labels = ['Set up camp (find a spot, pitch a tent)', `Stack firewood at camp (${Math.min(pile, PILE_GOAL)}/${PILE_GOAL})`,
        `Dig up worms for bait (${Math.min(wormsDug, WORM_GOAL)}/${WORM_GOAL})`, 'Build a campfire'];
      const now = done.indexOf(false);
      $('steps').innerHTML = labels.map((s, i) =>
        `<li class="${done[i] ? 'done' : i === now ? 'now' : ''}"><span class="box">${done[i] ? '✓' : i === now ? '›' : '·'}</span><span>${s}</span></li>`).join('') +
        (phase === 'done' ? '<li class="now"><span class="box">★</span><span>Camp is set. Time to relax.</span></li>' : '');
      $('inv').innerHTML = `<span>Carrying wood <b>${wood}</b></span>` + (pilePos ? `<span>Pile <b>${pile}/${PILE_MAX}</b></span>` : '') + (campUp() ? `<span>Worms <b>${worms}</b></span>` : '') +
        (creel.length ? `<span>Fish <b>${creel.length}</b></span>` : '') + (meals ? `<span>Meals <b>${meals}</b></span>` : '');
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
    const tentObj = () => world.objects.find(o => o.type === 'tent');
    function nearTent() { const t = tentObj(); return !!t && Math.hypot(player.x - t.x, player.y - (t.y + 4)) < 56; }
    // sleeping: fade out, jump the clock to 6:00 AM (today if it is before 6, otherwise tomorrow), fade back in
    let nightTurned = false;
    function sleepInTent() {
      const MORNINGS = { clear: 'The sky has cleared.', cloudy: 'Clouds rolled in overnight.', drizzle: 'A light drizzle is falling.', rain: 'It is raining this morning.' };
      startTask('Sleeping…', 3.2, () => {
        player.frame = 0; updatePrompt();
        toast('Good morning! You slept soundly in the tent.' + (nightTurned ? ' ' + MORNINGS[env.kind] : ''), 3600);
      }, { sleep: true, slept: false });
    }
    function wakeUp() {
      const slept = ((6 - env.hour + 24) % 24) * 25;
      env.setHour(6);
      nightTurned = env.overnight();
      foraging.regrow();
      burn(slept);                        // the fire eats firewood while you sleep (a game hour is 25 real seconds)
    }
    // the campfire eats 1 firewood from the pile every 30 s; once the pile is empty it burns out 30 s later
    const BURN_EVERY = 30, OUT_AFTER = 30;
    let burnT = 0, outT = 0;
    function burn(sec) {
      while (sec > 0 && phase === 'done' && pit) {
        if (pile > 0) {
          outT = 0; const step = Math.min(sec, BURN_EVERY - burnT); burnT += step; sec -= step;
          if (burnT >= BURN_EVERY) {
            burnT = 0; pile--; renderSteps(); updatePrompt();
            if (pile === 0) toast('The firewood pile is empty. The fire will go out soon. Chop more wood!', 4200);
            else if (pile === 3) toast('The firewood pile is running low.', 2600);
          }
        } else {
          const step = Math.min(sec, OUT_AFTER - outT); outT += step; sec -= step;
          if (outT >= OUT_AFTER) {
            putOut(); toast('The campfire has burned out. Stack more firewood to light it again.', 4200);
          }
        }
      }
    }
    function putOut() { outT = 0; burnT = 0; pit.type = 'firepit'; pit.anim = false; world.camp = null; phase = 'fire'; renderSteps(); updatePrompt(); }
    function douseFire() {
      startTask('Putting out the fire…', 2, () => { putOut(); toast('You put the fire out. The rest of the firewood stays in the pile.', 3200); });
    }
    function nearPit() { return pit && Math.hypot(player.x - pit.x, player.y - pit.y) < 58; }

    function nearPile() { return pilePos && Math.hypot(player.x - pilePos.x, player.y - pilePos.y) < 44; }
    function stackWood() {
      const n = Math.min(wood, PILE_MAX - pile); if (n <= 0) return;
      player.dir = Math.abs(pilePos.x - player.x) > Math.abs(pilePos.y - player.y) * 1.3 ? (pilePos.x < player.x ? 'left' : 'right') : (pilePos.y < player.y ? 'up' : 'down');
      startTask('Stacking firewood…', Math.min(2.4, 0.5 + 0.1 * n), () => {
        wood -= n; pile += n; audio.sfx('stack');
        const first = !woodMet && pile >= PILE_GOAL; if (first) woodMet = true;
        renderSteps(); updatePrompt();
        toast(first ? (wormMet ? 'Good pile of firewood!' : 'Good pile of firewood! Next, dig up some worms for bait.') : `Stacked ${n} firewood. The pile has ${pile}.`, 3200);
      });
    }
    // worms: dig the soft ground in front of him; damp soil near water has the most
    const waterNear = (tx, ty, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (world.at(tx + dx, ty + dy) === 1) return true; return false; };
    function digSpot() { const [dx, dy] = DIRV[player.dir]; return { x: Math.round(player.x + dx * 14), y: Math.round(player.y - 4 + dy * 14) }; }
    function digState() {                                         // 'ok', 'dug' (already dug here), or '' (not possible)
      if (task || fishing || (!campUp() && isDad())) return '';
      const sp = digSpot(); if (world.at(Math.floor(sp.x / T), Math.floor(sp.y / T)) !== 0) return '';
      return dug.some(d => Math.hypot(d.x - sp.x, d.y - sp.y) < 20) ? 'dug' : 'ok';
    }
    function dig() {
      const sp = digSpot(), moist = waterNear(Math.floor(sp.x / T), Math.floor(sp.y / T), 8);
      startTask('Digging for worms…', 2.2, () => {
        dug.push(sp); if (dug.length > 80) dug.shift();
        const n = moist ? 1 + (Math.random() < 0.5 ? 1 : 0) : (Math.random() < 0.5 ? 1 : 0);
        if (!n) { toast('Nothing but dry dirt here. Softer ground near the water has more worms.', 3200); updatePrompt(); return; }
        worms += n; wormsDug += n; audio.sfx('tick');
        const first = !wormMet && wormsDug >= WORM_GOAL; if (first) wormMet = true;
        renderSteps(); updatePrompt();
        toast(first ? `Found ${n} worm${n > 1 ? 's' : ''}. That is enough bait. Try fishing at the pond!` : `Found ${n} worm${n > 1 ? 's' : ''}!`, 3000);
      }, { dig: sp, dp: 0, ds: 0 });
    }
    // ---------------------------------------------------------- the kid's collection: rocks and feathers lying around the meadow
    const COLLECT = {
      rock_river:  { n: 'Smooth river stone', kind: 'rock' },
      rock_granite: { n: 'Speckled granite', kind: 'rock' },
      rock_quartz: { n: 'Quartz crystal', kind: 'rock', rare: true },
      feather_sparrow: { n: 'Sparrow feather', kind: 'feather' },
      feather_jay: { n: 'Blue jay feather', kind: 'feather' },
      feather_cardinal: { n: 'Cardinal feather', kind: 'feather' },
      feather_hawk: { n: 'Hawk feather', kind: 'feather', rare: true },
    };
    const FEATHER_COL = { feather_sparrow: ['#a8805a', '#7a5a3c'], feather_jay: ['#4e8fd6', '#2c5ea0'], feather_cardinal: ['#d8402f', '#9c2a20'], feather_hawk: ['#7a5a3c', '#e8d8b8'] };
    const items = [];
    (function scatter() {
      let a = 90210; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const spec = [['rock_river', 16, true], ['rock_granite', 16], ['rock_quartz', 5], ['feather_sparrow', 16], ['feather_jay', 12], ['feather_cardinal', 8], ['feather_hawk', 4]];
      for (const [id, count, shore] of spec) for (let i = 0; i < count; i++) for (let tries = 0; tries < 300; tries++) {
        const x = Math.floor(rnd() * world.W * T), y = Math.floor(rnd() * world.H * T), tx = Math.floor(x / T), ty = Math.floor(y / T);
        if (world.at(tx, ty) !== 0) continue;
        if (shore && !waterNear(tx, ty, 2)) continue;
        if (world.blocked(x - 4, y - 4, 8, 6)) continue;
        if (Math.hypot(x - world.spawn.x, y - world.spawn.y) < 40) continue;
        items.push({ id, x, y, i: items.length }); break;
      }
    })();
    let collected = new Set();
    try { collected = new Set(JSON.parse(localStorage.getItem('outdoorsy-collected') || '[]')); } catch (e) { collected = new Set(); }
    const countOf = kind => items.filter(it => collected.has(it.i) && COLLECT[it.id].kind === kind).length;
    function collectNear() {
      let best = null, bd = 22;
      for (const it of items) { if (collected.has(it.i)) continue; const d = Math.hypot(it.x - player.x, it.y - (player.y - 4)); if (d < bd) { bd = d; best = it; } }
      return best;
    }
    function pickUp(it) {
      collected.add(it.i);
      try { localStorage.setItem('outdoorsy-collected', JSON.stringify([...collected])); } catch (e) { /* private mode */ }
      const c = COLLECT[it.id], first = items.filter(o => o.id === it.id && collected.has(o.i)).length === 1;
      audio.sfx(c.rare ? 'rare' : 'twinkle');
      for (let k = 0; k < 6; k++) chipsFx.push({ x: it.x, y: it.y - 3, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 30, life: 0.4, c: c.rare ? '#e9f4ff' : '#f3ecdc' });
      toast(`Picked up a ${c.n.toLowerCase()}${first ? ' (new for your collection!)' : ''}`, 2600);
      renderSteps(); updatePrompt();
    }
    function drawItem(it) {
      const px = it.x - cam.x, py = it.y - cam.y;
      dot(px - 3, py + 2, 7, 1, 'rgba(0,0,0,0.2)');
      if (it.id !== 'rock_quartz' && Math.floor(time * 1.5 + it.i * 0.7) % 6 === 0) dot(px + 3, py - 5, 1, 1, 'rgba(255,255,255,0.85)');   // a little glint so they can be spotted
      if (it.id === 'rock_river') { dot(px - 3, py - 1, 6, 3, '#8f98a0'); dot(px - 2, py - 2, 4, 1, '#b3bcc3'); dot(px - 3, py + 1, 6, 1, '#6e777f'); }
      else if (it.id === 'rock_granite') { dot(px - 3, py - 2, 6, 4, '#7d7a74'); dot(px - 2, py - 3, 3, 1, '#9a968e'); dot(px - 2, py - 1, 1, 1, '#d3cdc0'); dot(px + 1, py, 1, 1, '#4f4c48'); dot(px - 3, py + 1, 6, 1, '#5b5852'); }
      else if (it.id === 'rock_quartz') {
        dot(px - 1, py - 5, 2, 6, '#e9f4ff'); dot(px - 3, py - 3, 2, 4, '#cfe6f7'); dot(px + 1, py - 4, 2, 5, '#bfdcf2'); dot(px - 1, py - 5, 1, 2, '#ffffff');
        if (Math.floor(time * 2 + it.i) % 4 === 0) dot(px + 3, py - 6, 1, 1, '#ffffff');
      } else {
        const [c1, c2] = FEATHER_COL[it.id], len = it.id === 'feather_hawk' ? 9 : 7;
        for (let k = 0; k < len; k++) {
          const x = px - Math.floor(len / 2) + k, y = py + 1 - Math.round(k * 0.45);
          dot(x, y - 1, 1, 2, k % 3 === 2 ? c2 : c1); dot(x, y, 1, 1, '#f3efe3');
        }
        if (it.id === 'feather_jay' && Math.floor(time * 2 + it.i) % 5 === 0) dot(px + 3, py - 4, 1, 1, '#ffffff');
      }
    }
    function renderCollection() {
      const row = id => { const c = COLLECT[id], tot = items.filter(o => o.id === id).length, got = items.filter(o => o.id === id && collected.has(o.i)).length;
        return got ? `<div class="row"><span>${c.n}${c.rare ? ' ★' : ''}</span><span>${got} / ${tot}</span></div>` : `<div class="row dim"><span>???</span><span>not found yet</span></div>`; };
      journalEl().innerHTML = '<h3>Rocks</h3>' + Object.keys(COLLECT).filter(k => COLLECT[k].kind === 'rock').map(row).join('') +
        '<h3 style="margin-top:10px">Feathers</h3>' + Object.keys(COLLECT).filter(k => COLLECT[k].kind === 'feather').map(row).join('') + '<div class="foot">Press K to close</div>';
    }
    // ---------------------------------------------------------- foraging: look closely at a berry or mushroom, or eat it
    const foraging = window.createForaging({ world, T });
    let noted = null;                                          // the patch whose description is on screen
    const PUKE_SECS = 3, PUKE_FROM = 0.5, PUKE_TO = 2.2, PUKE_STAYS = 30;
    const pukes = [];                                          // puddles on the ground; each stays for 30 seconds
    function drawPuddles() {
      while (pukes.length && pukes[0].until <= time) pukes.shift();
      for (const q of pukes) {
        if (!q.grow) continue;
        const x = q.x - cam.x, y = q.y - cam.y, w = Math.round(4 + 10 * q.grow);
        dot(x - w / 2, y - 1, w, 3, '#8fa832'); dot(x - w / 2 + 2, y - 2, w - 4, 5, '#8fa832');
        dot(x - w / 2 + 2, y - 1, Math.max(1, w - 6), 2, '#b5c944');
        if (q.grow > 0.5) { dot(x - 3, y, 2, 1, '#d9b85a'); dot(x + 2, y - 1, 1, 1, '#6f7f26'); dot(x + 1, y + 1, 2, 1, '#d9b85a'); dot(x + 8, y + 2, 2, 1, '#8fa832'); dot(x - 9, y + 1, 1, 1, '#8fa832'); }
      }
    }
    // being sick: a slight hunch with the head tipped down (art/character/gen_puke.py), and a stream to the ground
    const pukeImg = new Image(); pukeImg.src = 'assets/puke.png';
    function drawPuking(px, py) {
      const g = window.PUKE_META[active], t = task.t, side = player.dir === 'left' ? -1 : 1;
      const heaving = t >= PUKE_FROM && t < PUKE_TO, tipping = t < 0.2 || t > PUKE_SECS - 0.3;
      const col = tipping ? 0 : heaving ? 2 : 1, bob = heaving && Math.floor(t * 7) % 2 ? 1 : 0;
      if (isBaby() && netOut(player.x, player.y)) drawNet(player.x, player.y, side < 0 ? 'right' : 'left', null);         // the net is held back, out of the way
      ctx.drawImage(pukeImg, col * g.w, g.y[player.dir], g.w, g.h, px - g.w / 2, py - g.foot, g.w, g.h);
      if (!heaving) return;
      const fx = px + g.mouth[player.dir][0], fy = py + g.mouth[player.dir][1] + 2, q = task.puddle, ex = q.x - cam.x, ey = q.y - cam.y;
      for (let i = 0; i < 22; i++) {                                                     // out of the mouth and down
        const u = (i / 22 + t * 2.2) % 1, x = fx + (ex - fx) * u, y = fy + bob + (ey - fy - bob) * u * u;
        dot(x - 1, y, 2 + (i % 3 === 0), 2, i % 4 === 0 ? '#d9b85a' : i % 2 ? '#8fa832' : '#b5c944');
      }
      for (let i = 0; i < 4; i++) { const u = (t * 3 + i / 4) % 1; dot(ex + (i - 1.5) * 5 * u, ey - Math.sin(u * Math.PI) * 4, 1, 1, '#b5c944'); }   // splashes
    }
    function studyPatch(p) {
      const s = p.s, first = foraging.study(p);
      audio.sfx(first ? 'twinkle' : 'tick');
      const v = foraging.verdict(s.id);
      // the description stays up until he eats it or walks away (or presses Esc): no timer, so there is time to read
      noted = p;
      $('note').textContent = `${s.n}. ${s.clue}` + (v ? ` You know it is ${v}.` : ' Is it safe? Only one way to find out.') + (first ? ' (Added to your journal, F)' : '');
      updatePrompt();
    }
    function eatPatch(p) {
      const s = p.s;
      noted = null;
      foraging.eat(p);
      if (s.edible) { audio.sfx('eat'); toast(`Mmm. That was ${s.n.toLowerCase()}. Safe to eat! (Noted in your journal)`, 3600); updatePrompt(); return; }
      // turn side on, to be sick on the ground just in front
      if (player.dir !== 'left' && player.dir !== 'right') player.dir = p.x < player.x ? 'left' : 'right';
      const puddle = { x: Math.round(player.x + window.PUKE_META[active].mouth[player.dir][0] + (player.dir === 'left' ? -5 : 5)), y: Math.round(player.y) + 1, grow: 0, until: Infinity };
      pukes.push(puddle);
      audio.sfx('puke');
      startTask('Feeling sick…', PUKE_SECS, () => { puddle.until = time + PUKE_STAYS; updatePrompt(); toast(`Bleurgh! That was ${s.n.toLowerCase()}. It is toxic! (Noted in your journal)`, 4200); }, { puke: true, puddle });
    }
    function forageActions(p) {
      const s = p.s, i = foraging.patches.indexOf(p), known = foraging.known(s.id), v = foraging.verdict(s.id);
      // ids are per patch, so a choice made with Q never carries over to the next plant
      const study = { id: 'study' + i, html: known ? `Look at the ${s.n.toLowerCase()} again` : `Look closely at the ${s.look}`, run: () => studyPatch(p) };
      const eat = { id: 'eat' + i, html: !known ? 'Eat it without checking' : `Eat the ${s.n.toLowerCase()}` + (v === 'toxic' ? ' (toxic!)' : v ? '' : ' (not tasted yet)'), run: () => eatPatch(p) };
      return v === 'edible' ? [eat, study] : [study, eat];
    }
    let foragePage = 0;
    function forageJournal() {                        // F: berries, then mushrooms, then closed
      const el = $('journal'), open = el.classList.contains('show') && journalMode === 'forage';
      foragePage = open ? foragePage + 1 : 0;
      if (foragePage > 1) { el.classList.remove('show'); return; }
      journalMode = 'forage';
      el.innerHTML = foraging.journalHtml(foragePage ? 'mushroom' : 'berry', foragePage ? 'to close' : 'for mushrooms');
      el.classList.add('show');
    }
    const reach = () => ({ x: player.x, y: player.y - 4 });
    const chopTarget = () => (task || phase === 'confirm') ? null : world.choppableNear(player.x, player.y - 4, 30);
    const CHOP_SWING = 0.65;                                  // seconds per axe swing
    function chop(o) {
      const spec = world.CHOP[o.type];
      // face the thing he is chopping
      const r = o.rect, cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = cx - player.x, dy = cy - player.y;
      // a log is long, so its middle may be well off to one side: what counts is whether he is alongside it
      let sideways = Math.abs(dx) > Math.abs(dy) * 1.3;
      if (o.type === 'log_a') sideways = player.x < r.x - 2 || player.x > r.x + r.w + 2;           // only from the ends
      else if (o.type === 'log_v') sideways = player.y - 4 >= r.y && player.y - 4 <= r.y + r.h;    // only from the sides
      player.dir = sideways ? (dx < 0 ? 'left' : 'right') : (dy + 4 < 0 ? 'up' : 'down');
      const label = o.type.startsWith('log') ? 'Chopping up the log…' : 'Chopping the dead tree…';
      startTask(label, spec.hits * CHOP_SWING, () => {
        world.removeObject(o); world.addObject(spec.left, o.x, o.y);
        wood += spec.wood; renderSteps(); updatePrompt();
        toast(`+${spec.wood} firewood` + (pilePos ? '. Carry it back to the pile at camp.' : '. Set up camp, then stack it in a pile there.'), 3200);
      }, { chop: o, hitEvery: CHOP_SWING, nextHit: CHOP_SWING, hits: 0, grey: true });
    }
    function switchChar() {
      if (swapFx || swing) return;
      if (task || fishing) { toast('Finish what you are doing first.', 1800); return; }
      swapFx = { t: 0, swapped: false };
    }
    function doSwap() {
      chars[active] = { x: player.x, y: player.y, dir: player.dir };
      const from = active;
      active = ORDER[(ORDER.indexOf(active) + 1) % ORDER.length];
      idle.reset(from, 2);                                       // left to their own devices
      const woke = idle.takeOver(active);
      Object.assign(player, chars[active], { frame: 0, t: 0, moving: false });
      HB = isBaby() ? HB_BABY : isKid() ? HB_KID : HB_DAD;
      held.clear(); cancelCheck(); noted = null;
      if (isBaby()) babyIntro = true;
      if (woke) toast({ dad: 'Dad yawns and crawls out of the tent.', baby: 'The baby wakes up and toddles out of the tent.', kid: 'The kid wakes up and climbs out of the tent.' }[active], 3200);
      else if (isBaby()) {
        toast(meadowFound ? 'The baby is up and about. Back to the butterflies!' : 'You are the baby now. Find a meadow full of flowers and butterflies, and catch 5!', 4200);
      } else if (from === 'baby' && babyGoalMet && !babyReturned) { babyReturned = true; toast('Great butterfly catching, little guy!', 3800); }
      else if (isKid()) toast('You are the kid now. Hat on, let\'s go explore!', 3200);
      else toast('Back to Dad.', 1600);
      renderSteps(); updatePrompt();
    }
    // the baby: press E to swing the net
    function babyInteract() {
      if (swing || !netOut(player.x, player.y)) return;
      swing = { t: 0 }; audio.sfx('swish'); updatePrompt();
    }
    function onCatch(hit) {
      butterflyCount++;
      for (let i = 0; i < 10; i++) chipsFx.push({ x: hit.x, y: hit.y, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 50, life: 0.4 + Math.random() * 0.3, c: i % 2 ? hit.pal.a : '#fffbe0' });
      if (!babyGoalMet && butterflyCount >= BUTTERFLY_GOAL) {
        babyGoalMet = true; audio.sfx('rare');
        toast(`That's ${BUTTERFLY_GOAL} butterflies! Press Tab to go back to Dad.`, 4600);
      } else { audio.sfx('twinkle'); toast(babyGoalMet ? `Got another one! (${butterflyCount} total)` : `Got one! (${butterflyCount}/${BUTTERFLY_GOAL})`, 1800); }
      renderSteps();
    }
    function updateBaby(dt) {
      butterflies.update(dt, isBaby() ? player : idle.chaser());
      if (swing) {
        swing.t += dt;
        if (swing.t >= 0.12 && swing.t < 0.42) {
          const n = netPose(player.x, player.y, player.dir, swing.t), hit = butterflies.catchAt(n.cx, n.cy, 13);
          if (hit) onCatch(hit);
        }
        if (swing.t >= SWING_T) { swing = null; updatePrompt(); }
      }
      if (!isBaby()) return;
      if (!meadowFound && butterflies.inMeadow(player.x, player.y, 0.9)) {
        meadowFound = true; renderSteps();
        toast(butterflies.awake ? 'A meadow full of flowers and butterflies! Press E to swing your net.' : 'A meadow full of flowers! The butterflies are asleep right now. Come back in the daytime.', 4200);
      }
      if (!meadowFound && !babyHinted && (babyTime += dt) > 60) { babyHinted = true; toast('Hint: butterflies live in an open field of flowers, a little west of the trailhead.', 5000); }
    }
    function babyPrompt() {
      if (swapFx || swing) return '';
      const here = butterflies.inMeadow(player.x, player.y, 1.05);
      if (babyGoalMet && here && butterflies.awake) return '<kbd>E</kbd> Swing the net &nbsp;·&nbsp; <kbd>Tab</kbd> Switch character';
      if (here && !butterflies.awake) return env.rain >= 0.5 ? 'The butterflies are hiding from the rain' : 'The butterflies are asleep. Come back in the daytime';
      if (here) return `<kbd>E</kbd> Swing the net at a butterfly (${butterflyCount}/${BUTTERFLY_GOAL})`;
      return meadowFound ? 'Back to the flower meadow to catch butterflies &nbsp;·&nbsp; <kbd>Tab</kbd> Switch' : 'Find a meadow full of flowers and butterflies &nbsp;·&nbsp; <kbd>Tab</kbd> Switch';
    }
    // Contextual actions: E does the selected one, Q cycles through whatever is available right here
    let selAction = null;
    function buildFire() {
      if (pile < FIRE_WOOD) { toast(`You need ${FIRE_WOOD} firewood in the pile for the fire. It has ${pile}.`, 3200); return; }
      pile -= FIRE_WOOD; phase = 'light'; renderSteps();
      const damp = env.rain > 0.4;
      if (damp) toast('The wood is damp from the rain, so the fire takes a while to catch…', 3200);
      startTask('Building the fire…', 2.2 * (1 + env.rain * 0.9), () => {
        audio.sfx('fire'); pit.type = 'campfire'; pit.anim = true; world.camp = { x: pit.x, y: pit.y };
        phase = 'done'; burnT = 0; outT = 0; renderSteps(); updatePrompt();
        $('check').innerHTML = '<h3>Camp is set</h3><div class="row"><span>Your tent is up and the fire is crackling. Nicely done. Catch a fish at the pond and cook it here.</span></div>';
        $('check').classList.add('show'); setTimeout(hideCheck, 6000);
      });
    }
    function getActions() {
      const A = [];
      const patch = !task && !fishing && !swing && (isBaby() || phase !== 'confirm') && foraging.near(player.x, player.y - 4);
      if (patch) A.push(...forageActions(patch));
      if (isBaby()) { if (!netOut(player.x, player.y)) waterActions(A); return A; }   // with the net out, E is for butterflies
      if (isKid()) { const it = collectNear(); if (it) A.push({ id: 'collect', html: `Pick up ${COLLECT[it.id].n.toLowerCase()}`, run: () => pickUp(it) }); }
      if (isDad() && phase === 'fire' && nearPit()) A.push({ id: 'fire', html: pile >= FIRE_WOOD ? 'Build the fire' : `Need ${FIRE_WOOD} firewood in the pile for the fire (it has ${pile})`, run: buildFire });
      if (isDad() && phase === 'done' && nearPit() && creel.length) A.push({ id: 'cook', html: `Cook the ${creel[0].toLowerCase()} over the fire`, run: cookFish });
      if (isDad() && phase === 'done' && nearPit()) A.push({ id: 'douse', html: 'Put out the fire', run: douseFire });
      if (isDad() && nearPile() && wood > 0) A.push({ id: 'stack', html: pile >= PILE_MAX ? 'The firewood pile is full' : `Stack firewood (carrying ${wood})`, run: () => { if (pile >= PILE_MAX) toast('The firewood pile is full.', 2200); else stackWood(); } });
      if (isDad() && chopTarget()) A.push({ id: 'chop', html: 'Chop for firewood', run: () => { const t = chopTarget(); if (t) chop(t); } });
      waterActions(A);
      if ((isDad() || isKid()) && campUp() && nearTent() && !fishing) A.push({ id: 'sleep', html: env.hour >= 6 ? 'Sleep in the tent until morning' : 'Sleep in the tent until 6:00 AM', run: sleepInTent });
      return A;
    }
    function waterActions(A) {                               // fishing and digging for bait: all three can do both
      const cast = (isBaby() || phase !== 'confirm') && waterSpot();
      if (cast && isBaby() && creekDepth(cast.x, cast.y)) A.push({ id: 'nofish', html: 'No bluegill in the creek. Try a pond', run: () => toast('The creek only has trout, too much for the baby. Bluegill live in the ponds.', 3000) });
      else if (cast) A.push({ id: 'fish', html: worms > 0 ? `Hold <kbd>E</kbd> to cast a line &nbsp;·&nbsp; ${worms} worm${worms === 1 ? '' : 's'} left` : 'You need worms for bait: dig on soft ground', run: startCharge, raw: true });
      const ds = digState();
      if (ds === 'ok') A.push({ id: 'dig', html: 'Dig for worms' + (waterNear(Math.floor(digSpot().x / T), Math.floor(digSpot().y / T), 8) ? '' : ' (softer ground near water is better)'), run: dig });
      else if (ds === 'dug') A.push({ id: 'dug', html: 'Already dug here. Try fresh ground', run: () => toast('You already dug here. Try some fresh ground.', 2200) });
    }
    function selectedAction(A) { return A.find(x => x.id === selAction) || A[0]; }
    function cycleAction() {
      if (swapFx || task || fishing) return;
      const A = getActions(); if (A.length < 2) return;
      selAction = A[(A.indexOf(selectedAction(A)) + 1) % A.length].id;
      updatePrompt();
    }
    function interact() {
      if (swapFx) return;
      if (task) return;
      if (fishing) { fishAction(); return; }
      if (isBaby()) { const B = getActions(); if (B.length) selectedAction(B).run(); else babyInteract(); return; }
      const A = getActions();
      if (A.length) { selectedAction(A).run(); return; }
      if (!isDad()) return;
      if (phase !== 'confirm' && world.livingNear(player.x, player.y - 4, 26)) toast('That tree is alive. Look for dead, leaning or fallen wood to chop.', 3200);
      if (phase === 'search' || phase === 'confirm') {
        if (phase === 'confirm' && check && check.ok) {
          // commit: lay the camp out around where he is standing
          phase = 'pitch'; const spot = checkSpot; renderSteps();
          startTask('Pitching your tent…', 2.6, () => {
            world.addObject('tent', spot.x + world.CAMP.tent[0], spot.y + world.CAMP.tent[1]);
            pit = world.addObject('firepit', spot.x + world.CAMP.fire[0], spot.y + world.CAMP.fire[1]);
            pilePos = { x: spot.x + world.CAMP.pile[0], y: spot.y + world.CAMP.pile[1] };
            phase = 'camp'; check = null; ghostUntil = 0; renderSteps(); updatePrompt();
            toast('Camp is up! Chop some dead wood and stack it in the pile.', 4000);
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
      if (hunting.active) html = hunting.promptHtml();
      else if (task) html = '';
      else if (isBaby() && !fishing && !getActions().length) html = babyPrompt();
      else if (isKid() && !fishing && !getActions().length) html = '<kbd>Tab</kbd> Switch character';
      else if (!fishing && getActions().length) { const A = getActions(), sel = selectedAction(A); html = (sel.raw ? '' : '<kbd>E</kbd> ') + sel.html + (A.length > 1 ? ` &nbsp;·&nbsp; <kbd>Q</kbd> ` + (/^(study|eat)\d/.test(sel.id) ? `Switch to: ${A[(A.indexOf(sel) + 1) % A.length].html}` : `Switch (${A.indexOf(sel) + 1}/${A.length})`) : ''); }
      else if (fishing && fishing.state === 'charge') html = 'Release <kbd>E</kbd> to cast &nbsp;·&nbsp; farther = deeper water';
      else if (fishing) html = fishing.state === 'bite' ? '<kbd>E</kbd> Hook it!' : fishing.state === 'fight' ? (fishing.fight.mode === 'calm' ? 'Hold <kbd>E</kbd> to reel in' : '<span class="warn">It is pulling hard! Let go of E!</span>') : fishing.state === 'wait' ? `Waiting for a bite… (${DEPTH[fishing.depth]} water) &nbsp;·&nbsp; <kbd>E</kbd> Reel in` : '';
      else if (phase === 'search') html = '<kbd>E</kbd> Check this spot for camping';
      else if (phase === 'confirm') html = '<kbd>E</kbd> Make camp here &nbsp;·&nbsp; <kbd>Esc</kbd> Cancel';
      else if (phase === 'fire') html = 'Walk over to the fire pit to light a campfire';
      else if (phase === 'camp') html = !woodMet ? 'Chop dead, leaning or fallen wood and stack it in the pile at camp' : !wormMet ? 'Dig on soft ground for worms (E)' : 'Walk over to the fire pit to light a campfire';
      if (noted && (task || hunting.active || foraging.near(player.x, player.y - 4) !== noted)) noted = null;
      $('note').classList.toggle('show', !!noted);
      p.innerHTML = html; p.classList.toggle('show', !!html && !$('check').classList.contains('show'));
    }
    function updateCamp(dt) {
      updateFishing(dt); steam(dt); updateBaby(dt); foraging.update(dt);
      if (phase === 'camp' && woodMet && wormMet) { phase = 'fire'; renderSteps(); toast('Camp is ready. Time to light the campfire!', 4000); }
      if (!(task && task.cook)) burn(dt);
      if (task) {
        task.t += dt;
        if (task.sleep && !task.slept && task.t >= task.secs / 2) { task.slept = true; wakeUp(); }
        if (task.puke && task.t >= PUKE_FROM && task.t < PUKE_TO) task.puddle.grow = Math.min(1, (task.t - PUKE_FROM) / (PUKE_TO - PUKE_FROM));
        if (task.dig) {
          task.dp -= dt; task.ds -= dt;
          if (task.dp <= 0) { task.dp = 0.07; chipsFx.push({ x: task.dig.x + (Math.random() - 0.5) * 8, y: task.dig.y, vx: (Math.random() - 0.5) * 50, vy: -35 - Math.random() * 40, life: 0.45, c: Math.random() < 0.5 ? '#6b4a2e' : '#4b3322' }); }
          if (task.ds <= 0) { audio.sfx('dig'); task.ds = 0.45; }
        }
        if (task.chop) {                                         // each swing: chips fly, the tree shudders, he swings his arms
          const o = task.chop; if (o.shake > 0) o.shake -= dt;
          while (task.t >= task.nextHit && task.hits < world.CHOP[o.type].hits) {
            task.hits++; task.nextHit += task.hitEvery; o.shake = 0.18;
            burst(o.rect.x + o.rect.w / 2, o.rect.y - 6 - Math.random() * 12, true); audio.sfx('chop');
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

    // ---------------------------------------------------------- time of day, weather, wildlife
    function onEnvEvent(name) {
      if (name === 'dusk') toast(phase === 'done' ? 'Dusk settles over the camp. The fish are biting.' : campUp() ? 'The sun is going down. Get that campfire lit!' : 'The sun is going down. Get your camp set up before dark!', 4200);
      else if (name === 'night') toast(phase === 'done' ? 'Night falls. The campfire is your only light.' : 'It is dark out. Find a spot for camp, and stay close to the light.', 4200);
      else if (name === 'dawn' && env.hour < 12) toast('A new day begins. Trout are biting at first light.', 3600);
      else if (name === 'rain') toast('It is starting to rain.', 2800);
      else if (name === 'rainMore') toast('The rain is picking up.', 2600);
      else if (name === 'drizzle') toast('A light drizzle is starting.', 2600);
      else if (name === 'rainLess') toast('The rain is easing to a drizzle.', 2600);
      else if (name === 'rainStop') toast('The rain has stopped.', 2400);
    }
    const env = window.createEnv(ctx, VIEW_W, VIEW_H, onEnvEvent);
    const wildlife = window.createWildlife({
      ctx, cam, world, player, env, audio, VIEW_W, VIEW_H, T,
      toast, splash: (x, y) => splash(x, y), food: () => creel.length, steal: () => { creel.pop(); renderSteps(); updatePrompt(); },
    });
    const butterflies = window.createButterflies({ ctx, cam, world, env, VIEW_W, VIEW_H });
    const drawRiver = window.createRiverArt(world.river, world, ctx, cam, VIEW_W, VIEW_H);
    // ---------------------------------------------------------- whoever you aren't playing keeps themselves busy
    const idle = window.createIdle({
      world, env, ctx, cam, chars, wildlife, butterflies, audio, VIEW_W, VIEW_H,
      sheets: { dad: { img: playerImg, w: FW, h: FH, foot: FOOT_Y }, kid: { img: kidImg, w: KW, h: KH, foot: KFOOT }, baby: { img: babyImg, w: BW, h: BH, foot: BFOOT } },
      dust: (x, y) => { for (let i = 0; i < 6; i++) chipsFx.push({ x: x + (Math.random() - 0.5) * 10, y: y - 2, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 30, life: 0.3, c: '#c9b48c' }); },
      spark: (x, y) => chipsFx.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 30, life: 0.35, c: '#ffd06a' }),
    });
    for (const k of ['baby', 'kid']) idle.reset(k, 6);        // a moment all together before they drift off

    // ---------------------------------------------------------- hunting: a fixed first-person view; aim the crosshair at animals passing by
    const hunting = window.createHunting({ ctx, env, audio, VIEW_W, VIEW_H, toast, onChange: () => { renderSteps(); updatePrompt(); } });
    function startHunting() {
      if (swapFx || swing) return;
      if (task || fishing) { toast('Finish what you are doing first.', 1800); return; }
      held.clear(); cancelCheck(); hideCheck(); $('journal').classList.remove('show');
      document.body.classList.add('hunting'); hunting.enter(active);
    }
    function stopHunting() {
      held.clear(); hunting.exit(); document.body.classList.remove('hunting');
      if (journalMode === 'hunt') $('journal').classList.remove('show');
      toast('You pack up and head back out of the grass.', 1800); renderSteps(); updatePrompt();
    }
    function huntKey(e) {
      const c = e.code;
      if (c === 'KeyH' || c === 'Escape') { e.preventDefault(); if (!e.repeat) stopHunting(); }
      else if (c === 'KeyQ' || c === 'Tab') { e.preventDefault(); if (!e.repeat && c === 'KeyQ') hunting.cycleWeapon(); }
      else if (c === 'Digit1' && !e.repeat) hunting.setWeapon('bow');
      else if (c === 'Digit2' && !e.repeat) hunting.setWeapon('sling');
      else if (isAct(c)) { e.preventDefault(); if (!e.repeat) hunting.fire(); }
      else if (c === 'KeyJ' && !e.repeat) toggleJournal('hunt');
      else if (c === 'KeyM' && !e.repeat) toast(audio.toggleMute() ? 'Sound off' : 'Sound on', 1200);
      else if (KEYS[c]) { e.preventDefault(); held.add(KEYS[c]); }
      else if (c === 'ShiftLeft' || c === 'ShiftRight') held.add('run');
    }
    const aimPos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VIEW_W, (e.clientY - r.top) / r.height * VIEW_H]; };
    canvas.addEventListener('pointermove', e => { if (hunting.active) hunting.pointer(...aimPos(e)); });
    canvas.addEventListener('pointerdown', e => { audio.init(); if (hunting.active) { e.preventDefault(); hunting.pointer(...aimPos(e)); hunting.fire(); } });
    function drawLighting(time) {
      const lights = [];
      if (world.camp) {
        const flick = 0.92 + 0.08 * Math.sin(time * 9) + 0.04 * Math.sin(time * 23);
        lights.push({ x: world.camp.x - cam.x, y: world.camp.y - 18 - cam.y, r: 150 * flick, a: 0.97 });
      }
      lights.push({ x: Math.round(player.x) - cam.x, y: Math.round(player.y) - 22 - cam.y, r: 62, a: 0.6 });   // a little headlamp glow so night stays playable
      env.drawLighting(lights);
    }
    let audioT = 0, nearWater = 0, clockText = '';
    function updateAmbience(dt) {
      audioT -= dt;
      if (audioT <= 0) {
        audioT = 0.3; let best = 99;
        const tx = Math.floor(player.x / T), ty = Math.floor(player.y / T);
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (world.at(tx + dx, ty + dy) === 1) best = Math.min(best, Math.hypot(dx, dy));
        nearWater = Math.max(0, Math.min(1, 1 - (best - 1) / 6));
      }
      const c = world.camp, fd = c ? Math.hypot(c.x - player.x, c.y - player.y) : 999;
      audio.update(dt, { day: env.dl, night: env.night, rain: env.rain, cloud: env.cloud, nearWater, nearFire: Math.max(0, 1 - fd / 220) });
      const txt = env.clockText(); if (txt !== clockText) { clockText = txt; $('clock').textContent = txt; }
    }

    // ---------------------------------------------------------- main loop
    const hint = document.getElementById('hint');
    let last = performance.now(), time = 0, moved = 0;
    updateCamera(0, true);
    const STEP = 1 / 60; let acc = 0;
    function frame(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; time += dt;
      acc += dt; while (acc >= STEP) { update(STEP); acc -= STEP; }
      if (swapFx) { swapFx.t += dt; if (!swapFx.swapped && swapFx.t >= 0.2) { swapFx.swapped = true; doSwap(); } if (swapFx.t >= 0.4) swapFx = null; }
      updateCamp(dt); updateChips(dt); updateCamera(dt, false); env.update(dt); if (hunting.active) hunting.update(dt, held); else wildlife.update(dt, idle.movers()); idle.update(dt, active); updateAmbience(dt);
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      if (hunting.active) hunting.draw(time);
      else { drawWorld(time); drawCooking(); drawGhost(time); drawLighting(time); drawGlow(time); env.drawWeather(); }
      if (task && task.sleep) { const a = Math.min(1, 1 - Math.abs(task.t / task.secs * 2 - 1) + 0.0); ctx.fillStyle = `rgba(6,8,16,${Math.min(1, a * 1.6).toFixed(3)})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
      if (swapFx) { ctx.fillStyle = `rgba(16,23,15,${Math.max(0, 1 - Math.abs(swapFx.t - 0.2) / 0.2).toFixed(3)})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
      if (usedControls && player.moving) moved += dt;
      if (moved > 4) hint.classList.add('hide');
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    renderSteps(); updatePrompt();
    window.__game = { foraging, hunting, items, butterflies, switchChar, chars, get active() { return active; }, get butterflyCount() { return butterflyCount; }, env, wildlife, audio, player, world, cam, held, get phase() { return phase; }, get wood() { return wood; }, get pile() { return pile; }, set pile(v) { pile = v; renderSteps(); }, get worms() { return worms; }, set worms(v) { worms = v; renderSteps(); }, idle, get fishing() { return fishing; }, creel, get fishCaught() { return creel.length; }, set fishCaught(v) { creel.length = Math.min(v, creel.length); while (creel.length < v) creel.push('Perch'); renderSteps(); }, get meals() { return meals; }, set wood(v) { wood = v; renderSteps(); }, interact };   // handy for debugging in the console
    document.getElementById('msg').textContent = '';
  }
})();
