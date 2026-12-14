import { drawBlurred } from '../engine/canvas.js';
export default { id: 'blur', label: 'Blur (animated)', post(ctx, p, i) { drawBlurred(ctx, i.canvas, i.w, i.h, Math.sin(Math.PI * p) * (0.3 + 0.7 * i.strength)); } };
