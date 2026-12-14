// Composites one output frame. Used by both the WebCodecs and MediaRecorder paths.
import { effects as registry } from '../effects/index.js';
import { blurFill } from '../effects/blur_fill.js';
import { transitions } from '../transitions/index.js';
import { drawCaption } from './captions.js';
import { progressBar, endCard, logoOverlay } from './extras.js';
import { scratch, clamp01, drawBlurred } from './canvas.js';
import { END } from './timeline.js';

class View {
  reset(w, h) { this.w = w; this.h = h; this.scale = 1; this.x = 0; this.y = 0; this.rot = 0; }
  // Zoom towards a point given in 0..1 frame coordinates.
  zoomAt(s, px = 0.5, py = 0.5) {
    this.scale *= s;
    this.x += (0.5 - px) * this.w * (s - 1);
    this.y += (0.5 - py) * this.h * (s - 1);
  }
}

export function createRenderer(canvas, plan, timeline, { lowEnd = false, logo = null, beats = [] } = {}) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  const view = new View();
  const base = scratch('base', w, h);  // source + camera moves
  const prev = scratch('prev', w, h);  // last frame of the outgoing clip
  const info = { w, h, canvas, beats, params: {}, strength: 0.5, t: 0, frame: 0, fxTime: 0 };
  const setInfo = (params) => { info.params = params; info.strength = params.strength ?? 0.5; };
  const needsPrev = new Set(timeline.transitions.map((t) => t.from - 1));
  if (timeline.frames > timeline.body) needsPrev.add(timeline.body - 1);

  function drawSource(frame, active) {
    view.reset(w, h);
    for (const a of active) if (a.mod.camera) { setInfo(a.params); info.fxTime = a.fxTime; a.mod.camera(view, a.p, info); }
    const b = base.ctx;
    b.fillStyle = '#000';
    b.fillRect(0, 0, w, h);
    const ratio = frame.w / frame.h / (w / h);
    const fitsBlur = plan.global.bgBlurFill && (ratio > 1.04 || ratio < 0.96);
    if (fitsBlur) blurFill(b, frame, w, h);
    const s = (fitsBlur ? Math.min : Math.max)(w / frame.w, h / frame.h);
    b.save();
    b.translate(w / 2 + view.x, h / 2 + view.y);
    b.rotate(view.rot);
    b.scale(view.scale, view.scale);
    frame.draw(b, (-frame.w * s) / 2, (-frame.h * s) / 2, frame.w * s, frame.h * s);
    b.restore();
  }

  // frame: { w, h, draw(ctx, x, y, w, h) } or null for end-card frames.
  return function render(i, frame) {
    info.frame = i;
    info.t = i / timeline.fps;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (timeline.clip[i] === END) {
      const p = (i - timeline.body) / Math.max(1, timeline.frames - timeline.body - 1);
      drawBlurred(ctx, prev.canvas, w, h, clamp01(p * 5) * 0.6);
      endCard(ctx, w, h, plan.cta, p);
      logoOverlay(ctx, w, h, logo);
      progressBar(ctx, w, h, (i + 1) / timeline.frames);
      return;
    }

    const active = [];
    for (const f of timeline.fx) {
      if (i < f.from || i >= f.to) continue;
      if (lowEnd && active.length >= 2) break;
      active.push({ mod: f.mod, params: f.params, p: (i - f.from) / Math.max(1, f.to - f.from - 1), fxTime: (i - f.from) / timeline.fps });
    }

    drawSource(frame, active);
    ctx.drawImage(base.canvas, 0, 0);
    const grade = registry[`grade_${plan.global.colorGrade}`];
    if (grade) { setInfo({}); grade.grade(ctx, info); }
    for (const a of active) {
      setInfo(a.params);
      info.fxTime = a.fxTime;
      a.mod.grade?.(ctx, info);
      a.mod.post?.(ctx, a.p, info);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    const tr = timeline.transitions.find((t) => i >= t.from && i < t.to);
    if (tr) {
      const cur = scratch('incoming', w, h);
      cur.ctx.drawImage(canvas, 0, 0);
      transitions[tr.type](ctx, prev.canvas, cur.canvas, (i - tr.from + 1) / (tr.to - tr.from + 1), w, h, i);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (needsPrev.has(i)) prev.ctx.drawImage(canvas, 0, 0);

    // Only the most recent caption is shown.
    let shown = null;
    for (const c of timeline.captions) if (i >= c.from && i < c.to && (!shown || c.from >= shown.from)) shown = c;
    if (shown) {
      const src = timeline.time[i];
      let word = -1;
      shown.cap.words.forEach((x, k) => { if (src >= x.t0 - 0.02) word = k; });
      drawCaption(ctx, shown.cap, w, h, word, (i - shown.from) / timeline.fps);
    }
    logoOverlay(ctx, w, h, logo);
    progressBar(ctx, w, h, (i + 1) / timeline.frames);
  };
}
