import { scratch, fill } from '../engine/canvas.js';
// Background for sources that are not 9:16 (global.bgBlurFill): tiny cover draw, scaled up.
export function blurFill(ctx, frame, w, h) {
  const a = scratch('bg1', 72, 128), b = scratch('bg2', 24, 43), c = scratch('bg3', 216, 384);
  const s = Math.max(72 / frame.w, 128 / frame.h);
  frame.draw(a.ctx, (72 - frame.w * s) / 2, (128 - frame.h * s) / 2, frame.w * s, frame.h * s);
  b.ctx.drawImage(a.canvas, 0, 0, 24, 43);
  a.ctx.drawImage(b.canvas, 0, 0, 72, 128);
  c.ctx.drawImage(a.canvas, 0, 0, 216, 384); // two-step upscale hides the pixel grid
  ctx.drawImage(c.canvas, -w * 0.04, -h * 0.04, w * 1.08, h * 1.08);
  fill(ctx, w, h, '#000', 0.35);
}
