// Reusable offscreen canvases. Nothing here allocates per frame after warm-up.
export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const pool = new Map();
export function scratch(name, w, h) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  let e = pool.get(name);
  if (!e) {
    const canvas = makeCanvas(w, h);
    e = { canvas, ctx: canvas.getContext('2d') };
    pool.set(name, e);
  } else if (e.canvas.width !== w || e.canvas.height !== h) {
    e.canvas.width = w;
    e.canvas.height = h;
  }
  return e;
}
export function releaseScratch() {
  for (const { canvas } of pool.values()) canvas.width = canvas.height = 1;
  pool.clear();
}

// Fast blur: shrink, then scale back up (ctx.filter is very slow on Android).
export function drawBlurred(ctx, source, w, h, amount) {
  const factor = 2 + amount * 14;
  const small = scratch('blur1', w / factor, h / factor);
  const tiny = scratch('blur2', w / factor / 2, h / factor / 2);
  small.ctx.drawImage(source, 0, 0, small.canvas.width, small.canvas.height);
  tiny.ctx.drawImage(small.canvas, 0, 0, tiny.canvas.width, tiny.canvas.height);
  small.ctx.drawImage(tiny.canvas, 0, 0, small.canvas.width, small.canvas.height);
  ctx.drawImage(small.canvas, 0, 0, w, h);
}

export function fill(ctx, w, h, color, alpha = 1, mode = 'source-over') {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.globalCompositeOperation = mode;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
// Deterministic pseudo random, so a re-render looks identical.
export const rand = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
