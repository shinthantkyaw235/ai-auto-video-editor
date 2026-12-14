import { ease } from '../engine/canvas.js';
function zoomed(ctx, img, s, alpha, w, h) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, (w - w * s) / 2, (h - h * s) / 2, w * s, h * s);
  ctx.globalAlpha = 1;
}
export default function zoomThrough(ctx, a, b, p, w, h) {
  const e = ease(p);
  zoomed(ctx, b, 0.7 + 0.3 * e, 1, w, h);
  zoomed(ctx, a, 1 + 2.5 * e, 1 - e, w, h);
}
