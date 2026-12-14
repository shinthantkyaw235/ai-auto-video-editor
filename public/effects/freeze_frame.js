// Time effect: the timeline holds one source frame for (end - start) seconds.
export default { id: 'freeze_frame', label: 'Freeze frame', freeze: true, camera(v, p) { v.scale *= 1 + 0.04 * p; } };
