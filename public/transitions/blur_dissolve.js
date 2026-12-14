import { drawBlurred, scratch } from '../engine/canvas.js';
export default function blurDissolve(ctx, a, b, p, w, h) {
  const mix = scratch('dissolve', w / 2, h / 2);
  mix.ctx.drawImage(a, 0, 0, mix.canvas.width, mix.canvas.height);
  mix.ctx.globalAlpha = p;
  mix.ctx.drawImage(b, 0, 0, mix.canvas.width, mix.canvas.height);
  mix.ctx.globalAlpha = 1;
  drawBlurred(ctx, mix.canvas, w, h, Math.sin(Math.PI * p));
}
