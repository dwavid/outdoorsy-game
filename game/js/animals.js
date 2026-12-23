// Animal sprites (built by art/animals/gen_animals.py). Shared by the meadow wildlife and the hunting view.
(function () {
  'use strict';
  const img = new Image();
  img.src = 'assets/animals.png';
  const FOUR = ['stand', 'walk1', 'walk2', 'look', 'graze'], SMALL = ['sit', 'run1', 'run2', 'look', 'graze'];
  // Draw one frame with its feet at (x, y). Sprites face right; dir < 0 mirrors them.
  window.drawAnimalSprite = function (ctx, name, frame, x, y, dir, scale) {
    const m = window.ANIMAL_META[name], s = scale || 1;
    const i = Math.max(0, (FOUR.indexOf(frame) >= 0 ? FOUR : SMALL).indexOf(frame));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    if (dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, i * m.w, m.y, m.w, m.h, Math.round(-m.ax * s), Math.round(-m.h * s), Math.round(m.w * s), Math.round(m.h * s));
    ctx.restore();
  };
})();
