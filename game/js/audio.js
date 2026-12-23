// Synthesised sound: ambient layers (wind, water, rain, fire, birds, crickets, frogs) and one-shot effects.
// Everything is generated with the Web Audio API, so there are no audio files to load.
// The AudioContext can only start after a key press / click, so call GameAudio.init() from an input handler.
(function () {
  'use strict';
  let ac = null, master = null, noiseBuf = null, muted = false, clock = 0;
  const layers = {};
  const next = { bird: 2, cricket: 0, crackle: 0, frog: 3, drop: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);

  function noiseLayer(type, freq, q) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = ac.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start(0, Math.random());
    return { g, f };
  }
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    layers.wind = noiseLayer('lowpass', 420, 0.5);
    layers.water = noiseLayer('bandpass', 750, 0.5);
    layers.rain = noiseLayer('bandpass', 1800, 0.5);
    layers.fire = noiseLayer('lowpass', 220, 0.5);
  }
  function tone(f0, f1, dur, type, vol, delay) {
    if (!ac) return; const t = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function burst(dur, type, freq, vol, delay, q) {
    if (!ac) return; const t = ac.currentTime + (delay || 0);
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.8;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  function chirps() {
    const n = 2 + Math.floor(Math.random() * 4), base = rnd(2400, 4200);
    for (let i = 0; i < n; i++) tone(base, base * rnd(1.15, 1.5), 0.07, 'sine', 0.05, i * 0.11);
  }
  function cricket() { const f = rnd(4100, 4700); for (let i = 0; i < 3; i++) tone(f, f, 0.04, 'square', 0.012, i * 0.07); }

  const SFX = {
    splash() { burst(0.28, 'bandpass', 1300, 0.32, 0, 0.7); burst(0.12, 'highpass', 3200, 0.14, 0.02); },
    skip() { burst(0.035, 'bandpass', 3400, 0.11, 0, 1.4); burst(0.05, 'highpass', 5000, 0.035, 0.008); },
    plop() { tone(520, 170, 0.13, 'sine', 0.3); },
    cast() { burst(0.28, 'bandpass', 2200, 0.16, 0, 1.2); },
    nibble() { tone(620, 420, 0.05, 'sine', 0.1); },
    bite() { tone(880, 880, 0.08, 'square', 0.1); tone(1320, 1320, 0.13, 'square', 0.1, 0.09); },
    reel() { burst(0.03, 'highpass', 3200, 0.16); },
    catch() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.17, i * 0.09)); },
    rare() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.24, 'triangle', 0.17, i * 0.08)); },
    boot() { tone(210, 90, 0.4, 'sawtooth', 0.14); },
    lost() { tone(420, 150, 0.45, 'triangle', 0.18); },
    chop() { burst(0.09, 'lowpass', 950, 0.5); tone(150, 70, 0.12, 'square', 0.13); },
    fire() { burst(0.8, 'bandpass', 520, 0.4, 0, 0.6); tone(180, 360, 0.5, 'triangle', 0.1); },
    sizzle() { burst(1.3, 'highpass', 4200, 0.09); },
    eat() { burst(0.06, 'lowpass', 1400, 0.3); burst(0.06, 'lowpass', 1400, 0.3, 0.18); },
    puke() { tone(190, 70, 0.5, 'sawtooth', 0.12); burst(0.35, 'lowpass', 700, 0.3, 0.3); },
    croak() { tone(150, 95, 0.12, 'sawtooth', 0.09); tone(160, 100, 0.12, 'sawtooth', 0.09, 0.16); },
    hiss() { burst(0.5, 'highpass', 5200, 0.22); },
    squeak() { tone(1800, 2600, 0.06, 'sine', 0.06); },
    flap() { burst(0.15, 'bandpass', 900, 0.12, 0, 1.5); },
    swish() { burst(0.2, 'bandpass', 1900, 0.13, 0, 1.0); },
    twinkle() { [1047, 1319, 1760].forEach((f, i) => tone(f, f, 0.14, 'sine', 0.12, i * 0.07)); },
    tick() { tone(900, 700, 0.04, 'square', 0.06); },
    pull() { tone(190, 110, 0.28, 'sawtooth', 0.15); burst(0.2, 'bandpass', 700, 0.2, 0, 1.5); },
    strain(a) { a = a || 0; tone(320 + 520 * a, 360 + 600 * a, 0.1, 'sawtooth', 0.1); },
    snap() { burst(0.12, 'highpass', 3500, 0.4); tone(1100, 180, 0.3, 'triangle', 0.18); },
    dig() { burst(0.14, 'lowpass', 650, 0.4); },
    twang() { tone(240, 90, 0.28, 'triangle', 0.2); burst(0.12, 'bandpass', 1800, 0.16); tone(1400, 900, 0.1, 'sine', 0.05, 0.05); },
    sling() { burst(0.14, 'bandpass', 1300, 0.16); tone(500, 1000, 0.09, 'sine', 0.06); },
    thunk() { burst(0.08, 'lowpass', 520, 0.4); tone(120, 60, 0.12, 'sine', 0.2); },
    hit() { burst(0.1, 'lowpass', 900, 0.45); tone(320, 110, 0.2, 'square', 0.1); },
    grunt() { tone(95, 55, 0.45, 'sawtooth', 0.2); tone(120, 60, 0.3, 'sawtooth', 0.12, 0.18); },
    stack() { burst(0.07, 'lowpass', 800, 0.4); burst(0.07, 'lowpass', 700, 0.35, 0.12); tone(130, 80, 0.1, 'square', 0.08, 0.12); },
  };
  function sfx(name, arg) { if (ac && SFX[name]) SFX[name](arg); }

  // s: { day, night, rain, cloud, nearWater, nearFire } all 0..1
  function update(dt, s) {
    if (!ac) return; clock += dt; const t = ac.currentTime;
    const set = (l, v) => l.g.gain.setTargetAtTime(v, t, 0.6);
    set(layers.wind, 0.03 + 0.01 * (s.rain + s.cloud) + 0.012 * Math.sin(clock * 0.37));
    layers.wind.f.frequency.setTargetAtTime(380 + 140 * Math.sin(clock * 0.23) + 200 * s.rain, t, 0.3);
    set(layers.water, 0.05 * s.nearWater);
    set(layers.rain, 0.03 * Math.pow(s.rain, 1.4));          // only a soft hush: the separate drops are what say "rain"
    if (s.rain > 0.1 && clock > next.drop) { burst(0.018, 'bandpass', rnd(1400, 3800), rnd(0.02, 0.05), 0, 3); next.drop = clock + rnd(0.04, 0.16) / s.rain; }
    set(layers.fire, 0.05 * s.nearFire);
    if (s.day > 0.5 && s.rain < 0.5 && clock > next.bird) { chirps(); next.bird = clock + rnd(2.5, 9); }
    if (s.night > 0.5 && s.rain < 0.4 && clock > next.cricket) { cricket(); next.cricket = clock + rnd(0.3, 0.9); }
    if (s.nearFire > 0.05 && clock > next.crackle) { burst(0.03, 'highpass', 2600, 0.12 * s.nearFire); next.crackle = clock + rnd(0.05, 0.45); }
    if (s.night > 0.4 && s.nearWater > 0.3 && clock > next.frog) { SFX.croak(); next.frog = clock + rnd(3, 8); }
  }
  function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }

  window.GameAudio = { init, sfx, update, toggleMute, get muted() { return muted; } };
})();
