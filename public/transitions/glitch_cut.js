import { rgbSplit } from '../effects/glitch.js';
export default function glitchCut(ctx, a, b, p, w, h, frame) {
  const src = p < 0.4 && frame % 2 === 0 ? a : b;
  rgbSplit(ctx, src, w, h, Math.sin(Math.PI * Math.min(1, p + 0.15)) * w * 0.07, frame);
}
