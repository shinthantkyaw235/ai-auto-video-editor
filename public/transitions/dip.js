import { fill } from '../engine/canvas.js';
const dip = (color) => (ctx, a, b, p, w, h) => {
  ctx.drawImage(p < 0.5 ? a : b, 0, 0);
  fill(ctx, w, h, color, 1 - Math.abs(p - 0.5) * 2);
};
export const dip_black = dip('#000');
export const dip_white = dip('#fff');
