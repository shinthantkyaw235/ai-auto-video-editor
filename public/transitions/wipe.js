import { ease } from '../engine/canvas.js';
export default function wipe(ctx, a, b, p, w, h) {
  const x = Math.round(w * ease(p));
  ctx.drawImage(a, 0, 0);
  if (x > 0) ctx.drawImage(b, 0, 0, x, h, 0, 0, x, h);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x - 3, 0, 6, h);
}
