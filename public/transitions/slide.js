import { ease } from '../engine/canvas.js';
const slide = (dx, dy) => (ctx, a, b, p, w, h) => {
  const e = ease(p);
  ctx.drawImage(a, dx * w * e, dy * h * e);
  ctx.drawImage(b, dx * w * (e - 1), dy * h * (e - 1));
};
export const slide_left = slide(-1, 0);
export const slide_right = slide(1, 0);
export const slide_up = slide(0, -1);
export const slide_down = slide(0, 1);
