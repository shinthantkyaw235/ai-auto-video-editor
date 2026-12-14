import { fill } from '../engine/canvas.js';
export default { id: 'grade_warm', label: 'Warm grade', grade(ctx, i) { fill(ctx, i.w, i.h, '#ff9a3c', 0.28 * (0.5 + i.strength), 'soft-light'); fill(ctx, i.w, i.h, '#fff0dc', 0.35, 'multiply'); } };
