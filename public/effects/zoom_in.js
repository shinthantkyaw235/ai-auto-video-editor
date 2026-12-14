import { ease } from '../engine/canvas.js';
export default { id: 'zoom_in', label: 'Zoom in', camera(v, p, i) { v.zoomAt(1 + (0.15 + 0.3 * i.strength) * ease(p), i.params.x, i.params.y); } };
