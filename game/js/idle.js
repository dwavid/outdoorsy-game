// What the characters you are not playing get up to. By day they amuse themselves, after dark they sit round the
// campfire, and from 10 PM to 6 AM they are asleep in the tent.
//
// Each activity is a generator: it moves its character a little, then `yield`s until the next tick (which hands back dt).
(function () {
  'use strict';
  const T = 32, CELL = 16;
  const ROW = { down: 0, left: 1, right: 2, up: 3 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const facing = (dx, dy) => Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');

  const SPEED = { dad: 55, kid: 70, baby: 30 };
  // where each sits round the fire (offsets from the fire pit) and which way they face
  const SEATS = { dad: { dx: 30, dy: 4, dir: 'left' }, kid: { dx: -26, dy: 6, dir: 'right' }, baby: { dx: 0, dy: 24, dir: 'up' } };
  const CHAIR = { dx: 22, dy: -20 };                 // Dad's camp chair, from the fire pit; he faces the camp
  // rows of sit.png: low (on the ground) and high (on a stump or chair)
  const SIT = { dad: { y: 0, hy: 118, w: 36, h: 52, foot: 44 }, kid: { y: 52, hy: 170, w: 24, h: 44, foot: 41 }, baby: { y: 96, hy: 214, w: 18, h: 22, foot: 19 } };
  const STUMP = { dad: { w: 16, h: 7 }, kid: { w: 14, h: 6 }, baby: { w: 10, h: 3 } };     // log seats round the fire
  const PERCH = { rock: 16, log_a: 13, log_v: 14, stump: 13 };     // how high the kid stands on each

  window.createIdle = function (o) {
    const { world, env, ctx, cam, chars, sheets, wildlife, butterflies, audio, VIEW_W, VIEW_H } = o;
    const sitImg = new Image(); sitImg.src = 'assets/sit.png';
    const brains = {}, stones = [], rings = [];
    let time = 0;

    const free = (x, y) => !world.blocked(x - 5, y - 7, 10, 8);
    const onScreen = (x, y) => x > cam.x - 30 && x < cam.x + VIEW_W + 30 && y > cam.y - 30 && y < cam.y + VIEW_H + 60;
    const tent = () => world.objects.find(q => q.type === 'tent');
    const pit = () => world.objects.find(q => q.type === 'campfire' || q.type === 'firepit');
    const home = () => pit() || world.spawn;
    const band = () => env.hour >= 22 || env.hour < 6 ? 'night' : env.hour >= 19.5 ? 'evening' : 'day';
    function splash(x, y, r) { rings.push({ x, y, r: r || 7, t: 0 }); }

    // places at the water's edge: somewhere to stand, and the way to the water from there
    const shores = [];
    for (let ty = 1; ty < world.H - 1; ty++) for (let tx = 1; tx < world.W - 1; tx++) {
      if (world.at(tx, ty) !== 0) continue;
      for (const v of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (world.at(tx + v[0], ty + v[1]) !== 1) continue;
        const x = tx * T + T / 2 + v[0] * 9, y = ty * T + T / 2 + v[1] * 9 + 6;
        shores.push({ x, y, v, tx, ty });
      }
    }
    const nearest = (list, p, reach) => list.filter(q => Math.hypot(q.x - p.x, q.y - p.y) < reach && free(q.x, q.y));
    function someShore(c) {
      const h = home(), near = nearest(shores, h, 650);
      const list = near.length ? near : nearest(shores, c, 1200);
      return list.length ? pick(list) : null;
    }

    // ---------------------------------------------------------- finding a way there (A* over half tiles)
    function route(sx, sy, gx, gy) {
      const W = world.W * 2, H = world.H * 2, mid = i => i * CELL + CELL / 2;
      const start = Math.floor(sy / CELL) * W + Math.floor(sx / CELL);
      const gcx = Math.floor(gx / CELL), gcy = Math.floor(gy / CELL);
      const dist = i => Math.hypot(i % W - gcx, Math.floor(i / W) - gcy);
      const g = new Map([[start, 0]]), from = new Map(), heap = [[dist(start), start]];
      const push = e => { let i = heap.push(e) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
      const pop = () => {
        const top = heap[0], e = heap.pop();
        if (heap.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= e[0]) break; heap[i] = heap[k]; i = k; } heap[i] = e; }
        return top;
      };
      let best = start, seen = 0;
      while (heap.length && seen++ < 9000) {
        const i = pop()[1];
        if (dist(i) < dist(best)) best = i;
        if (dist(i) === 0) break;
        const cx = i % W, cy = Math.floor(i / W);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = cx + dx, y = cy + dy, j = y * W + x, cost = g.get(i) + 1;
          if (x < 0 || y < 0 || x >= W || y >= H || (g.has(j) && g.get(j) <= cost) || !free(mid(x), mid(y))) continue;
          g.set(j, cost); from.set(j, i); push([cost + dist(j), j]);
        }
      }
      if (dist(best) > 3) return null;                 // nowhere near: give up on that idea
      const path = [];
      for (let i = best; i !== start; i = from.get(i)) path.unshift({ x: mid(i % W), y: mid(Math.floor(i / W)) });
      if (free(gx, gy)) path.push({ x: gx, y: gy });
      return path;
    }

    // ---------------------------------------------------------- the small moves activities are built from
    function step(b, x, y, speed, dt) {              // head straight for (x, y); true on arrival
      const c = b.c, dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy), s = speed * dt;
      if (d > 0.5) c.dir = facing(dx, dy);
      b.walked += Math.min(s, d); c.frame = Math.floor(b.walked / (b.who === 'baby' ? 5 : 9)) % 4;
      if (d <= s) { c.x = x; c.y = y; return true; }
      c.x += dx / d * s; c.y += dy / d * s; return false;
    }
    function* walk(b, x, y, speed) {
      const path = route(b.c.x, b.c.y, x, y);
      if (!path) return false;
      b.pose = 'walk';
      let dt = yield;
      for (const p of path) while (!step(b, p.x, p.y, speed || SPEED[b.who], dt)) dt = yield;
      b.pose = 'stand'; b.c.frame = 0;
      return true;
    }
    function* wait(secs, each) { let t = 0; while (t < secs) { const dt = yield; t += dt; if (each) each(dt, t); } }
    function* tween(b, x, y, z, secs, arc) {         // a hop or a jump: straight line on the ground, a curve in the air
      const c = b.c, x0 = c.x, y0 = c.y, z0 = b.z;
      for (let t = 0; t < secs;) {
        t += yield; const u = Math.min(1, t / secs);
        c.x = x0 + (x - x0) * u; c.y = y0 + (y - y0) * u; b.z = z0 + (z - z0) * u + Math.sin(u * Math.PI) * arc;
      }
      b.z = z;
    }

    // ---------------------------------------------------------- daytime
    function* wander(b) {
      for (let n = 0; n < 5; n++) {
        const h = home();
        for (let i = 0; i < 20; i++) {
          const x = h.x + rnd(-240, 240), y = h.y + rnd(-200, 200);
          if (free(x, y) && (yield* walk(b, x, y))) break;
        }
        yield* wait(rnd(0.8, 3), (dt, t) => { if (t > 1.2 && Math.random() < dt * 0.8) b.c.dir = pick(['left', 'right', 'down']); });
      }
    }
    function* skipRocks(b) {
      const s = someShore(b.c);
      if (!s || !(yield* walk(b, s.x, s.y))) return;
      b.c.dir = facing(s.v[0], s.v[1]);
      for (let n = Math.floor(rnd(5, 9)); n > 0; n--) {
        yield* wait(rnd(0.8, 1.6));
        b.pose = 'walk'; b.c.frame = 1;              // arm swings through
        yield* wait(0.18);
        const hand = b.who === 'kid' ? 14 : 18, side = s.v[0] ? 0 : 4;
        stones.push({ x: b.c.x + s.v[0] * 8 + side, y: b.c.y + s.v[1] * 4, h: hand, vx: s.v[0] * 95 + rnd(-8, 8) * Math.abs(s.v[1]), vy: s.v[1] * 95 + rnd(-8, 8) * Math.abs(s.v[0]), vh: 20, skips: Math.floor(rnd(2, 6)) });
        if (onScreen(b.c.x, b.c.y)) audio.sfx('swish');
        b.pose = 'stand'; b.c.frame = 0;
        yield* wait(1.6);
      }
    }
    const wetAt = (x, y) => world.at(Math.floor(x / T), Math.floor(y / T)) === 1;
    const openWater = (x, y) => [[-12, -12], [12, -12], [-12, 6], [12, 6]].every(([dx, dy]) => wetAt(x + dx, y + dy));
    function* swim(b) {
      const s = someShore(b.c);
      if (!s || !(yield* walk(b, s.x, s.y))) return;
      const spots = [];
      for (let i = 0; i < 300 && spots.length < 30; i++) {
        const x = s.x + s.v[0] * 50 + rnd(-80, 80), y = s.y + s.v[1] * 50 + rnd(-80, 80);
        if (openWater(x, y)) spots.push({ x, y });
      }
      const clear = (a, q) => [0.25, 0.5, 0.75, 1].every(u => openWater(a.x + (q.x - a.x) * u, a.y + (q.y - a.y) * u));
      const entry = spots.sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y))[0];
      if (!entry) return;
      b.safe = { x: s.x, y: s.y };
      yield* tween(b, entry.x, entry.y, 0, 0.5, 14);       // jump in
      b.pose = 'swim'; splash(b.c.x, b.c.y, 14); if (onScreen(b.c.x, b.c.y)) audio.sfx('splash');
      for (let left = rnd(25, 45); left > 0;) {
        const next = spots.filter(q => Math.hypot(q.x - b.c.x, q.y - b.c.y) > 30 && clear(b.c, q));
        const q = next.length ? pick(next) : entry;
        let dt = yield, ripple = 0;
        while (!step(b, q.x, q.y, 26, dt)) { left -= dt; ripple -= dt; if (ripple <= 0) { splash(b.c.x, b.c.y, 8); ripple = 0.5; } dt = yield; }
        const rest = rnd(0.5, 2.5); left -= rest; yield* wait(rest);
      }
      let dt = yield;                                      // back to where he got in, then climb out
      while (!step(b, entry.x, entry.y, 30, dt)) dt = yield;
      b.pose = 'stand'; yield* tween(b, s.x, s.y, 0, 0.5, 12);
    }
    function* parkour(b) {
      let used = [];
      for (let n = Math.floor(rnd(3, 6)); n > 0; n--) {
        const things = world.objects.filter(q => PERCH[q.type] && !used.includes(q) && Math.hypot(q.x - b.c.x, q.y - b.c.y) < 600)
          .sort((p, q) => Math.hypot(p.x - b.c.x, p.y - b.c.y) - Math.hypot(q.x - b.c.x, q.y - b.c.y));
        if (!things.length) return;
        const q = things[0]; used.push(q);
        const around = [[-32, 0], [32, 0], [0, 14], [-28, 10], [28, 10]].map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })).filter(p => free(p.x, p.y));
        if (!around.length) continue;
        const from = pick(around);
        if (!(yield* walk(b, from.x, from.y, 125))) continue;
        b.safe = { x: from.x, y: from.y }; b.c.dir = facing(q.x - from.x, q.y - from.y);
        yield* tween(b, q.x, q.y + 1, PERCH[q.type], 0.3, 9);                 // up he gets
        b.c.dir = 'down'; yield* wait(rnd(0.4, 1.1));
        const lands = around.filter(p => p !== from), to = lands.length ? pick(lands) : from;
        b.c.dir = facing(to.x - q.x, to.y - q.y);
        yield* tween(b, to.x, to.y, 0, 0.6, 22);                              // and off
        o.dust(b.c.x, b.c.y);
      }
    }
    function* scareFrogs(b) {
      let s = someShore(b.c);
      for (let n = 0; n < 6 && s; n++) {
        if (!wildlife.list.some(f => f.kind === 'frog' && Math.hypot(f.x - s.x, f.y - s.y) < 20)) wildlife.addFrog(s.x, s.y, s.v);
        if (!(yield* walk(b, s.x, s.y))) return;
        b.c.dir = facing(s.v[0], s.v[1]);
        yield* wait(rnd(1, 2.5));
        const here = s, next = nearest(shores, here, 200).filter(q => Math.hypot(q.x - here.x, q.y - here.y) > 90);
        s = next.length ? pick(next) : someShore(b.c);
      }
    }
    function* chaseButterflies(b) {
      const m = world.meadow;
      if (!butterflies.awake) return yield* wander(b);
      if (Math.hypot(b.c.x - m.x, b.c.y - m.y) > m.r && !(yield* walk(b, m.x, m.y))) return;
      for (let left = rnd(30, 50); left > 0 && butterflies.awake;) {
        const bug = butterflies.list.slice().sort((p, q) => Math.hypot(p.x - b.c.x, p.y - b.c.y) - Math.hypot(q.x - b.c.x, q.y - b.c.y))[Math.random() < 0.7 ? 0 : 1];
        if (!bug) return;
        b.pose = 'walk';
        for (let run = rnd(1.5, 3.5); run > 0;) {
          const dt = yield; run -= dt; left -= dt;
          const x = b.c.x, y = b.c.y;
          if (Math.hypot(bug.x - x, bug.y - y) < 6) break;
          step(b, bug.x, bug.y, 46, dt);
          if (!free(b.c.x, b.c.y)) { b.c.x = x; b.c.y = y; break; }
        }
        b.pose = 'stand'; b.c.frame = 0; const rest = rnd(0.3, 1.2); left -= rest; yield* wait(rest);
      }
    }
    function* sitInChair(b) {
      const p = pit(), x = p.x + CHAIR.dx, y = p.y + CHAIR.dy;
      if (!(yield* walk(b, x, y))) return;
      b.c.x = x; b.c.y = y; b.c.dir = 'left'; b.pose = 'chair';
      yield* wait(rnd(35, 70));
      b.pose = 'stand';
    }
    function choose(b) {
      const list = b.who === 'dad' ? [wander, skipRocks].concat(tent() ? [sitInChair] : [])
        : b.who === 'kid' ? [wander, skipRocks, swim, parkour] : [wander, scareFrogs, chaseButterflies];
      const next = pick(list.filter(f => f !== b.last)); b.last = next;
      return next(b);
    }

    // ---------------------------------------------------------- after dark
    function* byTheFire(b) {
      const p = pit();
      if (p) {
        const s = SEATS[b.who], x = p.x + s.dx, y = p.y + s.dy;
        const there = yield* walk(b, x, y);
        if (there && Math.hypot(b.c.x - x, b.c.y - y) < 40) { b.c.x = x; b.c.y = y; b.c.dir = s.dir; b.atFire = true; }
      }
      b.pose = 'sit';                                      // no camp yet: just sit down where they are
      for (;;) yield;
    }
    function* toBed(b) {
      const t = tent();
      if (!t) { b.pose = 'sit'; for (;;) yield; }
      yield* walk(b, t.x, t.y + 10);
      b.pose = 'hidden';
      for (;;) yield;
    }

    // ---------------------------------------------------------- running the show
    function reset(who, delay) {
      brains[who] = { who, c: chars[who], pose: 'stand', z: 0, walked: 0, band: null, gen: null, delay: delay || 0, safe: null, last: null, atFire: false };
    }
    function settle(b) {                                   // drop whatever they were doing, back onto solid ground
      if (b.safe && !free(b.c.x, b.c.y)) { b.c.x = b.safe.x; b.c.y = b.safe.y; }
      b.z = 0; b.safe = null; b.atFire = false; b.pose = 'stand'; b.c.frame = 0;
    }
    function begin(b, now) {
      const t = tent(), was = b.pose;
      settle(b);
      if (was === 'hidden' && t) { b.c.x = t.x + { dad: -8, kid: 10, baby: 22 }[b.who]; b.c.y = t.y + 14; b.c.dir = 'down'; }
      b.band = now;
      // out of sight anyway: skip the walk and put them where they are headed
      const p = pit(), dest = now === 'night' ? t && { x: t.x, y: t.y + 10 } : now === 'evening' ? p && { x: p.x + SEATS[b.who].dx, y: p.y + SEATS[b.who].dy } : null;
      if (dest && !onScreen(b.c.x, b.c.y) && !onScreen(dest.x, dest.y)) { b.c.x = dest.x; b.c.y = dest.y; }
      b.gen = now === 'night' ? toBed(b) : now === 'evening' ? byTheFire(b) : null;
    }
    function update(dt, active) {
      time += dt;
      for (const who in brains) {
        const b = brains[who];
        if (who === active) continue;
        const now = band();
        if (b.delay > 0 && now === 'day') { b.delay -= dt; continue; }
        // camp pitched after they sat down for the night: get up and go to it
        const camped = !!tent();
        if (now !== b.band || (now !== 'day' && camped && !b.camped)) begin(b, now);
        b.camped = camped;
        if (!b.gen) b.gen = choose(b);
        if (b.gen.next(dt).done) { settle(b); b.gen = null; }
      }
      for (const s of stones) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.h += s.vh * dt; s.vh -= 190 * dt;
        if (s.h <= 0) {
          if (!wetAt(s.x, s.y)) { s.done = true; continue; }
          splash(s.x, s.y, 5); if (onScreen(s.x, s.y)) audio.sfx('plop');
          if (s.skips-- <= 0) s.done = true; else { s.h = 0; s.vh = 26 + s.skips * 4; s.vx *= 0.85; s.vy *= 0.85; }
        }
      }
      for (let i = stones.length - 1; i >= 0; i--) if (stones[i].done) stones.splice(i, 1);
      for (const r of rings) r.t += dt;
      while (rings.length && rings[0].t > 0.7) rings.shift();
    }
    // the character is about to be played: make them stand somewhere sensible. Returns true if this woke them.
    function takeOver(who) {
      const b = brains[who]; if (!b) return false;
      const woke = b.pose === 'hidden', t = tent();
      settle(b);
      if (woke && t) { b.c.x = t.x; b.c.y = t.y + 14; b.c.dir = 'down'; }
      delete brains[who];
      return woke;
    }
    // the toddler, for the butterflies to flee from while he chases them
    const chaser = () => { const b = brains.baby; return b && b.last === chaseButterflies && b.pose === 'walk' ? { x: b.c.x, y: b.c.y, moving: true } : null; };
    // anyone walking about who can startle a frog
    const movers = () => Object.values(brains).filter(b => b.pose === 'walk').map(b => b.c);

    // ---------------------------------------------------------- drawing
    const dot = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    function line(x0, y0, x1, y1, col) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1, 1, col);
    }
    function drawChair() {
      const p = pit(); if (!p || !tent()) return;
      const x = Math.round(p.x + CHAIR.dx - cam.x), y = Math.round(p.y + CHAIR.dy - cam.y);
      dot(x - 8, y - 1, 24, 3, 'rgba(0,0,0,0.2)');
      line(x + 9, y - 6, x + 14, y - 24, '#3b2a1a'); dot(x + 9, y - 23, 6, 10, '#2f6b52'); dot(x + 9, y - 23, 6, 2, '#47906d');      // back
      line(x - 5, y, x + 9, y - 8, '#3b2a1a'); line(x + 9, y, x - 5, y - 8, '#5a3f27');                                           // crossed legs
      dot(x - 7, y - 9, 18, 3, '#2f6b52'); dot(x - 7, y - 9, 18, 1, '#47906d');                                                   // seat
    }
    function drawStump(who) {
      const p = pit(); if (!p) return;
      const s = SEATS[who], { w, h } = STUMP[who], x = Math.round(p.x + s.dx - cam.x) - w / 2, y = Math.round(p.y + s.dy - cam.y);
      dot(x - 1, y - 1, w + 2, 3, 'rgba(0,0,0,0.2)');
      dot(x, y - h, w, h + 1, '#4a3120'); dot(x + 1, y - h, w - 2, h, '#6b4a2e'); dot(x + 2, y - h + 1, 2, h - 1, '#57391f'); dot(x + w - 4, y - h + 2, 1, h - 2, '#57391f');   // bark
      dot(x, y - h - 2, w, 3, '#c99a62'); dot(x + 1, y - h - 3, w - 2, 1, '#c99a62'); dot(x + 3, y - h - 2, w - 6, 2, '#a97c49');   // cut top
    }
    // a stick from the hand to the embers
    function drawStick(b) {
      const p = pit(); if (!p || p.type !== 'campfire' || !b.atFire) return;
      const c = b.c, side = c.dir === 'left' ? -1 : c.dir === 'right' ? 1 : 0, hand = { dad: 14, kid: 11, baby: 6 }[b.who];
      const poke = Math.sin(time * 3 + hand) > 0.3 ? Math.round(Math.sin(time * 9) * 1.5) : 0;
      const hx = c.x + side * 6 + (side ? 0 : 4), hy = c.y - hand, tx = p.x - side * 5 + poke, ty = p.y - 7 + (side ? poke : -5 + poke);
      line(hx - cam.x, hy - cam.y, tx - cam.x, ty - cam.y, '#4a3018'); dot(tx - cam.x - 1, ty - cam.y - 1, 2, 2, '#f58c3c');
      if (poke && Math.random() < 0.06) o.spark(tx, ty);
    }
    function draw(who) {
      const b = brains[who], c = chars[who], px = Math.round(c.x - cam.x), py = Math.round(c.y - cam.y);
      const sheet = sheets[who], pose = b ? b.pose : 'stand';
      if (pose === 'sit' || pose === 'chair') {
        const s = SIT[who], high = pose === 'chair' || (b.atFire && !!tent());
        ctx.drawImage(sitImg, ROW[c.dir] * s.w, high ? s.hy : s.y, s.w, s.h, px - s.w / 2, py - s.foot, s.w, s.h);
        if (pose === 'sit') drawStick(b);
        return;
      }
      const frame = pose === 'walk' ? c.frame || 0 : 0;
      // the toddler wears his laughing face when he is up to something
      const happy = who === 'baby' && b && (b.last === chaseButterflies || b.last === scareFrogs) && b.band === 'day' ? 4 : 0;
      if (pose === 'swim') {                               // chest deep: only his top half shows
        const bob = Math.floor(time * 3) % 2, waist = 31;
        ctx.drawImage(sheet.img, 0, ROW[c.dir] * sheet.h, sheet.w, waist, px - sheet.w / 2, py - waist + 3 + bob, sheet.w, waist);
        dot(px - 8, py + 3 + bob, 16, 1, '#dff1f5'); dot(px - 10, py + 4, 6, 1, '#a9d4e0'); dot(px + 4, py + 4, 6, 1, '#a9d4e0');
        return;
      }
      const z = b ? Math.round(b.z) : 0;
      ctx.drawImage(sheet.img, frame * sheet.w, (ROW[c.dir] + happy) * sheet.h, sheet.w, sheet.h, px - sheet.w / 2, py - sheet.foot - z, sheet.w, sheet.h);
    }
    // things to sort in with the trees
    function drawables(active) {
      const list = [];
      if (pit() && tent()) {
        list.push({ type: '_chair', y: pit().y + CHAIR.dy - 1 });
        for (const who in SEATS) list.push({ type: '_stump', who, y: pit().y + SEATS[who].dy - 1 });
      }
      for (const who of ['dad', 'baby', 'kid']) {
        if (who === active || !chars[who] || (brains[who] && brains[who].pose === 'hidden')) continue;
        list.push({ type: '_other', who, y: chars[who].y });
      }
      return list;
    }
    function drawWater() {                                 // rings and skipping stones lie on top of the pond
      ctx.lineWidth = 1;
      for (const r of rings) {
        const u = r.t / 0.7;
        ctx.strokeStyle = `rgba(225,245,250,${0.7 * (1 - u)})`;
        ctx.beginPath(); ctx.ellipse(Math.round(r.x - cam.x) + 0.5, Math.round(r.y - cam.y) + 0.5, 2 + r.r * u, 1 + r.r * u * 0.45, 0, 0, 7); ctx.stroke();
      }
      for (const s of stones) dot(s.x - cam.x - 1, s.y - cam.y - s.h - 1, 3, 2, '#8d939b');
    }

    return { reset, update, takeOver, chaser, movers, draw, drawChair, drawStump, drawables, drawWater, brains };
  };
})();
