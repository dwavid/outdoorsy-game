// Foraging: wild berries and mushrooms modelled on real species, some edible and some toxic (you only find out by tasting), plus the journal.
(function () {
  'use strict';
  const PAL = {
    k: '#1c1a22', g: '#2a7d30', G: '#8fbe42', d: '#0c3a1c', w: '#f6f2e6', c: '#d8cbb0', t: '#a89878',
    r: '#d6303a', R: '#8e1c2c', p: '#e0607a', u: '#5366b8', U: '#2f3a78', l: '#9fb0e8', v: '#4a1f52', V: '#8a4f9a',
    m: '#b02a66', y: '#f5b32a', Y: '#c9801a', o: '#e8701c', O: '#a8440e', b: '#9a5c2c', B: '#6a3a1a', e: '#aab060', E: '#7c8442',
  };
  // each sprite is bottom-centred on its patch
  const SPECIES = [
    { id: 'blueberry', kind: 'berry', n: 'Wild blueberry', edible: true, look: 'dusty blue berries',
      clue: 'Low shrub. A pale dusty bloom on each berry and a tiny crown on the tip.',
      art: ['....GG..GG....', '..GGlgGGggG...', '.GguugGGlugG..', '.gGUUlugguUgG.', 'gGgglUUgGGggg.', '.dgGuugguugd..', '..dgUUgdUUd...', '...ddgddgd....', '......dd......'] },
    { id: 'raspberry', kind: 'berry', n: 'Red raspberry', edible: true, look: 'bumpy red berries',
      clue: 'Prickly canes. Each berry pulls off its core and leaves a hollow cup.',
      art: ['...GG....GG...', '..GggGrpGggG..', '.GgrprgrrrgGG.', '.gGrrrdgrRgrp.', 'gGgdRdGGgdrrrg', '.dgGggrpgGRrd.', '..ddgrrrgggd..', '...d.dRdd.d...', '......dd......'] },
    { id: 'blackberry', kind: 'berry', n: 'Blackberry', edible: true, look: 'bumpy black berries',
      clue: 'Thorny canes. The white core stays inside the berry when picked.',
      art: ['...GG....GG...', '..GggGkVGggG..', '.GgkVkgkkkgGG.', '.gGkkkdgkvgkV.', 'gGgdvdGGgdkkkg', '.dgGggkVgGvkd.', '..ddgkkkgggd..', '...d.dvdd.d...', '......dd......'] },
    { id: 'strawberry', kind: 'berry', n: 'Wild strawberry', edible: true, look: 'tiny red berries near the ground',
      clue: 'Very low plant, leaves in threes. Small red fruit dotted with seeds.',
      art: ['..GG.....GG...', '.GgGG.w.GGgG..', '..ggG.y.Gggg..', '.r.dggGggd.r..', 'ryr.ddgdd.ryr.', '.r...ryr...r..', '......r.......'] },
    { id: 'pokeweed', kind: 'berry', n: 'Pokeweed', edible: false, look: 'drooping dark purple berries',
      clue: 'Tall plant with magenta stems. Berries hang in long drooping strings.',
      art: ['..GG...m...GG.', '.GggG..m..GggG', '..ggmmmmmmmgg.', '....m..m..m...', '...vVv.m.vVv..', '...vvv.m.vvv..', '...vVv.m.vVv..', '....vv.m..vv..', '....v..m..v...', '......dmd.....'] },
    { id: 'nightshade', kind: 'berry', n: 'Bittersweet nightshade', edible: false, look: 'glossy red egg-shaped berries',
      clue: 'Sprawling vine with purple star flowers and drooping egg-shaped red berries.',
      art: ['..GG...V......', '.GggG.VyV.GG..', '..gg...V.GggG.', '...dddddddgg..', '..d..d...d....', '.wr..wr..wr...', '.rr..rr..rr...', '.RR..RR..RR...', '......dd......'] },
    { id: 'baneberry', kind: 'berry', n: "White baneberry (doll's eyes)", edible: false, look: 'white berries with black dots',
      clue: 'White "eyes" with a black dot, each on a thick red stalk.',
      art: ['....ww.ww.....', '....wk.wk.....', '.ww..r.r..ww..', '.wk..rrr..wk..', '..rrr.r.rrr...', '.GG..rrr...GG.', 'GggGG.r..GGggG', '.ggggGdGGgggg.', '...dd.d..dd...'] },
    { id: 'chanterelle', kind: 'mushroom', n: 'Golden chanterelle', edible: true, look: 'egg-yolk yellow funnel',
      clue: 'Wavy funnel, blunt ridges running down the stem. Grows from soil, smells of apricot.',
      art: ['.yy...yyy.', 'yyyyyyyyyy', '.YyYyYyYY.', '..YyYyYy..', '...yYyY...', '....yY....', '....yY....'] },
    { id: 'bolete', kind: 'mushroom', n: 'King bolete (porcini)', edible: true, look: 'brown bun on a fat stem',
      clue: 'Sponge-like pores under the cap instead of gills. Thick pale stem.',
      art: ['...bbbbb...', '.bbbbbbbBB.', 'bbbbbbbBBBB', '.ttttttttt.', '...wwwcc...', '..wwwwccc..', '..wwwwccc..', '...wwccc...'] },
    { id: 'puffball', kind: 'mushroom', n: 'Giant puffball', edible: true, look: 'smooth white ball',
      clue: 'No cap or stem. Solid plain white all the way through when cut.',
      art: ['...wwwww...', '.wwwwwwwcc.', 'wwwwwwwwccc', 'wwwwwwwcccc', 'wwwwwwccctt', '.wwccccctt.', '...ttttt...'] },
    { id: 'flyagaric', kind: 'mushroom', n: 'Fly agaric', edible: false, look: 'red cap with white spots',
      clue: 'Red cap with white warts, white gills, a ring and a bulb at the base.',
      art: ['...rrrrr...', '.rrwrrrwrR.', 'rwrrrwrrrRR', 'rrrwrrrrwRR', '.ccccccccc.', '....wwc....', '...wwwcc...', '....wwc....', '...wwwcc...'] },
    { id: 'deathcap', kind: 'mushroom', n: 'Death cap', edible: false, look: 'pale olive-green cap',
      clue: 'Olive cap, white gills, a ring, and a cup around the base.',
      art: ['...eeeee...', '.eeeeeeeEE.', 'eeeeeeeEEEE', '.wwwwwwwww.', '....wwc....', '...ccccc...', '....wwc....', '..w.wwc.c..', '..wwwwccc..'] },
    { id: 'jackolantern', kind: 'mushroom', n: "Jack-o'-lantern", edible: false, look: 'bright orange cluster',
      clue: 'Chanterelle look-alike. Sharp, true gills and clumps growing from wood.',
      art: ['..ooo......', 'ooooooo.oo.', '.OoOoOooooo', '..OoOooOoO.', '...oO.oOoO.', '....oOOo...', '...BoOOBB..', '..BBBBBBBB.'] },
  ];
  const BY_ID = {};
  for (const s of SPECIES) BY_ID[s.id] = s;

  // a dark rim in each neighbour's own colour (heavier underneath), so plants read like the trees do
  function rim(ctx, art, x, y) {
    const at = (i, j) => PAL[(art[j] || '')[i]];
    for (let j = -1; j <= art.length; j++) for (let i = -1; i <= art[0].length; i++) {
      if (at(i, j)) continue;
      const c = at(i, j - 1) || at(i - 1, j) || at(i + 1, j) || at(i, j + 1);
      if (!c) continue;
      const k = at(i, j - 1) ? 0.28 : 0.45;
      ctx.fillStyle = `rgb(${[1, 3, 5].map(n => Math.round(parseInt(c.slice(n, n + 2), 16) * k)).join(',')})`;
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  }

  function paint(ctx, art, x, y) {
    rim(ctx, art, x, y);
    for (let j = 0; j < art.length; j++) for (let i = 0; i < art[j].length; i++) {
      const c = PAL[art[j][i]]; if (c) { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, 1, 1); }
    }
  }

  window.createForaging = function ({ world, T }) {
    // the old generic mushrooms and berry bushes were scenery only; take them out so everything that looks edible can be foraged
    for (let i = world.flats.length - 1; i >= 0; i--) if (world.flats[i].type === 'mushroom') world.flats.splice(i, 1);
    for (const o of world.objects) if (o.type === 'bush_berry') o.type = 'bush';

    // seeded scatter: mushrooms near trees and dead wood, berries on open grass
    let a = 424242;
    const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const wooded = (x, y) => world.objects.some(o => /^(oak|pine|dead|lean|log|stump)/.test(o.type) && Math.hypot(o.x - x, o.y - y) < 48);
    const patches = [];
    for (const s of SPECIES) {
      const count = s.id === 'deathcap' || s.id === 'baneberry' ? 4 : 6;
      for (let n = 0; n < count; n++) for (let tries = 0; tries < 600; tries++) {
        const x = Math.floor((3 + rnd() * (world.W - 6)) * T), y = Math.floor((3 + rnd() * (world.H - 6)) * T);
        if (world.at(Math.floor(x / T), Math.floor(y / T)) !== 0 || world.blocked(x - 7, y - 6, 14, 8)) continue;
        if (s.kind === 'mushroom' && !wooded(x, y)) continue;
        if (Math.hypot(x - world.meadow.x, y - world.meadow.y) < world.meadow.r + 30) continue;      // the baby swings his net there
        if (Math.hypot(x - world.spawn.x, y - world.spawn.y) < 60 || patches.some(p => Math.hypot(p.x - x, p.y - y) < 44)) continue;
        patches.push({ s, x, y, back: 0 }); break;
      }
    }

    let log = {};
    try { log = JSON.parse(localStorage.getItem('outdoorsy-forage') || '{}') || {}; } catch (e) { log = {}; }
    const save = () => { try { localStorage.setItem('outdoorsy-forage', JSON.stringify(log)); } catch (e) { /* private mode */ } };
    const entry = id => log[id] || (log[id] = { eaten: 0 });
    const REGROW = 600;                                      // seconds: one game day
    let now = 0;

    const icons = {};
    function icon(s) {
      if (!icons[s.id]) {
        const c = document.createElement('canvas'); c.width = 16; c.height = 12;
        paint(c.getContext('2d'), s.art, Math.floor((16 - s.art[0].length) / 2), 11 - s.art.length);
        icons[s.id] = c.toDataURL();
      }
      return icons[s.id];
    }

    return {
      patches,
      update(dt) { now += dt; },
      regrow() { for (const p of patches) p.back = 0; },
      ripe: p => now >= p.back,
      near(px, py) {
        let best = null, bd = 22;
        for (const p of patches) { if (now < p.back) continue; const d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = p; } }
        return best;
      },
      known: id => !!log[id],
      // null until someone has eaten one: the game never says what is safe before that
      verdict: id => log[id] && log[id].eaten ? (BY_ID[id].edible ? 'edible' : 'toxic') : null,
      study(p) { const first = !log[p.s.id]; entry(p.s.id); save(); return first; },
      eat(p) { entry(p.s.id).eaten++; save(); p.back = now + REGROW; },
      draw(ctx, p, camX, camY) {
        const art = p.s.art, x = Math.round(p.x - camX) - Math.floor(art[0].length / 2), y = Math.round(p.y - camY) - art.length + 1;
        ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x + 1, y + art.length - 1, art[0].length - 2, 2);
        paint(ctx, art, x, y);
      },
      // one page of the journal: 'berry' or 'mushroom'
      journalHtml(kind, next) {
        const list = SPECIES.filter(s => s.kind === kind), found = list.filter(s => log[s.id]).length;
        const rows = list.map(s => !log[s.id]
          ? '<div class="forage dim"><span class="pic"></span><span>??? &middot; not found yet</span></div>'
          : `<div class="forage"><img class="pic" src="${icon(s)}" alt=""><span><b>${s.n}</b> ${!log[s.id].eaten ? '<span class="dim">? not tasted</span>' : s.edible ? '<span class="yes">✓ edible</span>' : '<span class="no">✗ toxic</span>'}<br><span class="note">${s.clue}</span></span></div>`);
        return `<h3>Foraging journal: ${kind === 'berry' ? 'berries' : 'mushrooms'} (${found}/${list.length})</h3>${rows.join('')}` +
          `<div class="foot">Press F ${next}<br>Game only: never eat anything wild on the strength of this journal.</div>`;
      },
    };
  };
})();
