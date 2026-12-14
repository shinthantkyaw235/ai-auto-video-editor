import { scratch, rand } from '../engine/canvas.js';

// RGB split + displaced slices, done at half resolution to stay fast.
export function rgbSplit(ctx, source, w, h, shift, seed) {
  const hw = w >> 1, hh = h >> 1;
  const src = scratch('glitchSrc', hw, hh);
  src.ctx.drawImage(source, 0, 0, hw, hh);
  const out = scratch('glitchOut', hw, hh);
  out.ctx.globalCompositeOperation = 'source-over';
  out.ctx.fillStyle = '#000';
  out.ctx.fillRect(0, 0, hw, hh);
  for (const [color, dx] of [['#f00', -shift / 2], ['#0f0', 0], ['#00f', shift / 2]]) {
    const ch = scratch('glitchCh', hw, hh);
    ch.ctx.globalCompositeOperation = 'source-over';
    ch.ctx.drawImage(src.canvas, 0, 0);
    ch.ctx.globalCompositeOperation = 'multiply';
    ch.ctx.fillStyle = color;
    ch.ctx.fillRect(0, 0, hw, hh);
    out.ctx.globalCompositeOperation = 'lighter';
    out.ctx.drawImage(ch.canvas, dx, 0);
  }
  ctx.drawImage(out.canvas, 0, 0, w, h);
  for (let n = 0; n < 4; n++) {
    const y = Math.floor(rand(seed * 7 + n) * hh * 0.9);
    const sh = Math.ceil(hh * (0.01 + rand(seed + n * 3) * 0.05));
    const dx = (rand(seed * 3 + n) - 0.5) * shift * 8;
    ctx.drawImage(out.canvas, 0, y, hw, sh, dx, y * 2, w, sh * 2);
  }
}

export default {
  id: 'glitch', label: 'Glitch / RGB split',
  post(ctx, p, i) {
    if (rand(Math.floor(i.frame / 2)) < 0.25) return;
    rgbSplit(ctx, i.canvas, i.w, i.h, (0.01 + 0.03 * i.strength) * i.w, Math.floor(i.frame / 2));
  },
};
