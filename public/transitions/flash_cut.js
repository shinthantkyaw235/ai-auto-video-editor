import { fill } from '../engine/canvas.js';
export default function flashCut(ctx, a, b, p, w, h) {
  ctx.drawImage(b, 0, 0);
  fill(ctx, w, h, '#fff', (1 - p) * (1 - p));
}
