// Turns a plan into one entry per output frame: which clip and which source time.
import { effects as registry } from '../effects/index.js';
import { MAX_SECONDS, CTA_SECONDS } from '../shared/plan.js';

export const END = 255; // clip index of end-card frames

function runs(total, test) {
  const out = [];
  let start = -1;
  for (let i = 0; i <= total; i++) {
    const on = i < total && test(i);
    if (on && start < 0) start = i;
    if (!on && start >= 0) { out.push([start, i]); start = -1; }
  }
  return out;
}

export function buildTimeline(plan, fps = 30) {
  const cta = plan.cta ? Math.round(CTA_SECONDS * fps) : 0;
  const max = MAX_SECONDS * fps;
  const clip = new Uint8Array(max);
  const time = new Float32Array(max);
  const frozen = new Uint8Array(max);
  const timeFx = plan.effects.filter((e) => registry[e.type]?.speed || registry[e.type]?.freeze);
  const done = new Set();
  let n = 0;
  plan.clips.forEach((c, index) => {
    let s = c.start;
    while (s < c.end - 1e-4 && n < max - cta) {
      let factor = 1;
      for (const e of timeFx) {
        if (e.src !== c.src || s < e.start - 1e-4 || s >= e.end) continue;
        const mod = registry[e.type];
        if (mod.speed) factor *= mod.speed(e.params, (s - e.start) / (e.end - e.start));
        else if (!done.has(e)) {
          done.add(e);
          const hold = Math.round(Math.min(1.5, e.end - e.start) * fps);
          for (let k = 0; k < hold && n < max - cta; k++, n++) { clip[n] = index; time[n] = s; frozen[n] = 1; }
        }
      }
      if (n >= max - cta) break;
      clip[n] = index;
      time[n] = s;
      n++;
      s += (c.speed * factor) / fps;
    }
  });
  const body = n;
  for (let k = 0; k < cta && body > 0; k++, n++) { clip[n] = END; time[n] = time[body - 1]; }

  const inside = (item) => (i) => clip[i] !== END && plan.clips[clip[i]].src === item.src && time[i] >= item.start - 1e-3 && time[i] < item.end - 1e-3;

  const fx = [];
  for (const e of plan.effects) {
    const mod = registry[e.type];
    if (!mod || mod.speed) continue;
    const test = mod.freeze ? (i) => frozen[i] && inside(e)(i) : inside(e);
    for (const [from, to] of runs(n, test)) fx.push({ mod, from, to, params: e.params });
  }
  const captions = [];
  for (const cap of plan.captions) {
    for (const [from, to] of runs(n, inside(cap))) if (to - from > 2) captions.push({ cap, from, to });
  }
  const trans = [];
  for (let i = 1; i < body; i++) {
    if (clip[i] === clip[i - 1]) continue;
    const c = plan.clips[clip[i]];
    const t = plan.transitions.find((x) => x.src === c.src && Math.abs(x.at - c.start) < 0.3);
    if (!t) continue;
    let len = 1;
    while (i + len < body && clip[i + len] === clip[i] && len < Math.round(t.duration * fps)) len++;
    trans.push({ type: t.type, from: i, to: i + len });
  }
  // Contiguous stretches, used to build the audio track.
  const segments = [];
  for (let i = 0; i < body; i++) {
    const last = segments[segments.length - 1];
    if (frozen[i]) continue;
    if (last && last.clip === clip[i] && last.to === i) { last.to = i + 1; last.end = time[i]; }
    else segments.push({ clip: clip[i], src: plan.clips[clip[i]].src, from: i, to: i + 1, start: time[i], end: time[i] });
  }
  for (const s of segments) {
    const frames = s.to - s.from;
    s.rate = frames > 1 ? (s.end - s.start) / ((frames - 1) / fps) : plan.clips[s.clip].speed;
  }
  return { fps, frames: n, body, clip, time, frozen, fx, captions, transitions: trans, segments, duration: n / fps };
}
