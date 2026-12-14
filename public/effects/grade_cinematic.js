import { fill } from '../engine/canvas.js';
export default {
  id: 'grade_cinematic', label: 'Cinematic grade',
  grade(ctx, i) {
    fill(ctx, i.w, i.h, '#0b6b78', 0.3 * (0.5 + i.strength), 'soft-light'); // teal cast
    fill(ctx, i.w, i.h, '#ff8a3d', 0.07, 'screen');                         // warm lift
    fill(ctx, i.w, i.h, '#d8d8d8', 0.6, 'multiply');
  },
};
