// Day/night clock and weather (clear, cloudy, drizzle, rain), plus the lighting and weather overlays.
(function () {
  'use strict';
  const DAY_SECONDS = 600;                 // real seconds for one 24-hour day
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TARGET = { clear: [0, 0], cloudy: [0.75, 0], drizzle: [0.6, 0.35], rain: [1, 1] };   // cloud, rain
  const ODDS = { clear: 45, cloudy: 25, drizzle: 14, rain: 12 };          // through the day
  const MORNING = { clear: 50, cloudy: 22, drizzle: 18, rain: 10 };       // waking up to something new
  const NEW_MORNING = 0.5;                                                // chance the weather turned overnight

  function createEnv(ctx, W, H, onEvent) {
    const e = { hour: 7, kind: 'clear', cloud: 0.3, rain: 0, dl: 0.9, phase: 'dawn' };
    let weatherTimer = 100, wind = 0;
    const dark = document.createElement('canvas'); dark.width = W; dark.height = H;
    const dctx = dark.getContext('2d');
    const drops = Array.from({ length: 170 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 230 + Math.random() * 90 }));
    function pickWeather(odds) {
      const opts = Object.entries(odds).filter(o => o[0] !== e.kind);
      let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
      for (const o of opts) { if ((r -= o[1]) < 0) return o[0]; }
      return 'clear';
    }
    function setKind(k) {
      const was = e.kind; e.kind = k;
      const wet = w => w === 'rain' || w === 'drizzle';
      if (k === 'rain') onEvent(was === 'drizzle' ? 'rainMore' : 'rain');
      else if (k === 'drizzle') onEvent(was === 'rain' ? 'rainLess' : 'drizzle');
      else if (wet(was)) onEvent('rainStop');
    }
    function phaseOf() { return e.dl < 0.15 ? 'night' : e.dl < 0.92 ? (e.hour < 12 ? 'dawn' : 'dusk') : 'day'; }

    e.update = function (dt) {
      e.hour = (e.hour + dt * 24 / DAY_SECONDS) % 24;
      e.dl = sm(5, 7.5, e.hour) * (1 - sm(18, 20.5, e.hour));
      const ph = phaseOf();
      if (ph !== e.phase) { e.phase = ph; onEvent(ph); }
      weatherTimer -= dt; if (weatherTimer <= 0) { setKind(pickWeather(ODDS)); weatherTimer = rnd(70, 160); }
      const t = TARGET[e.kind], k = Math.min(1, dt * 0.35);
      e.cloud += (t[0] - e.cloud) * k; e.rain += (t[1] - e.rain) * k;
      wind += dt; e.night = 1 - e.dl;
      const fall = 0.55 + 0.45 * sm(0.35, 1, e.rain);           // drizzle drifts down, rain drives
      for (const d of drops) { d.y += d.v * fall * dt; d.x -= 36 * dt; if (d.y > H) { d.y -= H + 10; d.x = Math.random() * (W + 40); } if (d.x < -4) d.x += W + 8; }
    };
    e.setHour = h => { e.hour = h; e.update(0); };
    // change the weather at once, with no announcement (used while you are asleep)
    e.setWeather = k => { e.kind = k; [e.cloud, e.rain] = TARGET[k]; weatherTimer = rnd(70, 160); };
    // a night has passed: sometimes you wake to different weather. Returns true if it changed.
    e.overnight = () => {
      const turned = Math.random() < NEW_MORNING;
      e.setWeather(turned ? pickWeather(MORNING) : e.kind);
      return turned;
    };
    e.clockText = () => {
      const h = Math.floor(e.hour), m = Math.floor((e.hour - h) * 60 / 10) * 10, h12 = h % 12 === 0 ? 12 : h % 12;
      const icon = e.dl < 0.15 ? '☾' : e.rain > 0.15 ? '☂' : e.cloud > 0.5 ? '☁' : '☀';
      const name = e.rain > 0.65 ? 'Rain' : e.rain > 0.15 ? 'Drizzle' : e.cloud > 0.5 ? 'Cloudy' : 'Clear';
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
      const nightA = 0.66 * e.night, wxA = 0.22 * e.rain + 0.1 * e.cloud * e.dl;       // heavier weather, deeper shade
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
        // drizzle: a scattering of short, faint flecks. Rain: many long streaks.
        const heavy = sm(0.35, 1, e.rain), n = Math.floor(drops.length * Math.min(1, e.rain * 1.6));
        ctx.fillStyle = `rgba(206,224,246,${0.65 - 0.1 * heavy})`;
        for (let i = 0; i < n; i++) {
          const d = drops[i], x = Math.round(d.x), y = Math.round(d.y);
          if (heavy < 0.5) ctx.fillRect(x, y, 1, 2);
          else { ctx.fillRect(x, y, 1, 3); ctx.fillRect(x - 1, y + 3, 1, 2); }
        }
      }
    };
    return e;
  }
  window.createEnv = createEnv;
})();
