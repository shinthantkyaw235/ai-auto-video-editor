import { scratch } from '../engine/canvas.js';
export default {
  id: 'vignette', label: 'Vignette',
  post(ctx, p, i) {
    const { canvas, ctx: c } = scratch('vignette', i.w / 4, i.h / 4);
    if (canvas.ready !== canvas.width) { // draw once, reuse
      const cx = canvas.width / 2, cy = canvas.height / 2;
      const g = c.createRadialGradient(cx, cy, cx * 0.7, cx, cy, cy * 1.2);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.75)');
      c.fillStyle = g;
      c.fillRect(0, 0, canvas.width, canvas.height);
      canvas.ready = canvas.width;
    }
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.5 * i.strength;
    ctx.drawImage(canvas, 0, 0, i.w, i.h);
    ctx.restore();
  },
};
