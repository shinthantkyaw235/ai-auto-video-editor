// Direct browser -> Google Gemini API calls. The key is sent only to Google, in a header.
import { geminiSchema, normalizePlan, toGlobalTimes } from './shared/plan.js';
import { SYSTEM_PROMPT } from './shared/prompt.js';

const HOST = 'https://generativelanguage.googleapis.com';
const KEY_STORE = 'adEditor.geminiKey';
const MODEL_STORE = 'adEditor.geminiModel';
export const MODELS = [
  ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite — မြန်၊ သက်သာ'],
  ['gemini-3.6-flash', 'Gemini 3.6 Flash'],
  ['gemini-3.8-flash', 'Gemini 3.8 Flash — အရည်အသွေးကောင်း'],
];
const MIME = { 'video/mp4': 'video/mp4', 'video/webm': 'video/webm', 'video/quicktime': 'video/mov', 'video/mov': 'video/mov', 'video/3gpp': 'video/3gpp', 'video/mpeg': 'video/mpeg', 'video/x-msvideo': 'video/avi', 'video/avi': 'video/avi', 'video/x-flv': 'video/x-flv', 'video/x-ms-wmv': 'video/wmv' };
const EXT = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/mov', '3gp': 'video/3gpp', mpeg: 'video/mpeg', mpg: 'video/mpeg', avi: 'video/avi' };
export const geminiMime = (file) => MIME[(file.type || '').split(';')[0]] || EXT[file.name?.split('.').pop().toLowerCase()] || null;

// ---------- local storage (only used when the user ticks "save") ----------
const read = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); return true; } catch { return false; } };
export const loadKey = () => read(KEY_STORE);
export const storeKey = (key) => write(KEY_STORE, key);
export const loadModel = () => read(MODEL_STORE);
export const storeModel = (m) => write(MODEL_STORE, m);

// ---------- errors ----------
const redact = (text, key) => (key ? String(text).split(key).join('***') : String(text)).replace(/AIza[\w-]{20,}/g, '***');

export function explain(status, body, key) {
  const e = body?.error || {};
  const raw = redact(e.message || '', key).slice(0, 300);
  const reasons = JSON.stringify(e.details || []);
  let message;
  if (/User location is not supported/i.test(raw)) message = 'သင့်တည်နေရာ/နိုင်ငံမှာ Gemini API ကို Google က ခွင့်မပြုပါ · Gemini API is not available in your location.';
  else if (/API_KEY_INVALID/.test(reasons) || /API key not valid|API key expired/i.test(raw) || status === 401) message = 'API key မမှန်ပါ သို့မဟုတ် သက်တမ်းကုန်ပါပြီ · Invalid or expired API key.';
  else if (status === 429) message = 'Quota/အကြိမ်ကန့်သတ်ချက် ပြည့်သွားပါပြီ၊ ခဏစောင့်ပြီး ပြန်စမ်းပါ · Quota or rate limit reached.';
  else if (status === 403) message = 'ဒီ API key ကို ခွင့်မပြုပါ (key restriction စစ်ပါ) · Permission denied for this key.';
  else if (status === 404 || /is not found for API version|not supported for generateContent|no longer available/i.test(raw)) message = 'ဒီ model ကို သုံးမရပါ၊ တခြား model ရွေးပါ · Unsupported or unavailable model.';
  else if (status >= 500) message = 'Google server အလုပ်များနေပါတယ်၊ ခဏနေ ပြန်စမ်းပါ · Gemini is overloaded or temporarily down.';
  else message = 'Gemini က request ကို လက်မခံပါ · Gemini rejected the request.';
  return Object.assign(new Error(raw ? `${message}\n(${status}: ${raw})` : `${message} (${status})`), { status });
}
const networkError = () => new Error('Google ဆီ ချိတ်ဆက်မရပါ၊ အင်တာနက်/VPN/firewall စစ်ပါ · Network error: could not reach Google.');
const cancelled = () => new DOMException('Cancelled', 'AbortError');

async function call(path, { key, method = 'GET', body, signal, headers = {}, timeout = 60000 }) {
  if (!key) throw new Error('Gemini API key ထည့်ပါ · Enter your Gemini API key first.');
  if (/[^\x21-\x7e]/.test(key)) throw new Error('API key ထဲမှာ မှားနေတဲ့ စာလုံး ပါနေပါတယ် · The API key has invalid characters.');
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop, { once: true });
  if (signal?.aborted) stop();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; stop(); }, timeout);
  try {
    let res, data;
    try {
      res = await fetch(HOST + path, {
        method, signal: controller.signal,
        headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      });
      data = await res.json().catch(() => ({}));
    } catch {
      if (signal?.aborted) throw cancelled();
      if (timedOut) throw new Error('Google က အချိန်ကြာလွန်းနေပါတယ် · The request timed out.');
      throw networkError();
    }
    if (!res.ok) throw explain(res.status, data, key);
    return { res, data };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

const modelPath = (model) => {
  if (!/^[a-z0-9._-]+$/i.test(model)) throw new Error('Model အမည် မမှန်ပါ · Invalid model name.');
  return `/v1beta/models/${model}:generateContent`;
};

// store:false asks Google not to log the request. Retried without it if the field is refused.
async function generate(model, body, options) {
  const send = (b) => call(modelPath(model), { ...options, method: 'POST', body: b });
  try {
    return (await send({ ...body, store: false })).data;
  } catch (err) {
    if (err.status === 400 && /Unknown name .{0,4}store/i.test(err.message)) return (await send(body)).data;
    throw err;
  }
}

// A tiny real request: checks key, model, region and quota together.
export async function testConnection(key, model) {
  await generate(model, { contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }] }, { key, timeout: 45000 });
}

// ---------- Files API (resumable upload) ----------
function sendBytes(url, blob, key, onProgress, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(cancelled());
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    xhr.open('POST', url);
    xhr.setRequestHeader('X-Goog-Upload-Offset', '0');
    xhr.setRequestHeader('X-Goog-Upload-Command', 'upload, finalize');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.file) resolve(data.file);
      else reject(explain(xhr.status, data, key));
    };
    xhr.onerror = () => reject(networkError());
    xhr.onabort = () => reject(cancelled());
    xhr.onloadend = () => signal?.removeEventListener('abort', stop);
    signal?.addEventListener('abort', stop, { once: true });
    xhr.send(blob);
  });
}

export async function uploadFile({ blob, mime, name, key, onProgress, signal }) {
  const { res } = await call('/upload/v1beta/files', {
    key, signal, method: 'POST', body: { file: { display_name: name } },
    headers: {
      'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(blob.size), 'X-Goog-Upload-Header-Content-Type': mime,
    },
  });
  const url = res.headers.get('x-goog-upload-url');
  if (!url || !url.startsWith(`${HOST}/`)) throw new Error('Upload URL မရပါ · Google did not return an upload address.');
  return sendBytes(url, blob, key, onProgress, signal);
}

export async function waitActive(file, key, signal) {
  const began = Date.now();
  while (file.state !== 'ACTIVE') {
    if (file.state === 'FAILED') throw new Error('Google က ဒီဗီဒီယိုကို မဖတ်နိုင်ပါ · Google could not process this video. Try the preview-copy option.');
    if (Date.now() - began > 5 * 60_000) throw new Error('ဗီဒီယို processing ကြာလွန်းပါတယ် · Video processing timed out.');
    await new Promise((r) => setTimeout(r, 3000));
    if (signal?.aborted) throw cancelled();
    file = (await call(`/v1beta/${file.name}`, { key, signal })).data;
  }
  return file;
}

export const deleteFile = (name, key) => call(`/v1beta/${name}`, { key, method: 'DELETE' }).catch(() => {});

// ---------- edit plan ----------
/* videos: uploaded File API objects, either one joined preview (joined = true)
   or one per source, in order. */
export async function requestPlan({ key, model, videos, joined, durations, prompt, signal }) {
  const total = durations.reduce((a, b) => a + b, 0);
  const perSource = !joined && durations.length > 1;
  const parts = [];
  let layout, at = 0;
  if (perSource) {
    videos.forEach((v, i) => parts.push({ text: `Video source ${i + 1}:` }, { fileData: { mimeType: v.mimeType, fileUri: v.uri } }));
    layout = `You received ${durations.length} separate videos.\n` + durations.map((d, i) => `source ${i + 1}: 0.00s to ${d.toFixed(2)}s`).join('\n') +
      '\nTIMESTAMP RULE: set "source" (1-based) on every clip, caption, effect and transition; all times are seconds from the start of THAT video.';
  } else {
    parts.push({ fileData: { mimeType: videos[0].mimeType, fileUri: videos[0].uri } });
    const lines = durations.map((d, i) => { const line = `source ${i + 1}: ${at.toFixed(2)}s to ${(at + d).toFixed(2)}s`; at += d; return line; });
    layout = `You received one video of ${total.toFixed(2)} seconds.\n${lines.join('\n')}\nTIMESTAMP RULE: all times are seconds on the timeline of this video.`;
  }
  parts.push({ text: `${layout}\n\nSeller's instruction:\n${prompt || 'Make an energetic product ad.'}` });

  const data = await generate(model, {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: geminiSchema(perSource), maxOutputTokens: 32768 },
  }, { key, signal, timeout: 5 * 60_000 });
  return parsePlan(data, durations, perSource);
}

export function parsePlan(data, durations, perSource) {
  const candidate = data?.candidates?.[0];
  if (!candidate) throw new Error(`AI က အဖြေ မပေးပါ · No answer from the AI${data?.promptFeedback?.blockReason ? ` (blocked: ${data.promptFeedback.blockReason})` : ''}.`);
  const text = (candidate.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  let raw;
  try { raw = JSON.parse(text); } catch {
    throw new Error(`AI ရဲ့ plan ကို ဖတ်မရပါ၊ ပြန်စမ်းပါ · The AI returned an invalid plan (${candidate.finishReason || 'unknown'}).`);
  }
  if (!raw || !Array.isArray(raw.clips) || !raw.clips.length) throw new Error('AI ရဲ့ plan မှာ cut မပါပါ၊ ပြန်စမ်းပါ · The AI plan has no cuts.');
  return normalizePlan(perSource ? toGlobalTimes(raw, durations) : raw, durations);
}
