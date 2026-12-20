// Wildlife: ground birds and flocks, squirrels, frogs, deer, and a night-time raccoon that raids your fish.
// Critters spawn just off screen around the player and wander off again; sprites are drawn with plain rectangles.
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function createWildlife(o) {
    const { ctx, cam, world, player, env, audio, VIEW_W, VIEW_H, T } = o;
    const list = [];
    let spawnT = 1, flockT = 12, raccoonT = 40, raccoonOut = false;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const HB = { squirrel: [6, 4], frog: [5, 3], bird: [5, 3], deer: [14, 5], raccoon: [10, 4] };
    const free = (c, x, y) => { const h = HB[c.kind]; return !world.blocked(x - h[0] / 2, y - h[1], h[0], h[1]); };
    function move(c, dx, dy) { if (dx && free(c, c.x + dx, c.y)) c.x += dx; if (dy && free(c, c.x, c.y + dy)) c.y += dy; }
    function walk(c, tx, ty, speed, dt) {                   // step toward a point; returns true once there
      const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
      if (d < 3) return true;
      const sx = dx / d * speed * dt, sy = dy / d * speed * dt, x0 = c.x, y0 = c.y;
      if (Math.abs(dx) > 0.5) c.f = dx > 0 ? 1 : -1;
      move(c, sx, sy);
      if (c.x === x0 && c.y === y0) c.stuck = (c.stuck || 0) + dt; else c.stuck = 0;
      return false;
    }
    function spotAround(minD, maxD, c) {
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * 6.283, d = rnd(minD, maxD), x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;
        if (world.at(Math.floor(x / T), Math.floor(y / T)) === 0 && free(c, x, y)) return { x, y };
      }
      return null;
    }
    const count = k => list.reduce((n, c) => n + (c.kind === k && !c.flying ? 1 : 0), 0);

    // ---- spawning
    function add(kind, x, y, extra) { const c = Object.assign({ kind, x, y, f: Math.random() < 0.5 ? 1 : -1, t: rnd(0.5, 3), st: 'idle', age: 0 }, extra); list.push(c); return c; }
    function spawnSquirrel() {
      const trees = world.objects.filter(t => /^(oak|pine)/.test(t.type) && Math.hypot(t.x - player.x, t.y - player.y) > 250 && Math.hypot(t.x - player.x, t.y - player.y) < 520);
      if (!trees.length) return;
      const tr = pick(trees), c = { kind: 'squirrel' };
      for (let i = 0; i < 8; i++) { const x = tr.x + rnd(-22, 22), y = tr.y + rnd(2, 18); if (free(c, x, y)) { add('squirrel', x, y, { home: tr }); return; } }
    }
    function spawnFrog() {
      const c = { kind: 'frog' };
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.283, d = rnd(260, 480), tx = Math.floor((player.x + Math.cos(a) * d) / T), ty = Math.floor((player.y + Math.sin(a) * d) / T);
        if (world.at(tx, ty) !== 0) continue;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(v => world.at(tx + v[0], ty + v[1]) === 1);
        if (!dirs.length) continue;
        const v = pick(dirs), x = tx * T + T / 2 + v[0] * 9, y = ty * T + T / 2 + v[1] * 9 + 6;
        if (free(c, x, y)) { add('frog', x, y, { wdir: v, home: { x, y } }); return; }
      }
    }
    function spawnFlock() {
      const dir = Math.random() < 0.5 ? 1 : -1, x0 = dir > 0 ? cam.x - 30 : cam.x + VIEW_W + 30, y0 = cam.y + rnd(20, VIEW_H - 40), n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) list.push({ kind: 'bird', flying: true, x: x0 - dir * i * rnd(12, 22), y: y0 + rnd(-14, 14), f: dir, v: rnd(48, 64), ph: Math.random() * 6, age: 0 });
      audio.sfx('flap');
    }
    function spawnRaccoon() {
      const camp = world.camp; if (!camp) return;
      const c = { kind: 'raccoon' };
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * 6.283, x = camp.x + Math.cos(a) * 190, y = camp.y + Math.sin(a) * 190;
        if (free(c, x, y)) { add('raccoon', x, y, { st: 'come', tx: camp.x + rnd(-26, 26), ty: camp.y + rnd(14, 26) }); raccoonOut = true; return; }
      }
    }

    // ---- behaviour
    const AI = {
      squirrel(c, dt, dp) {
        if (c.st === 'hide') { c.t -= dt; if (c.t < 0 && dp > 110) { c.st = 'idle'; c.t = rnd(2, 4); c.x = c.home.x + rnd(-14, 14); c.y = c.home.y + rnd(6, 16); } return; }
        if (c.st !== 'flee' && dp < 62) { c.st = 'flee'; audio.sfx('squeak'); }
        if (c.st === 'flee') {
          if (walk(c, c.home.x, c.home.y + 8, 100, dt) || c.stuck > 0.6) { c.st = 'hide'; c.t = rnd(6, 12); c.stuck = 0; }
        } else if (c.st === 'run') { if (walk(c, c.tx, c.ty, 52, dt) || c.stuck > 0.4) { c.st = 'idle'; c.t = rnd(1.5, 5); } }
        else { c.t -= dt; if (c.t < 0) { const a = Math.random() * 6.283, d = rnd(20, 50); c.tx = c.home.x + Math.cos(a) * d; c.ty = c.home.y + 8 + Math.sin(a) * d * 0.6; c.st = 'run'; c.stuck = 0; } }
      },
      frog(c, dt, dp) {
        if (c.st === 'under') { c.t -= dt; if (c.t < 0) { c.x = c.home.x; c.y = c.home.y; c.st = 'idle'; c.t = rnd(2, 6); } return; }
        if (c.st === 'hop') {
          c.hp += dt / 0.4; c.x = c.hx0 + (c.hx1 - c.hx0) * Math.min(1, c.hp); c.y = c.hy0 + (c.hy1 - c.hy0) * Math.min(1, c.hp);
          if (c.hp >= 1) { c.st = 'under'; c.t = rnd(10, 18); o.splash(c.x, c.y); if (dp < 300) audio.sfx('plop'); }
          return;
        }
        if (dp < 50) { c.st = 'hop'; c.hp = 0; c.hx0 = c.x; c.hy0 = c.y; c.hx1 = c.x + c.wdir[0] * 26; c.hy1 = c.y + c.wdir[1] * 26 - 4; c.f = c.wdir[0] || c.f; }
      },
      bird(c, dt, dp) {
        if (c.st === 'flee') { c.x += c.f * 70 * dt; c.y -= 40 * dt; c.z = Math.min(60, (c.z || 0) + 70 * dt); return; }
        if (dp < 70) { c.st = 'flee'; c.f = player.x > c.x ? -1 : 1; audio.sfx('flap'); return; }
        c.t -= dt; if (c.t < 0) { const a = Math.random() * 6.283; c.tx = c.x + Math.cos(a) * 14; c.ty = c.y + Math.sin(a) * 8; c.st = c.st === 'hop' ? 'idle' : 'hop'; c.t = c.st === 'hop' ? rnd(0.25, 0.6) : rnd(0.6, 2.5); }
        if (c.st === 'hop') walk(c, c.tx, c.ty, 26, dt);
      },
      deer(c, dt, dp) {
        if (c.st !== 'flee' && dp < 120) { c.st = 'flee'; c.stuck = 0; }
        if (c.st === 'flee') {
          const a = Math.atan2(c.y - player.y, c.x - player.x) + (c.stuck > 0.3 ? 1.4 * (c.side || 1) : 0);
          if (c.stuck > 0.3 && Math.random() < 0.02) c.side = -(c.side || 1);
          walk(c, c.x + Math.cos(a) * 40, c.y + Math.sin(a) * 40, 105, dt);
          if (dp > 280) { c.st = 'idle'; c.t = rnd(2, 5); }
        } else if (c.st === 'walk') { if (walk(c, c.tx, c.ty, 20, dt) || c.stuck > 0.5) { c.st = 'idle'; c.t = rnd(3, 8); } }
        else { c.t -= dt; if (c.t < 0) { const a = Math.random() * 6.283, d = rnd(30, 90); c.tx = c.x + Math.cos(a) * d; c.ty = c.y + Math.sin(a) * d * 0.7; c.st = 'walk'; c.stuck = 0; } }
      },
      raccoon(c, dt, dp) {
        const camp = world.camp;
        if (c.st !== 'flee' && dp < 58) {
          c.st = 'flee'; audio.sfx('hiss'); c.scared = true;
          o.toast(c.loot ? 'The raccoon bolts with your fish!' : 'You scared off a raccoon!');
        }
        if (c.st === 'come') { if (walk(c, c.tx, c.ty, 34, dt)) { c.st = 'sniff'; c.t = 4; } }
        else if (c.st === 'sniff') {
          c.t -= dt;
          if (c.t < 0) {
            if (o.food() > 0) { o.steal(); c.loot = true; o.toast('A raccoon snatched one of your fish!', 3400); } else o.toast('A raccoon sniffed around, found nothing and left.', 3000);
            c.st = 'flee';
          }
        } else if (c.st === 'flee') {
          const a = Math.atan2(c.y - (camp ? camp.y : player.y), c.x - (camp ? camp.x : player.x));
          walk(c, c.x + Math.cos(a) * 40, c.y + Math.sin(a) * 40, 88, dt);
          if (camp && Math.hypot(c.x - camp.x, c.y - camp.y) > 260) c.dead = true;
        }
        if (c.st !== 'flee' && env.phase !== 'night') c.st = 'flee';
      },
    };

    function update(dt) {
      // keep a few of each kind around the player
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = 1.5;
        const day = env.dl > 0.45, wet = env.rain > 0.6;
        if (day && !wet && count('bird') < 4) { const s = spotAround(260, 420, { kind: 'bird' }); if (s) add('bird', s.x, s.y); }
        if (env.dl > 0.3 && count('squirrel') < 3) spawnSquirrel();
        if (count('frog') < 5) spawnFrog();
        if (env.dl > 0.3 && count('deer') < 2 && Math.random() < 0.3) { const s = spotAround(300, 500, { kind: 'deer' }); if (s) add('deer', s.x, s.y); }
      }
      flockT -= dt; if (flockT <= 0) { flockT = rnd(20, 50); if (env.dl > 0.5 && env.rain < 0.5) spawnFlock(); }
      if (world.camp && env.phase === 'night' && !raccoonOut) {
        raccoonT -= dt;
        if (raccoonT <= 0) { spawnRaccoon(); raccoonT = rnd(50, 100); if (o.food() > 0 && raccoonOut) o.toast('Something is rustling near camp…', 3000); }
      }
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i]; c.age += dt;
        const dp = dist(c, player);
        if (c.flying) { c.x += c.f * c.v * dt; c.y += Math.sin(c.age * 2 + c.ph) * 4 * dt; if (c.x < cam.x - 120 || c.x > cam.x + VIEW_W + 120) list.splice(i, 1); continue; }
        AI[c.kind](c, dt, dp);
        const night = env.dl < 0.2;
        if (c.dead || dp > 700 || (night && (c.kind === 'bird' || c.kind === 'squirrel' || c.kind === 'deer') && dp > 240) || (c.kind === 'bird' && c.z > 55)) {
          if (c.kind === 'raccoon') { raccoonOut = false; }
          list.splice(i, 1);
        }
      }
      if (raccoonOut && !list.some(c => c.kind === 'raccoon')) raccoonOut = false;
    }

    // ---- drawing
    function draw(c) {
      const sx = Math.round(c.x - cam.x), sy = Math.round(c.y - cam.y), f = c.f || 1;
      const r = (ox, oy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(f > 0 ? sx + ox : sx - ox - w, sy + oy, w, h); };
      const sh = (w, off) => { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(sx - w / 2, sy - 1, w, 2); };
      const t = c.age;
      if (c.kind === 'squirrel') {
        if (c.st === 'hide') return; sh(8);
        const run = (c.st === 'run' || c.st === 'flee') ? Math.floor(t * 12) % 2 : 0, flick = Math.floor(t * 3) % 4 === 0 ? 1 : 0, b = run ? -1 : 0;
        r(-5 - run, -9 + b + flick, 3, 6, '#b5683a'); r(-4 - run, -10 + b + flick, 2, 2, '#d6955c');
        r(-3, -5 + b, 6, 3, '#9a5a30'); r(0, -3 + b, 3, 1, '#e7caa0'); r(2, -7 + b, 3, 3, '#9a5a30'); r(4, -6 + b, 1, 1, '#111'); r(2, -8 + b, 1, 1, '#7a4421');
        r(-2 + run, -2, 1, 2, '#7a4421'); r(2 - run, -2, 1, 2, '#7a4421');
      } else if (c.kind === 'frog') {
        if (c.st === 'under') return;
        const z = c.st === 'hop' ? Math.round(Math.sin(Math.min(1, c.hp) * Math.PI) * 10) : 0;
        sh(7); ctx.save(); ctx.translate(0, -z);
        r(-3, -3, 6, 3, '#4f9a3c'); r(-2, -4, 4, 1, '#6dbb4e'); r(-3, -5, 2, 2, '#6dbb4e'); r(1, -5, 2, 2, '#6dbb4e'); r(-3, -5, 1, 1, '#111'); r(2, -5, 1, 1, '#111');
        if (c.st === 'hop') r(-5, -1, 2, 1, '#3d7a2d'); if (env.dl < 0.3 && Math.floor(t * 2) % 3 === 0) r(-1, -2, 3, 1, '#e8e08a');
        ctx.restore();
      } else if (c.kind === 'bird' && c.flying) {
        const up = Math.floor(t * 7 + c.ph) % 2, col = '#2f3a2c', y = sy;
        if (up) { r(-5, -2, 2, 1, col); r(-3, -1, 2, 1, col); r(3, -2, 2, 1, col); r(1, -1, 2, 1, col); } else { r(-5, 1, 2, 1, col); r(-3, 0, 2, 1, col); r(3, 1, 2, 1, col); r(1, 0, 2, 1, col); }
        r(-1, 0, 3, 2, col);
      } else if (c.kind === 'bird') {
        const hop = c.st === 'hop' ? Math.round(Math.abs(Math.sin(t * 16)) * 3) : 0, z = c.z || 0;
        if (!z) sh(7); ctx.save(); ctx.translate(0, -hop - z);
        r(-5, -5, 3, 1, '#6b533f'); r(-3, -5, 6, 4, '#8b6f55'); r(0, -4, 3, 3, '#d9693a'); r(2, -8, 3, 3, '#6b533f'); r(5, -7, 1, 1, '#e8b84a'); r(3, -7, 1, 1, '#111');
        if (c.st !== 'flee') { r(-1, -1, 1, 1, '#d8a458'); r(1, -1, 1, 1, '#d8a458'); } else r(-3, -8, 5, 2, '#74593f');
        ctx.restore();
      } else if (c.kind === 'deer') {
        sh(18); const moving = c.st === 'walk' || c.st === 'flee', gait = moving ? Math.floor(t * (c.st === 'flee' ? 14 : 5)) % 2 : 0, graze = c.st === 'idle' && Math.floor(t / 4) % 2 === 0;
        r(-9, -12, 2, 3, '#f1e7d3'); r(-8, -12, 14, 6, '#a8743f'); r(-7, -7, 12, 1, '#d9b98a');
        for (const [lx, ph] of [[-7, 0], [-4, 1], [2, 1], [5, 0]]) r(lx + (gait === ph ? 1 : 0), -6, 2, 6, '#6b4a28');
        if (graze) { r(5, -12, 3, 6, '#a8743f'); r(7, -8, 5, 3, '#a8743f'); r(11, -7, 1, 1, '#222'); r(8, -8, 1, 1, '#222'); }
        else { r(5, -17, 3, 8, '#a8743f'); r(6, -20, 5, 4, '#a8743f'); r(10, -19, 1, 1, '#222'); r(8, -19, 1, 1, '#222'); r(6, -22, 1, 2, '#a8743f');
          if (c.stag === undefined) c.stag = Math.random() < 0.5; if (c.stag) { r(7, -26, 1, 5, '#e0d2b0'); r(8, -26, 2, 1, '#e0d2b0'); r(9, -24, 2, 1, '#e0d2b0'); } }
      } else if (c.kind === 'raccoon') {
        sh(14); const moving = c.st === 'come' || c.st === 'flee', gait = moving ? Math.floor(t * 10) % 2 : 0, sniff = c.st === 'sniff' ? Math.floor(t * 6) % 2 : 0;
        r(-12, -7, 6, 3, '#7d7d84'); r(-11, -7, 1, 3, '#222'); r(-9, -7, 1, 3, '#222'); r(-7, -7, 1, 3, '#222');
        r(-6, -8, 10, 5, '#7d7d84'); r(3, -9 + sniff, 5, 4, '#9a9aa2'); r(4, -8 + sniff, 4, 1, '#222'); r(8, -7 + sniff, 1, 1, '#111'); r(3, -11 + sniff, 1, 2, '#555'); r(6, -11 + sniff, 1, 2, '#555');
        r(-4 + gait, -3, 2, 3, '#333'); r(1 - gait, -3, 2, 3, '#333');
        if (c.loot) r(8, -5, 4, 2, '#9fb4bc');
      }
    }
    // things the world renderer sorts in with the trees: { y, draw }
    function drawables(l, r, t, b) {
      const out = [];
      for (const c of list) {
        if (c.x < l || c.x > r || c.y < t || c.y > b) continue;
        out.push({ type: '_critter', y: c.flying ? 1e6 : c.y, c });
      }
      return out;
    }
    return { update, drawables, draw, list, spawnRaccoon, get raccoonOut() { return raccoonOut; } };
  }
  window.createWildlife = createWildlife;
})();
