import { fill } from '../engine/canvas.js';
export default { id: 'grade_cool', label: 'Cool grade', grade(ctx, i) { fill(ctx, i.w, i.h, '#2f8cff', 0.28 * (0.5 + i.strength), 'soft-light'); fill(ctx, i.w, i.h, '#e2efff', 0.35, 'multiply'); } };
