// Allowed names, Gemini response schema and plan validation.
export const MAX_SECONDS = 30;
export const CTA_SECONDS = 2;
export const EFFECTS = ['zoom_in', 'zoom_out', 'ken_burns', 'punch_zoom', 'shake', 'flash', 'glitch', 'blur',
  'vignette', 'grade_warm', 'grade_cool', 'grade_cinematic', 'grade_vivid', 'speed_ramp', 'freeze_frame'];
export const TRANSITIONS = ['fade', 'dip_black', 'dip_white', 'slide_left', 'slide_right', 'slide_up', 'slide_down',
  'wipe', 'zoom_through', 'blur_dissolve', 'flash_cut', 'glitch_cut', 'whip_pan'];
export const CAPTION_STYLES = ['bold_white', 'bold_yellow', 'karaoke', 'pop', 'boxed', 'gradient'];
export const GRADES = ['none', 'warm', 'cool', 'cinematic', 'vivid'];
export const MOODS = ['none', 'energetic', 'chill', 'luxury', 'cute', 'dramatic'];
// Effects that do not count against the "one effect per 1.5s" pacing rule.
const UNPACED = new Set(['vignette', 'grade_warm', 'grade_cool', 'grade_cinematic', 'grade_vivid', 'speed_ramp']);

const num = { type: 'NUMBER' };
const str = { type: 'STRING' };
const en = (values) => ({ type: 'STRING', enum: values });
const obj = (properties, required) => ({ type: 'OBJECT', properties, required });
const arr = (items, maxItems) => ({ type: 'ARRAY', items, ...(maxItems ? { maxItems } : {}) });

// perSource: each video is sent separately, so every item also names its source (1-based)
// and uses times local to that video.
export function geminiSchema(perSource) {
  const source = perSource ? { source: { type: 'INTEGER' } } : {};
  const need = (names) => (perSource ? ['source', ...names] : names);
  return obj({
    clips: arr(obj({ ...source, start: num, end: num, speed: num }, need(['start', 'end', 'speed']))),
    captions: arr(obj({
      ...source, start: num, end: num, text: str, style: en(CAPTION_STYLES),
      words: arr(obj({ t0: num, t1: num, w: str }, ['t0', 't1', 'w'])),
    }, need(['start', 'end', 'text', 'style']))),
    effects: arr(obj({
      ...source, type: en(EFFECTS), start: num, end: num,
      params: obj({ strength: num, x: num, y: num, factor: num }, []),
    }, need(['type', 'start', 'end']))),
    transitions: arr(obj({ ...source, type: en(TRANSITIONS), at: num, duration: num }, need(['type', 'at', 'duration']))),
    audio: obj({ keepOriginal: { type: 'BOOLEAN' }, musicMood: en(MOODS) }, ['keepOriginal', 'musicMood']),
    global: obj({ aspect: en(['9:16']), colorGrade: en(GRADES), bgBlurFill: { type: 'BOOLEAN' } },
      ['aspect', 'colorGrade', 'bgBlurFill']),
    cta: str,
  }, ['clips', 'captions', 'effects', 'transitions', 'audio', 'global', 'cta']);
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, isNum(v) ? v : lo));
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const text = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');

// Particles that must stay on the same line as the word before them.
const PARTICLES = new Set(['တယ်', 'ပါ', 'ပါတယ်', 'ပါသည်', 'သည်', 'မယ်', 'ပါမယ်', 'ပြီ', 'ပဲ', 'နဲ့', 'ကို', 'က', 'မှာ', 'တွေ', 'များ', 'လေး', 'နော်', 'လား', 'ရဲ့', 'ပေါ့', 'ဘူး', 'သော', 'တဲ့']);

export function segmentWords(s) {
  const spaced = s.split(/\s+/).filter(Boolean);
  if (!/[က-႟]/.test(s) || typeof Intl === 'undefined' || !Intl.Segmenter) return spaced;
  // Burmese often has no spaces: use the ICU dictionary, keeping punctuation attached.
  const out = [];
  let glue = true;
  for (const part of new Intl.Segmenter('my', { granularity: 'word' }).segment(s)) {
    if (/^\s+$/.test(part.segment)) { glue = true; continue; }
    if ((part.isWordLike && !PARTICLES.has(part.segment)) || glue || !out.length) out.push(part.segment);
    else out[out.length - 1] += part.segment;
    glue = false;
  }
  return out;
}

export function spreadWords(value, t0, t1) {
  const words = segmentWords(value);
  const total = words.reduce((n, w) => n + w.length, 0) || 1;
  let at = t0;
  return words.map((w) => {
    const d = ((t1 - t0) * w.length) / total;
    const word = { t0: at, t1: at + d, w };
    at += d;
    return word;
  });
}

// Convert per-source times ({source, start, end}) to the joined timeline.
export function toGlobalTimes(raw, durations) {
  if (!raw || typeof raw !== 'object') return raw;
  const move = (items, keys) => list(items).flatMap((item) => {
    const index = durations.length === 1 ? 0 : Math.round(Number(item.source)) - 1;
    if (!(index >= 0 && index < durations.length)) return [];
    const offset = durations.slice(0, index).reduce((n, d) => n + d, 0);
    const shift = (t) => (isNum(t) ? offset + Math.min(durations[index], Math.max(0, t)) : t);
    const out = { ...item };
    for (const k of keys) out[k] = shift(item[k]);
    if (Array.isArray(item.words)) out.words = list(item.words).map((w) => ({ ...w, t0: shift(w.t0), t1: shift(w.t1) }));
    return [out];
  });
  return {
    ...raw,
    clips: move(raw.clips, ['start', 'end']),
    captions: move(raw.captions, ['start', 'end']),
    effects: move(raw.effects, ['start', 'end']),
    transitions: move(raw.transitions, ['at']),
  };
}

// durations: seconds of each source. The model sees them concatenated, in order.
export function normalizePlan(raw, durations) {
  if (!raw || typeof raw !== 'object') throw new Error('Plan is not an object');
  const offsets = [];
  let total = 0;
  for (const d of durations) { offsets.push(total); total += d; }
  const srcAt = (t) => {
    let i = 0;
    while (i + 1 < durations.length && t >= offsets[i + 1] - 1e-3) i++;
    return i;
  };
  // Map a global [start,end] onto one source (the one holding its start).
  const local = (start, end, minLen) => {
    if (!isNum(start) || !isNum(end)) return null;
    const a = clamp(start, 0, total);
    const src = srcAt(a);
    const s = clamp(a - offsets[src], 0, durations[src]);
    const e = clamp(end - offsets[src], 0, durations[src]);
    return e - s >= minLen ? { src, start: s, end: e } : null;
  };

  let clips = [];
  for (const c of list(raw.clips)) {
    if (!isNum(c.start) || !isNum(c.end)) continue;
    let a = clamp(c.start, 0, total);
    const b = clamp(c.end, 0, total);
    const speed = clamp(isNum(c.speed) ? c.speed : 1, 0.25, 4);
    while (b - a > 0.2 && clips.length < 60) { // split cuts that cross a source boundary
      const src = srcAt(a);
      const stop = Math.min(b, offsets[src] + durations[src]);
      const piece = local(a, stop, 0.2);
      if (piece) clips.push({ ...piece, speed });
      if (stop <= a) break;
      a = stop;
    }
  }
  if (!clips.length) {
    clips = durations.map((d, src) => ({ src, start: 0, end: Math.min(d, MAX_SECONDS), speed: 1 }));
  }
  const cta = text(raw.cta, 40);
  let room = MAX_SECONDS - (cta ? CTA_SECONDS : 0);
  const kept = [];
  for (const c of clips) {
    if (room <= 0.2) break;
    const len = (c.end - c.start) / c.speed;
    if (len > room) c.end = c.start + room * c.speed;
    room -= Math.min(len, room);
    kept.push(c);
  }

  const captions = [];
  for (const c of list(raw.captions).slice(0, 80)) {
    const value = text(c.text, 90);
    const span = value && local(c.start, c.end, 0.15);
    if (!span) continue;
    const off = offsets[span.src];
    let words = list(c.words)
      .map((w) => ({ t0: clamp(w.t0 - off, span.start, span.end), t1: clamp(w.t1 - off, span.start, span.end), w: text(w.w, 40) }))
      .filter((w) => w.w && w.t1 > w.t0);
    const squash = (s) => s.replace(/[\s.,!?၊။]/g, '').toLowerCase();
    if (squash(words.map((w) => w.w).join('')) !== squash(value)) words = spreadWords(value, span.start, span.end);
    captions.push({ ...span, text: value, style: CAPTION_STYLES.includes(c.style) ? c.style : 'bold_white', words });
  }

  const effects = [];
  let lastPaced = -Infinity;
  for (const e of list(raw.effects).sort((a, b) => a.start - b.start)) {
    if (!EFFECTS.includes(e.type)) continue;
    const span = local(e.start, e.end, 0.1);
    if (!span) continue;
    if (!UNPACED.has(e.type)) {
      if (e.start - lastPaced < 1.4) continue;
      lastPaced = e.start;
    }
    const p = e.params && typeof e.params === 'object' ? e.params : {};
    const params = {};
    if (isNum(p.strength)) params.strength = clamp(p.strength, 0, 1);
    if (isNum(p.x)) params.x = clamp(p.x, 0, 1);
    if (isNum(p.y)) params.y = clamp(p.y, 0, 1);
    if (isNum(p.factor)) params.factor = clamp(p.factor, 0.25, 3);
    effects.push({ type: e.type, ...span, params });
    if (effects.length >= 40) break;
  }

  const transitions = [];
  for (const t of list(raw.transitions).slice(0, 40)) {
    if (!TRANSITIONS.includes(t.type) || !isNum(t.at)) continue;
    // Snap to the nearest cut (never the very first clip).
    let best = null;
    kept.forEach((c, i) => {
      if (i === 0) return;
      const d = Math.abs(offsets[c.src] + c.start - t.at);
      if (d < 0.75 && (!best || d < best.d)) best = { d, c };
    });
    if (best) transitions.push({ type: t.type, src: best.c.src, at: best.c.start, duration: clamp(t.duration, 0.15, 0.8) });
  }

  const g = raw.global || {};
  const a = raw.audio || {};
  return {
    clips: kept,
    captions,
    effects,
    transitions,
    audio: {
      keepOriginal: a.keepOriginal !== false, musicMood: MOODS.includes(a.musicMood) ? a.musicMood : 'none',
      originalVolume: 1, musicVolume: 0.35,
    },
    global: { aspect: '9:16', colorGrade: GRADES.includes(g.colorGrade) ? g.colorGrade : 'none', bgBlurFill: g.bgBlurFill !== false },
    cta,
  };
}
