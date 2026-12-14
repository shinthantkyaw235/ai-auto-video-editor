import { ease } from '../engine/canvas.js';
export default { id: 'zoom_out', label: 'Zoom out', camera(v, p, i) { v.zoomAt(1 + (0.15 + 0.3 * i.strength) * (1 - ease(p)), i.params.x, i.params.y); } };
