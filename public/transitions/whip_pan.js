import { ease } from '../engine/canvas.js';
// Fast slide with horizontal motion smear.
export default function whipPan(ctx, a, b, p, w, h) {
  const e = ease(p);
  const smear = Math.sin(Math.PI * p) * w * 0.18;
  for (let k = 0; k < 4; k++) {
    const off = (k / 3 - 0.5) * smear;
    ctx.globalAlpha = 1 / (k + 1); // running average of the 4 copies
    ctx.drawImage(a, -w * e + off, 0);
    ctx.drawImage(b, w * (1 - e) + off, 0);
  }
  ctx.globalAlpha = 1;
}
