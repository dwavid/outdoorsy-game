// Day/night clock and weather (clear, cloudy, rain, fog), plus the lighting and weather overlays.
(function () {
  'use strict';
  const DAY_SECONDS = 600;                 // real seconds for one 24-hour day
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TARGET = { clear: [0, 0, 0], cloudy: [0.8, 0, 0], rain: [1, 1, 0], fog: [0.3, 0, 1] };   // cloud, rain, fog

  function createEnv(ctx, W, H, onEvent) {
    const e = { hour: 7, kind: 'fog', cloud: 0.3, rain: 0, fog: 1, dl: 0.9, phase: 'dawn' };
    let weatherTimer = 100, wind = 0;
    const dark = document.createElement('canvas'); dark.width = W; dark.height = H;
    const dctx = dark.getContext('2d');
    const drops = Array.from({ length: 170 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 230 + Math.random() * 90 }));
    // Morning fog: big drifting patches in world space, thicker and more constant near water.
    // Rendered as hard-edged, flat-colour blocks (CELL game px each, 3 opacity bands) to match the pixel art.
    const CELL = 6, LW = Math.ceil(W / CELL) + 1, LH = Math.ceil(H / CELL) + 1;
    const fogCv = document.createElement('canvas'); fogCv.width = LW; fogCv.height = LH;
    const fctx = fogCv.getContext('2d'), fimg = fctx.createImageData(LW, LH);
    let wet = null, WW = 0, WH = 0, TS = 32, fogT = 0;
    e.setWorld = function (world) {            // wet[] = 0..1 closeness to water, per tile
      WW = world.W; WH = world.H; TS = world.T; wet = new Float32Array(WW * WH);
      const water = []; for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) if (world.ground[y * WW + x] === 1) water.push(x, y);
      const R = 9;
      for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
        let d = R;
        for (let i = 0; i < water.length; i += 2) { const dx = water[i] - x, dy = water[i + 1] - y; if (Math.abs(dx) < R && Math.abs(dy) < R) d = Math.min(d, Math.hypot(dx, dy)); }
        wet[y * WW + x] = 1 - d / R;
      }
    };
    const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
    const vnoise = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
    };
    const wetAt = (wx, wy) => {
      if (!wet) return 0;
      const gx = Math.max(0, Math.min(WW - 1.001, wx / TS - 0.5)), gy = Math.max(0, Math.min(WH - 1.001, wy / TS - 0.5));
      const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, i = y0 * WW + x0;
      return (wet[i] * (1 - fx) + wet[i + 1] * fx) * (1 - fy) + (wet[i + WW] * (1 - fx) + wet[i + WW + 1] * fx) * fy;
    };

    function pickWeather() {
      const morning = e.hour > 4.5 && e.hour < 10.5;
      const opts = [['clear', 45], ['cloudy', 25], ['rain', 22], ['fog', morning ? 30 : 0]].filter(o => o[0] !== e.kind);
      let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
      for (const o of opts) { if ((r -= o[1]) < 0) return o[0]; }
      return 'clear';
    }
    function setKind(k) {
      const was = e.kind; e.kind = k;
      if (k === 'rain') onEvent('rain'); else if (was === 'rain') onEvent('rainStop');
      if (k === 'fog') onEvent('fog');
    }
    function phaseOf() { return e.dl < 0.15 ? 'night' : e.dl < 0.92 ? (e.hour < 12 ? 'dawn' : 'dusk') : 'day'; }

    e.update = function (dt) {
      e.hour = (e.hour + dt * 24 / DAY_SECONDS) % 24;
      e.dl = sm(5, 7.5, e.hour) * (1 - sm(18, 20.5, e.hour));
      const ph = phaseOf();
      if (ph !== e.phase) { e.phase = ph; onEvent(ph); }
      weatherTimer -= dt; if (weatherTimer <= 0) { setKind(pickWeather()); weatherTimer = rnd(70, 160); }
      const t = TARGET[e.kind], k = Math.min(1, dt * 0.35);
      e.cloud += (t[0] - e.cloud) * k; e.rain += (t[1] - e.rain) * k; e.fog += (t[2] - e.fog) * k;
      wind += dt; e.night = 1 - e.dl;
      for (const d of drops) { d.y += d.v * dt; d.x -= 36 * dt; if (d.y > H) { d.y -= H + 10; d.x = Math.random() * (W + 40); } if (d.x < -4) d.x += W + 8; }
    };
    e.setHour = h => { e.hour = h; e.update(0); };
    e.clockText = () => {
      const h = Math.floor(e.hour), m = Math.floor((e.hour - h) * 60 / 10) * 10, h12 = h % 12 === 0 ? 12 : h % 12;
      const icon = e.dl < 0.15 ? '☾' : e.rain > 0.5 ? '☂' : e.fog > 0.5 ? '≋' : e.cloud > 0.5 ? '☁' : '☀';
      const name = e.rain > 0.5 ? 'Rain' : e.fog > 0.5 ? 'Fog' : e.cloud > 0.5 ? 'Cloudy' : 'Clear';
      return `${icon} ${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} · ${name}`;
    };
    // fish bite sooner at dawn and dusk and in the rain, and sulk in the midday sun
    e.biteMul = () => (e.phase === 'dawn' || e.phase === 'dusk' ? 0.6 : e.phase === 'night' ? 0.9 : 1.15) * (1 - 0.3 * e.rain);

    // lights: [{x, y, r, a}] in screen space. Night, storms and dusk tint the scene; lights punch holes in the darkness.
    e.drawLighting = function (lights) {
      const tw = 4 * e.dl * (1 - e.dl);                       // twilight strength
      if (tw > 0.02) {
        ctx.globalAlpha = 0.17 * tw; ctx.fillStyle = e.hour < 12 ? '#ff9a8a' : '#ff7a2e'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      }
      const nightA = 0.66 * e.night, wxA = 0.2 * e.rain + 0.09 * e.cloud * e.dl;
      if (nightA < 0.01 && wxA < 0.01) return;
      dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, W, H);
      dctx.fillStyle = `rgba(8,14,46,${nightA})`; dctx.fillRect(0, 0, W, H);
      dctx.fillStyle = `rgba(28,38,58,${wxA})`; dctx.fillRect(0, 0, W, H);
      dctx.globalCompositeOperation = 'destination-out';
      for (const l of lights) {
        const g = dctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
        g.addColorStop(0, `rgba(0,0,0,${l.a})`); g.addColorStop(0.6, `rgba(0,0,0,${l.a * 0.45})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = g; dctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      }
      ctx.drawImage(dark, 0, 0);
    };
    e.drawWeather = function (cam) {
      if (e.fog > 0.02 && cam) {
        fogT += 1 / 60;
        const dx = Math.floor(fogT * 6), dy = Math.floor(fogT * 2);   // slow drift on the wind
        const d = fimg.data, SC = 1 / 380;                       // patches roughly 400+ px across
        const ox = ((cam.x % CELL) + CELL) % CELL, oy = ((cam.y % CELL) + CELL) % CELL, bx = cam.x - ox, by = cam.y - oy;   // blocks stay locked to the world
        const BANDS = [0.24, 0.42, 0.60];                        // flat opacity levels
        for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
          const wx = bx + i * CELL, wy = by + j * CELL, w = wetAt(wx, wy);
          const n = vnoise((wx - dx) * SC, (wy - dy) * SC) * 0.7 + vnoise((wx + dx * 0.6) * SC * 2.6 + 40, (wy - dy) * SC * 2.6) * 0.3;
          const t = 0.60 - 0.22 * w;                              // wetter ground = lower threshold = more fog
          const k = (n - t) / 0.24, o = (j * LW + i) * 4;
          const lvl = k < 0 ? 0 : k < 0.35 ? 1 : k < 0.7 ? 2 : 3;
          d[o] = 226; d[o + 1] = 233; d[o + 2] = 236; d[o + 3] = lvl ? BANDS[lvl - 1] * e.fog * 255 : 0;
        }
        fctx.putImageData(fimg, 0, 0);
        const sm0 = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fogCv, 0, 0, LW, LH, -ox, -oy, LW * CELL, LH * CELL);
        ctx.imageSmoothingEnabled = sm0;
      }
      if (e.rain > 0.03) {
        const n = Math.floor(drops.length * e.rain);
        ctx.fillStyle = `rgba(196,216,240,${0.55 * Math.min(1, e.rain + 0.2)})`;
        for (let i = 0; i < n; i++) { const d = drops[i], x = Math.round(d.x), y = Math.round(d.y); ctx.fillRect(x, y, 1, 3); ctx.fillRect(x - 1, y + 3, 1, 2); }
      }
    };
    return e;
  }
  window.createEnv = createEnv;
})();
