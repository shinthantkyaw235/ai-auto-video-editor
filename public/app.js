import * as gemini from './gemini.js';
import { openSource, closeSources, hasWebCodecs } from './engine/media.js';
import { makeProxy } from './engine/proxy.js';
import { exportVideo, throwIfAborted } from './engine/export.js';
import { recordVideo } from './engine/recorder.js';
import { lowEndDevice } from './engine/capability.js';
import { keepAwake, letSleep } from './engine/wake.js';
import { effects as effectModules } from './effects/index.js';
import { TRANSITIONS, CAPTION_STYLES, GRADES, MAX_SECONDS, CTA_SECONDS, spreadWords, normalizePlan } from './shared/plan.js';

const $ = (id) => document.getElementById(id);
const MAX_CLIPS = 10, MAX_TOTAL = 120;
const state = {
  sources: [], plan: null, aiPlan: null, proxy: null, uploads: new Map(),
  music: null, logo: null, abort: null, url: '', presets: new Set(), busy: false, loading: false,
};

const PRESETS = [
  ['⚡ Energetic Product Ad', 'Energetic product ad: punchy zooms, flash and whip-pan transitions, bold yellow captions, vivid color, strong call to action.'],
  ['💎 Luxury Product Ad', 'Elegant luxury product ad: slow Ken Burns moves, cinematic color, soft fades, clean white captions, subtle call to action.'],
  ['🌸 Cute Product Ad', 'Cute and playful product ad: warm colors, pop-in captions, slide transitions, friendly call to action.'],
  ['🎬 Cinematic Ad', 'Cinematic ad: cinematic color grade, vignette, slow zooms, speed ramp on the hero shot, dip to black transitions.'],
  ['🚀 Fast TikTok Ad', 'Very fast TikTok ad: strong hook, 1 second cuts, punch zoom on beats, camera shake, short captions.'],
  ['◻️ Minimal Professional Ad', 'Minimal professional ad: hard cuts and gentle fades, boxed captions, natural color, few effects.'],
  ['🎤 Karaoke Captions', 'Word-by-word karaoke captions that follow the speech, clean cuts.'],
  ['📼 Flash & Glitch Style', 'Flash and glitch style: flash cuts, glitch cuts, RGB split, gradient captions, vivid color.'],
];
const STYLE_NAMES = { bold_white: 'အဖြူ · Bold white', bold_yellow: 'အဝါ · Bold yellow', karaoke: 'Karaoke', pop: 'Pop-in', boxed: 'ဘောင်ခတ် · Boxed', gradient: 'Gradient' };

// ---------- helpers ----------
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const options = (select, values, current, names = {}) => {
  select.replaceChildren(...values.map((v) => new Option(names[v] || v.replaceAll('_', ' '), v, false, v === current)));
  return select;
};
function show(name) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== `s-${name}`;
  if (name !== 'result') $('result').pause();
  if (name !== 'review') releaseCutPreview();
  if (name === 'home') $('resume').hidden = !state.plan;
  scrollTo(0, 0);
}
function fail(err) {
  if (err?.name === 'AbortError') return;
  console.error(err?.message || err);
  $('error').textContent = err?.message || String(err);
  $('error').hidden = false;
  $('error').scrollIntoView({ block: 'nearest' });
}
const clearError = () => { $('error').hidden = true; };

// ---------- API settings ----------
const keyValue = () => $('apiKey').value.trim();
const modelValue = () => ($('model').value === 'custom' ? $('customModel').value.trim() : $('model').value);
function setStatus(kind, text) {
  $('status').textContent = text;
  $('status').dataset.state = kind;
}
function keyChanged() {
  state.uploads.clear(); // uploaded files belong to the old key's project
  setStatus('', keyValue() ? 'မစမ်းရသေး · Untested' : 'API မချိတ်ရသေး');
  $('keyMessage').textContent = '';
  gemini.storeKey($('saveKey').checked ? keyValue() : '');
}
function initSettings() {
  options($('model'), [...gemini.MODELS.map((m) => m[0]), 'custom'], null, { ...Object.fromEntries(gemini.MODELS), custom: 'အခြား… · Custom model ID' });
  const saved = gemini.loadModel();
  if (saved) {
    const known = gemini.MODELS.some((m) => m[0] === saved);
    $('model').value = known ? saved : 'custom';
    if (!known) $('customModel').value = saved;
  }
  $('customModelRow').hidden = $('model').value !== 'custom';
  $('apiKey').value = gemini.loadKey();
  $('saveKey').checked = !!keyValue();
  $('settings').open = !keyValue();
  if (keyValue()) setStatus('', 'Key သိမ်းထား · Saved');
}
$('apiKey').oninput = keyChanged;
$('saveKey').onchange = () => {
  if (!gemini.storeKey($('saveKey').checked ? keyValue() : '') && $('saveKey').checked) {
    $('saveKey').checked = false;
    $('keyMessage').textContent = 'ဒီ browser က သိမ်းခွင့်မပြုပါ · Storage is blocked.';
  }
};
$('showKey').onclick = () => {
  const reveal = $('apiKey').type === 'password';
  $('apiKey').type = reveal ? 'text' : 'password';
  $('showKey').textContent = reveal ? 'ဖျောက် · Hide' : 'ပြ · Show';
  $('showKey').setAttribute('aria-pressed', String(reveal));
};
$('clearKey').onclick = () => {
  $('apiKey').value = '';
  $('saveKey').checked = false;
  keyChanged();
  $('keyMessage').textContent = 'Key ကို ဖျက်ပြီးပါပြီ · Key cleared.';
};
const modelChanged = () => {
  $('customModelRow').hidden = $('model').value !== 'custom';
  gemini.storeModel(modelValue());
  setStatus('', 'မစမ်းရသေး · Untested');
};
$('model').onchange = modelChanged;
$('customModel').onchange = modelChanged;
$('testKey').onclick = async () => {
  clearError();
  $('testKey').disabled = true;
  setStatus('', 'စမ်းနေသည်…');
  $('keyMessage').textContent = 'Google ဆီ စမ်းသပ် request တစ်ခု ပို့နေသည်…';
  try {
    await gemini.testConnection(keyValue(), modelValue());
    setStatus('ok', '✔ ချိတ်ပြီး · Connected');
    $('keyMessage').textContent = 'အောင်မြင်ပါတယ် · Connection works.';
  } catch (err) {
    setStatus('bad', '✖ မရပါ · Failed');
    $('keyMessage').textContent = err.message;
  }
  $('testKey').disabled = false;
};

// ---------- videos ----------
const totalSeconds = () => state.sources.reduce((n, s) => n + s.duration, 0);
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;

function forgetPlan() {
  state.plan = state.aiPlan = state.proxy = null;
  $('resume').hidden = true;
}
function removeUpload(cacheKey) {
  const file = state.uploads.get(cacheKey);
  if (file) gemini.deleteFile(file.name, keyValue());
  state.uploads.delete(cacheKey);
}
function listFiles() {
  $('fileList').replaceChildren(...state.sources.map((s, i) => el('li', {},
    el('span', { textContent: `${i + 1}. ${s.file.name} · ${s.duration.toFixed(1)}s · ${mb(s.file.size)}` }),
    el('button', { type: 'button', className: 'del', textContent: '✕', ariaLabel: `Remove ${s.file.name}`, onclick: () => {
      if (state.busy || state.loading) return;
      removeUpload(s.file);
      removeUpload('proxy');
      closeSources([s]);
      state.sources.splice(i, 1);
      forgetPlan();
      listFiles();
    } }),
  )));
  const slow = state.sources.some((s) => !s.decodable);
  $('fileInfo').textContent = state.sources.length
    ? `${state.sources.length} clip(s) · စုစုပေါင်း ${totalSeconds().toFixed(1)}s${slow ? ' · ⚠️ ဖိုင်တချို့ကို real-time (နှေး) နည်းနဲ့ ထုတ်ရပါမယ်' : ''}`
    : '';
  updateSendNote();
}
function updateSendNote() {
  const bytes = state.sources.reduce((n, s) => n + s.file.size, 0);
  $('sendNote').textContent = $('sendMode').value === 'original'
    ? `မူရင်းဗီဒီယိုအတိုင်း upload တင်ပါမယ်${bytes ? ` (${mb(bytes)})` : ''}။ အင်တာနက်နှေးရင် ကြာနိုင်ပါတယ်။`
    : 'စက်ပေါ်မှာ 360p / 10fps မိတ္တူ အရင်လုပ်ပြီးမှ တင်ပါမယ်။ Data သက်သာပေမဲ့ AI က အသေးစိတ် (စာလုံးသေး၊ ပစ္စည်းအသေးစိတ်) ကို လျော့မြင်ပါမယ်။';
}
$('sendMode').onchange = updateSendNote;
$('files').onchange = async (event) => {
  clearError();
  const picked = [...event.target.files];
  event.target.value = '';
  if (!picked.length) return;
  state.loading = true;
  $('files').disabled = $('analyze').disabled = $('manual').disabled = true;
  const problems = [];
  for (const file of picked) {
    if (state.sources.length >= MAX_CLIPS) { problems.push(`ဗီဒီယို ${MAX_CLIPS} ခုထက် မပိုရပါ · Maximum ${MAX_CLIPS} clips.`); break; }
    $('fileInfo').textContent = `ဖတ်နေသည် · Reading ${file.name}…`;
    try {
      const source = await openSource(file);
      if (totalSeconds() + source.duration > MAX_TOTAL + 0.5) {
        closeSources([source]);
        problems.push(`${file.name}: စုစုပေါင်း ${MAX_TOTAL} စက္ကန့် ကျော်သွားမယ် · exceeds ${MAX_TOTAL}s total.`);
        continue;
      }
      state.sources.push(source);
      removeUpload('proxy');
      forgetPlan();
    } catch (err) { problems.push(err.message); }
  }
  state.loading = false;
  $('files').disabled = $('analyze').disabled = $('manual').disabled = false;
  listFiles();
  if (problems.length) fail(new Error(problems.join('\n')));
};
for (const [label, value] of PRESETS) {
  const b = el('button', { type: 'button', textContent: label });
  b.setAttribute('aria-pressed', 'false');
  b.onclick = () => {
    const on = !state.presets.delete(value);
    if (on) state.presets.add(value);
    b.setAttribute('aria-pressed', String(on));
  };
  $('presets').append(b);
}

// ---------- progress ----------
let started = 0, lastPaint = 0, ticker = 0;
function stage(label) {
  clearInterval(ticker);
  $('stage').textContent = label;
  $('bar').removeAttribute('value');
  $('eta').textContent = '';
  started = performance.now();
  lastPaint = 0;
}
function progress(p) {
  const now = performance.now();
  if (p < 1 && now - lastPaint < 250) return; // repaint rarely on slow phones
  lastPaint = now;
  $('bar').value = p;
  const elapsed = (now - started) / 1000;
  const left = p > 0.03 && p < 1 && elapsed > 2 ? Math.ceil((elapsed / p) * (1 - p)) : null;
  $('eta').textContent = `${Math.floor(p * 100)}%` + (left != null ? ` · ကျန် ${left}s ခန့်` : '');
}
function waiting(label) { // no known percentage: show elapsed time
  stage(label);
  ticker = setInterval(() => { $('eta').textContent = `${Math.round((performance.now() - started) / 1000)}s ကြာပြီ`; }, 1000);
}
async function longTask(back, work) {
  if (state.busy || state.loading) return;
  clearError();
  state.busy = true;
  state.abort = new AbortController();
  $('cancel').disabled = false;
  $('tabWarn').hidden = true;
  show('progress');
  await keepAwake();
  try {
    await work(state.abort.signal);
  } catch (err) {
    show(back);
    if (err?.name !== 'AbortError') fail(err);
  } finally {
    clearInterval(ticker);
    state.busy = false;
    await letSleep();
  }
}
$('cancel').onclick = () => { state.abort?.abort(); $('cancel').disabled = true; };
document.addEventListener('visibilitychange', () => { if (state.busy && document.visibilityState === 'visible') $('tabWarn').hidden = false; });
addEventListener('beforeunload', (e) => { if (state.busy) e.preventDefault(); });

// ---------- analyze ----------
async function upload(cacheKey, blob, mime, name, label, signal) {
  const key = keyValue();
  let file = state.uploads.get(cacheKey);
  if (!file) {
    stage(label);
    file = await gemini.uploadFile({ blob, mime, name, key, onProgress: progress, signal });
    state.uploads.set(cacheKey, file);
  }
  waiting('Google က ဗီဒီယိုကို ပြင်ဆင်နေသည် · Processing');
  try {
    file = await gemini.waitActive(file, key, signal);
  } catch (err) {
    if (err.name !== 'AbortError') removeUpload(cacheKey); // expired or failed: upload again next time
    throw err;
  }
  state.uploads.set(cacheKey, file);
  return file;
}

$('analyze').onclick = () => {
  if (!state.sources.length) return fail(new Error('ဗီဒီယို အရင်ထည့်ပါ · Add a video first'));
  if (!keyValue()) { $('settings').open = true; $('apiKey').focus(); return fail(new Error('Gemini API key ထည့်ပါ · Enter your Gemini API key.')); }
  if (!navigator.onLine) return fail(new Error('အင်တာနက် မရှိပါ · You are offline.'));
  const joined = $('sendMode').value === 'preview';
  if (!joined) {
    const bad = state.sources.find((s) => !gemini.geminiMime(s.file));
    if (bad) return fail(new Error(`${bad.file.name}: Gemini က ဒီ format ကို လက်မခံပါ။ "မိတ္တူသေး" ကို ရွေးပါ · Unsupported by Gemini, choose "Small preview copy".`));
  }
  const prompt = [$('prompt').value.trim(), ...state.presets].filter(Boolean).join('\n').slice(0, 3000);
  longTask('home', async (signal) => {
    const videos = [], keys = [];
    if (joined) {
      if (!state.proxy) {
        stage('မိတ္တူသေး ပြုလုပ်နေသည် · Preparing preview copy');
        state.proxy = await makeProxy(state.sources, progress, signal);
      }
      const mime = state.proxy.type.includes('webm') ? 'video/webm' : 'video/mp4';
      keys.push('proxy');
      videos.push(await upload('proxy', state.proxy, mime, 'preview', 'Google ဆီ တင်နေသည် · Uploading', signal));
    } else {
      for (const [i, s] of state.sources.entries()) {
        throwIfAborted(signal);
        keys.push(s.file);
        videos.push(await upload(s.file, s.file, gemini.geminiMime(s.file), `source-${i + 1}`, `Google ဆီ တင်နေသည် · Uploading ${i + 1}/${state.sources.length}`, signal));
      }
    }
    waiting('AI ကြည့်နေသည် · AI is watching your video');
    const plan = await gemini.requestPlan({ key: keyValue(), model: modelValue(), videos, joined, durations: state.sources.map((s) => s.duration), prompt, signal });
    setStatus('ok', '✔ ချိတ်ပြီး · Connected');
    keys.forEach(removeUpload);
    openReview(plan);
  });
};
$('manual').onclick = () => {
  if (state.busy || state.loading) return;
  clearError();
  if (!state.sources.length) return fail(new Error('ဗီဒီယို အရင်ထည့်ပါ · Add a video first'));
  openReview(normalizePlan({}, state.sources.map((s) => s.duration)));
};
$('resume').onclick = () => { clearError(); show('review'); };

// ---------- review ----------
function openReview(plan) {
  state.plan = plan;
  state.aiPlan = structuredClone(plan);
  fillReview();
  show('review');
}

let previewSrc = null, previewEnd = 0;
function releaseCutPreview() {
  const v = $('cutPreview');
  if (previewSrc === null) return;
  v.pause();
  const url = v.src;
  v.removeAttribute('src');
  v.load();
  URL.revokeObjectURL(url);
  v.hidden = true;
  previewSrc = null;
}
function playCut(c) {
  const v = $('cutPreview');
  if (previewSrc !== c.src) {
    releaseCutPreview();
    v.src = URL.createObjectURL(state.sources[c.src].file);
    previewSrc = c.src;
  }
  previewEnd = c.end;
  v.hidden = false;
  v.currentTime = c.start;
  v.play().catch(() => {});
  v.scrollIntoView({ block: 'nearest' });
}
$('cutPreview').ontimeupdate = (e) => { if (previewEnd && e.target.currentTime >= previewEnd) { e.target.pause(); previewEnd = 0; } };

const remove = (list, item) => el('button', { type: 'button', className: 'del', textContent: '✕', ariaLabel: 'Delete', onclick: () => { list.splice(list.indexOf(item), 1); fillReview(); } });
const time = (x) => `ဗီဒီယို ${x.src + 1} · ${x.start.toFixed(1)}–${x.end.toFixed(1)}s`;

function summary() {
  const p = state.plan;
  const seconds = p.clips.reduce((n, c) => n + (c.end - c.start) / c.speed, 0);
  const max = MAX_SECONDS - (p.cta ? CTA_SECONDS : 0);
  $('summary').textContent = `${p.clips.length} cuts · ~${Math.min(seconds, max).toFixed(1)}s${p.cta ? ` + CTA ${CTA_SECONDS}s` : ''}` +
    (seconds > max + 0.05 ? ` · ⚠️ ${max}s ကျော်တဲ့ အပိုင်း ဖြတ်ပါမယ် (trimmed)` : '');
}
function captionRow(c) {
  const p = state.plan;
  const limit = state.sources[c.src].duration;
  const respread = () => { c.words = spreadWords(c.text, c.start, c.end); };
  const input = el('input', { value: c.text, maxLength: 90, ariaLabel: 'Caption text', onchange: (e) => {
    c.text = e.target.value.trim();
    if (!c.text) { p.captions.splice(p.captions.indexOf(c), 1); fillReview(); } else respread();
  } });
  const timing = (name, label) => el('label', {}, label, el('input', { type: 'number', min: '0', max: limit.toFixed(2), step: '0.1', value: c[name].toFixed(2), onchange: (e) => {
    const v = Number(e.target.value);
    if (name === 'start') c.start = Math.min(Math.max(0, v), c.end - 0.2);
    else c.end = Math.max(Math.min(limit, v), c.start + 0.2);
    c.start = Math.max(0, c.start);
    e.target.value = c[name].toFixed(2);
    respread();
  } }));
  const style = options(el('select', { ariaLabel: 'Caption style', onchange: (e) => (c.style = e.target.value) }), CAPTION_STYLES, c.style, STYLE_NAMES);
  return el('li', {}, el('small', { textContent: `ဗီဒီယို ${c.src + 1}` }), remove(p.captions, c),
    el('div', { className: 'wide' }, input), el('div', { className: 'wide pair' }, timing('start', 'စ · Start (s)'), timing('end', 'ဆုံး · End (s)')), el('div', { className: 'wide' }, style));
}
function fillReview() {
  const p = state.plan;
  summary();
  $('clips').replaceChildren(...p.clips.map((c, i) => {
    const speed = el('select', { ariaLabel: 'Speed', onchange: (e) => { c.speed = Number(e.target.value); summary(); } });
    const speeds = [...new Set([0.25, 0.5, 1, 1.25, 1.5, 2, 3, 4, c.speed])].sort((a, b) => a - b);
    speed.replaceChildren(...speeds.map((v) => new Option(`အရှိန် ${v}x`, v, false, v === c.speed)));
    const del = remove(p.clips, c);
    del.disabled = p.clips.length < 2;
    const add = el('button', { type: 'button', textContent: '+ စာတန်း', onclick: () => {
      const text = 'စာတန်းအသစ်';
      p.captions.push({ src: c.src, start: c.start, end: c.end, text, style: 'bold_white', words: spreadWords(text, c.start, c.end) });
      fillReview();
    } });
    return el('li', {}, el('span', { textContent: `${i + 1}. ${time(c)}` }), del,
      el('div', { className: 'wide' }, speed),
      el('div', { className: 'wide pair' }, el('button', { type: 'button', textContent: '▶ ကြည့် · Play', onclick: () => playCut(c) }), add));
  }));
  $('captions').replaceChildren(...p.captions.map(captionRow));
  $('effects').replaceChildren(...p.effects.map((e) => el('li', {}, el('span', { textContent: `${effectModules[e.type].label} · ${time(e)}` }), remove(p.effects, e))));
  $('transitions').replaceChildren(...p.transitions.map((t) => {
    const select = options(el('select', { ariaLabel: 'Transition type', onchange: (e) => (t.type = e.target.value) }), TRANSITIONS, t.type);
    return el('li', {}, el('small', { textContent: `ဗီဒီယို ${t.src + 1} · ${t.at.toFixed(1)}s` }), remove(p.transitions, t), el('div', { className: 'wide' }, select));
  }));
  options($('styleAll'), ['', ...CAPTION_STYLES], '', { ...STYLE_NAMES, '': '—' });
  options($('grade'), GRADES, p.global.colorGrade);
  $('cta').value = p.cta;
  $('keepAudio').checked = p.audio.keepOriginal;
  $('blurFill').checked = p.global.bgBlurFill;
  for (const [id, out] of [['originalVolume', 'originalOut'], ['musicVolume', 'musicOut']]) {
    $(id).value = p.audio[id];
    $(out).textContent = `${Math.round(p.audio[id] * 100)}%`;
  }
  $('mood').textContent = p.audio.musicMood !== 'none' ? `— AI အကြံပြု: ${p.audio.musicMood}` : '';
}
$('styleAll').onchange = (e) => { if (e.target.value) { state.plan.captions.forEach((c) => (c.style = e.target.value)); fillReview(); } };
$('grade').onchange = (e) => (state.plan.global.colorGrade = e.target.value);
$('cta').oninput = (e) => { state.plan.cta = e.target.value.trim(); summary(); };
$('keepAudio').onchange = (e) => (state.plan.audio.keepOriginal = e.target.checked);
$('blurFill').onchange = (e) => (state.plan.global.bgBlurFill = e.target.checked);
$('originalVolume').oninput = (e) => { state.plan.audio.originalVolume = Number(e.target.value); $('originalOut').textContent = `${Math.round(e.target.value * 100)}%`; };
$('musicVolume').oninput = (e) => { state.plan.audio.musicVolume = Number(e.target.value); $('musicOut').textContent = `${Math.round(e.target.value * 100)}%`; };
$('music').onchange = (e) => { state.music = e.target.files[0] || null; $('clearMusic').hidden = !state.music; };
$('clearMusic').onclick = () => { state.music = null; $('music').value = ''; $('clearMusic').hidden = true; };
$('logo').onchange = (e) => (state.logo = e.target.files[0] || null);
$('reset').onclick = () => { state.plan = structuredClone(state.aiPlan); fillReview(); };
$('back').onclick = () => { clearError(); show('home'); };
$('edit').onclick = () => { releaseResult(); fillReview(); show('review'); };

// ---------- render ----------
function releaseResult() {
  const v = $('result');
  v.pause();
  v.removeAttribute('src');
  v.load();
  $('download').removeAttribute('href');
  URL.revokeObjectURL(state.url);
  state.url = '';
}

async function openMusic(file) {
  if (!hasWebCodecs()) return { music: { file } };
  const { Input, BlobSource, ALL_FORMATS } = await import('./vendor/mediabunny.min.js');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) throw new Error();
    const duration = await input.computeDuration();
    if (!(duration > 0.2)) throw new Error();
    return { music: { file, track, duration }, input };
  } catch {
    input.dispose();
    throw new Error('သီချင်းဖိုင်ကို ဖတ်မရပါ၊ MP3 သို့ M4A သုံးပါ · Cannot read the music file, use MP3 or M4A.');
  }
}

$('render').onclick = () => longTask('review', async (signal) => {
  stage('ဗီဒီယို ထုတ်နေသည် · Rendering');
  releaseResult();
  releaseCutPreview();
  let music = null, logo = null, input = null;
  try {
    if (state.music) ({ music, input = null } = await openMusic(state.music));
    if (state.logo) {
      logo = await createImageBitmap(state.logo, { resizeWidth: 320, resizeQuality: 'medium' })
        .catch(() => { throw new Error('Logo ပုံကို ဖတ်မရပါ · Cannot read the logo image.'); });
    }
    const job = { plan: state.plan, sources: state.sources, music, logo, mode: $('renderMode').value, onProgress: progress, signal };
    const began = performance.now();
    let result;
    try {
      result = await exportVideo(job);
    } catch (err) {
      if (!err.fallback) throw err;
      console.warn('Falling back to MediaRecorder:', err.message);
      stage('အချိန်နှင့်အမျှ ရိုက်ကူးနေသည် · Real-time recording');
      result = await recordVideo(job);
    }
    throwIfAborted(signal);
    showResult(result, (performance.now() - began) / 1000);
  } finally {
    input?.dispose();
    logo?.close();
  }
});

function showResult({ blob, config, duration, method }, took) {
  if (!blob.size) throw new Error('ထွက်လာတဲ့ ဖိုင် ဗလာဖြစ်နေပါတယ် · The output was empty. Try another render setting.');
  state.url = URL.createObjectURL(blob);
  const ext = blob.type.includes('webm') ? 'webm' : 'mp4';
  $('result').src = state.url;
  $('download').href = state.url;
  $('download').download = `tiktok-ad-${Date.now()}.${ext}`;
  $('resultInfo').textContent = `${ext.toUpperCase()} · ${config.width}x${config.height} · ${duration.toFixed(1)}s · ${mb(blob.size)} · ${took.toFixed(0)}s ကြာ · ${method === 'webcodecs' ? 'WebCodecs' : 'MediaRecorder'}`;
  $('formatWarn').hidden = ext !== 'webm';
  const file = new File([blob], `tiktok-ad.${ext}`, { type: blob.type });
  $('share').hidden = !navigator.canShare?.({ files: [file] });
  $('share').onclick = () => navigator.share({ files: [file] }).catch(fail);
  show('result');
}

$('again').onclick = () => {
  releaseResult();
  releaseCutPreview();
  [...state.uploads.keys()].forEach(removeUpload);
  closeSources(state.sources);
  state.sources = [];
  state.music = state.logo = null;
  $('music').value = $('logo').value = $('prompt').value = '';
  $('clearMusic').hidden = true;
  state.presets.clear();
  for (const b of $('presets').children) b.setAttribute('aria-pressed', 'false');
  forgetPlan();
  listFiles();
  clearError();
  show('home');
};

// ---------- start ----------
initSettings();
$('renderMode').value = lowEndDevice() ? 'lowmem' : 'standard';
$('insecure').hidden = isSecureContext;
updateSendNote();
$('boot').hidden = true;
show('home');
if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('./sw.js', import.meta.url)).catch(() => {});
