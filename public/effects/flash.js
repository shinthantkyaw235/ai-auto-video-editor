import { fill } from '../engine/canvas.js';
export default { id: 'flash', label: 'Flash', post(ctx, p, i) { fill(ctx, i.w, i.h, '#fff', Math.max(0, 1 - i.fxTime / 0.25) * (0.6 + 0.4 * i.strength)); } };
