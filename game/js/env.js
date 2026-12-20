// Day/night clock and weather (clear, cloudy, rain), plus the lighting and weather overlays.
(function () {
  'use strict';
  const DAY_SECONDS = 600;                 // real seconds for one 24-hour day
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TARGET = { clear: [0, 0, 0], cloudy: [0.8, 0, 0], rain: [1, 1, 0] };   // cloud, rain

  function createEnv(ctx, W, H, onEvent) {
    const e = { hour: 7, kind: 'clear', cloud: 0.3, rain: 0, dl: 0.9, phase: 'dawn' };
    let weatherTimer = 100, wind = 0;
    const dark = document.createElement('canvas'); dark.width = W; dark.height = H;
    const dctx = dark.getContext('2d');
    const drops = Array.from({ length: 170 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 230 + Math.random() * 90 }));
    function pickWeather() {
      const opts = [['clear', 45], ['cloudy', 25], ['rain', 22]].filter(o => o[0] !== e.kind);
      let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
      for (const o of opts) { if ((r -= o[1]) < 0) return o[0]; }
      return 'clear';
    }
    function setKind(k) {
      const was = e.kind; e.kind = k;
      if (k === 'rain') onEvent('rain'); else if (was === 'rain') onEvent('rainStop');
    }
    function phaseOf() { return e.dl < 0.15 ? 'night' : e.dl < 0.92 ? (e.hour < 12 ? 'dawn' : 'dusk') : 'day'; }

    e.update = function (dt) {
      e.hour = (e.hour + dt * 24 / DAY_SECONDS) % 24;
      e.dl = sm(5, 7.5, e.hour) * (1 - sm(18, 20.5, e.hour));
      const ph = phaseOf();
      if (ph !== e.phase) { e.phase = ph; onEvent(ph); }
      weatherTimer -= dt; if (weatherTimer <= 0) { setKind(pickWeather()); weatherTimer = rnd(70, 160); }
      const t = TARGET[e.kind], k = Math.min(1, dt * 0.35);
      e.cloud += (t[0] - e.cloud) * k; e.rain += (t[1] - e.rain) * k;
      wind += dt; e.night = 1 - e.dl;
      for (const d of drops) { d.y += d.v * dt; d.x -= 36 * dt; if (d.y > H) { d.y -= H + 10; d.x = Math.random() * (W + 40); } if (d.x < -4) d.x += W + 8; }
    };
    e.setHour = h => { e.hour = h; e.update(0); };
    e.clockText = () => {
      const h = Math.floor(e.hour), m = Math.floor((e.hour - h) * 60 / 10) * 10, h12 = h % 12 === 0 ? 12 : h % 12;
      const icon = e.dl < 0.15 ? '☾' : e.rain > 0.5 ? '☂' : e.cloud > 0.5 ? '☁' : '☀';
      const name = e.rain > 0.5 ? 'Rain' : e.cloud > 0.5 ? 'Cloudy' : 'Clear';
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
    e.drawWeather = function () {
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
