export default {
  id: 'punch_zoom', label: 'Punch-in on beat',
  camera(v, p, i) {
    // Time since the last beat; falls back to a 120 bpm grid starting at the effect.
    let since = i.fxTime % 0.5;
    let last = -1;
    for (const b of i.beats) { if (b > i.t) break; last = b; }
    if (last >= 0 && i.t - last < 1) since = i.t - last;
    v.zoomAt(1 + (0.08 + 0.2 * i.strength) * Math.exp(-since * 9), i.params.x, i.params.y);
  },
};
