// Time effect, applied while the timeline is built: eases from 1x to `factor` and back.
export default { id: 'speed_ramp', label: 'Speed ramp / slow-mo', speed(params, p) { const f = params.factor ?? 0.4; return 1 + (f - 1) * Math.sin(Math.PI * p); } };
