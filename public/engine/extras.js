import { FONT } from './captions.js';
import { ease, fill } from './canvas.js';

export function progressBar(ctx, w, h, p) {
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(0, 0, w, h * 0.006);
  ctx.fillStyle = '#fe2c55';
  ctx.fillRect(0, 0, w * p, h * 0.006);
}

export function endCard(ctx, w, h, text, p) {
  fill(ctx, w, h, '#000', 0.5 * ease(p * 3));
  const s = 0.85 + 0.15 * ease(p * 4) + 0.02 * Math.sin(p * 18);
  ctx.save();
  ctx.translate(w / 2, h * 0.48);
  ctx.scale(s, s);
  let size = w * 0.075;
  ctx.font = `800 ${size}px ${FONT}`;
  const width = ctx.measureText(text).width;
  if (width > w * 0.7) { size *= (w * 0.7) / width; ctx.font = `800 ${size}px ${FONT}`; }
  const bw = ctx.measureText(text).width + size * 2;
  ctx.fillStyle = '#fe2c55';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -size * 1.3, bw, size * 2.6, size * 1.3);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function logoOverlay(ctx, w, h, logo) {
  if (!logo) return;
  const scale = Math.min((w * 0.2) / logo.width, (h * 0.09) / logo.height);
  ctx.drawImage(logo, w * 0.04, h * 0.05, logo.width * scale, logo.height * scale);
}
