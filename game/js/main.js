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

  Promise.all([load('assets/tiles.png'), load('assets/objects.png'), load('assets/player.png')])
    .then(([tiles, objs, playerImg]) => start(tiles, objs, playerImg))
    .catch(e => { document.getElementById('msg').textContent = String(e); });

  function start(tilesImg, objsImg, playerImg) {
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
    });
    window.addEventListener('keyup', e => {
      if (KEYS[e.code]) held.delete(KEYS[e.code]);
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.delete('run');
    });
    window.addEventListener('blur', () => held.clear());

    // ---------------------------------------------------------- player
    const FW = 36, FH = 52, FOOT_Y = 44;                     // sprite frame size, and the row where his feet touch the ground
    const ROW = { down: 0, left: 1, right: 2, up: 3 };
    const player = { x: world.spawn.x, y: world.spawn.y, dir: 'down', frame: 0, t: 0, moving: false };
    const HB = { w: 12, h: 8 };                              // feet hitbox, centred on (x, y - 3)

    function tryMove(dx, dy) {
      const bx = player.x - HB.w / 2, by = player.y - HB.h + 1;
      if (dx && !world.blocked(bx + dx, by, HB.w, HB.h)) player.x += dx;
      if (dy && !world.blocked(player.x - HB.w / 2, by + dy, HB.w, HB.h)) player.y += dy;
    }

    function update(dt) {
      let vx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      let vy = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      player.moving = vx !== 0 || vy !== 0;
      if (player.moving) {
        if (vx && vy) { vx *= Math.SQRT1_2; vy *= Math.SQRT1_2; }
        const run = held.has('run');
        const speed = run ? 104 : 68;
        // face the most recently pressed direction that is still held
        player.dir = held.has(lastDir) ? lastDir : (vy < 0 ? 'up' : vy > 0 ? 'down' : vx < 0 ? 'left' : 'right');
        const sx = vx * speed * dt, sy = vy * speed * dt;
        // move in small steps so fast frames never tunnel through thin obstacles
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(sx), Math.abs(sy)) / 2));
        for (let i = 0; i < n; i++) tryMove(sx / n, sy / n);
        player.t += dt;
        const stepTime = run ? 0.09 : 0.14;
        player.frame = Math.floor(player.t / stepTime) % 4;
      } else { player.t = 0; player.frame = 0; }
    }

    // ---------------------------------------------------------- camera
    const cam = { x: player.x - VIEW_W / 2, y: player.y - VIEW_H / 2 };
    function updateCamera(dt, snap) {
      const tx = Math.max(0, Math.min(W * T - VIEW_W, player.x - VIEW_W / 2));
      const ty = Math.max(0, Math.min(H * T - VIEW_H, player.y - VIEW_H / 2 - 10));
      const k = snap ? 1 : 1 - Math.pow(0.0006, dt);
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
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

    function spr(name, x, y, flip) {          // draw an object so its anchor lands on (x, y)
      const o = meta.objects[name];
      ctx.drawImage(objsImg, o.x, o.y, o.w, o.h, Math.round(x - o.ax - cam.x), Math.round(y - o.ay - cam.y), o.w, o.h);
    }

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
        else if (o.anim) spr('campfire' + (Math.floor(time / 0.12) % 4), o.x, o.y);
        else spr(o.type, o.x, o.y);
      }
    }

    function drawPlayer() {
      ctx.drawImage(playerImg, player.frame * FW, ROW[player.dir] * FH, FW, FH,
        Math.round(player.x - FW / 2 - cam.x), Math.round(player.y - FOOT_Y - cam.y), FW, FH);
    }

    function drawGlow(time) {
      const c = world.camp;
      const fx = c.x * T + 16 - cam.x, fy = c.y * T + 14 - cam.y;
      if (fx < -120 || fx > VIEW_W + 120 || fy < -120 || fy > VIEW_H + 120) return;
      const flick = 0.9 + 0.1 * Math.sin(time * 9) + 0.05 * Math.sin(time * 23);
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 78 * flick);
      g.addColorStop(0, 'rgba(255,170,70,0.20)'); g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
      ctx.fillRect(fx - 90, fy - 90, 180, 180); ctx.globalCompositeOperation = 'source-over';
    }

    // ---------------------------------------------------------- main loop
    const hint = document.getElementById('hint');
    let last = performance.now(), time = 0, moved = 0;
    updateCamera(0, true);
    function frame(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; time += dt;
      update(dt); updateCamera(dt, false);
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      drawWorld(time); drawGlow(time);
      if (usedControls && player.moving) moved += dt;
      if (moved > 4) hint.classList.add('hide');
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    window.__game = { player, world, cam, held };   // handy for debugging in the console
    document.getElementById('msg').textContent = '';
  }
})();
