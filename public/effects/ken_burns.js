export default {
  id: 'ken_burns', label: 'Ken Burns pan',
  camera(v, p, i) {
    const scale = 1.12 + 0.15 * i.strength;
    const room = (scale - 1) / 2;
    v.scale *= scale;
    v.x += room * i.w * (1 - 2 * p) * 0.9;
    v.y += room * i.h * (p - 0.5) * 0.6;
  },
};
