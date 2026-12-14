import { rand } from '../engine/canvas.js';
export default {
  id: 'shake', label: 'Shake',
  camera(v, p, i) {
    const amp = (0.008 + 0.025 * i.strength) * i.w * (1 - p * 0.6);
    v.scale *= 1.08;
    v.x += (rand(i.frame) - 0.5) * 2 * amp;
    v.y += (rand(i.frame + 57) - 0.5) * 2 * amp;
    v.rot += (rand(i.frame + 131) - 0.5) * 0.03 * i.strength;
  },
};
