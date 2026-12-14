import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioSampleSource, AudioSample } from './vendor/mediabunny.min.js';
import { report, lowEndDevice, supportedConfigs, ensureAac } from './engine/capability.js';
import { openSources, closeSources } from './engine/media.js';
import { exportVideo } from './engine/export.js';
import { recordVideo } from './engine/recorder.js';
import { buildTimeline } from './engine/timeline.js';
import { loadFonts } from './engine/captions.js';
import { makeCanvas } from './engine/canvas.js';
import { keepAwake, letSleep } from './engine/wake.js';
import { TRANSITIONS, EFFECTS, spreadWords } from './shared/plan.js';

const $ = (id) => document.getElementById(id);
$('mode').value = lowEndDevice() ? 'lowmem' : 'standard';

// Synthesises a 10 s landscape clip with a beeping soundtrack (no upload needed).
async function sampleClip() {
  const [w, h] = [1280, 720];
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d', { alpha: false });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 3_000_000, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: 30 });
  await ensureAac();
  const audio = new AudioSampleSource({ codec: 'aac', bitrate: 96000 });
  output.addAudioTrack(audio);
  await output.start();
  const colors = ['#1d4ed8', '#047857', '#b45309', '#7c3aed', '#be123c'];
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = colors[Math.floor(i / 60)];
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(w / 2 + Math.sin(i / 20) * 300, h / 2, 140, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.font = 'bold 90px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PRODUCT ${(i / 30).toFixed(1)}s`, w / 2, 120);
    await video.add(i / 30, 1 / 30);
    if (i % 30 === 0) {
      const data = new Float32Array(48000);
      for (let n = 0; n < 48000; n++) data[n] = n % 24000 < 3000 ? Math.sin((n / 48000) * 2 * Math.PI * 440) * 0.3 : 0;
      const sample = new AudioSample({ data, format: 'f32-planar', numberOfChannels: 1, sampleRate: 48000, timestamp: i / 30 });
      await audio.add(sample);
      sample.close();
    }
  }
  await output.finalize();
  return new File([output.target.buffer], 'sample.mp4', { type: 'video/mp4' });
}

// Uses every effect, transition and caption style once.
function samplePlan(duration) {
  const d = Math.min(duration, 10);
  const count = TRANSITIONS.length + 1;
  const part = d / count;
  const clips = Array.from({ length: count }, (_, i) => ({ src: 0, start: i * part, end: (i + 1) * part, speed: 1 }));
  const lines = ['ဒီနေ့ အထူးလျှော့ဈေး', 'Brand new arrival', 'အရည်အသွေး ကောင်းမွန်ပါတယ်', 'Feel the difference', 'အိမ်တိုင်ရာရောက် ပို့ပေးပါတယ်', 'Limited stock today'];
  const styles = ['bold_white', 'bold_yellow', 'karaoke', 'pop', 'boxed', 'gradient'];
  const captions = lines.map((text, i) => {
    const start = (i * d) / 6 + 0.05, end = ((i + 1) * d) / 6 - 0.05;
    return { src: 0, start, end, text, style: styles[i], words: spreadWords(text, start, end) };
  });
  const effects = EFFECTS.map((type, i) => {
    const at = (i % count) * part;
    return { type, src: 0, start: at + 0.1 * part, end: at + 0.9 * part, params: { strength: 0.7 } };
  });
  const transitions = TRANSITIONS.map((type, i) => ({ type, src: 0, at: (i + 1) * part, duration: 0.3 }));
  return { clips, captions, effects, transitions, audio: { keepOriginal: true, originalVolume: 1, musicVolume: 0.35 }, global: { colorGrade: 'vivid', bgBlurFill: true }, cta: 'အခုပဲ မှာယူပါ · Order now' };
}

const mb = (n) => `${(n / 1048576).toFixed(0)} MB`;

$('run').onclick = async () => {
  $('run').disabled = true;
  $('out').hidden = $('download').hidden = true;
  const lines = [];
  const log = (k, v) => { lines.push(`${k}: ${v === true ? '✅' : v === false ? '❌' : v}`); $('report').textContent = lines.join('\n'); };
  let sources = [], timer;
  await keepAwake();
  try {
    log('User agent', navigator.userAgent);
    for (const [k, v] of Object.entries(await report())) log(k, v);
    log('Effects / transitions in this test', `${EFFECTS.length} / ${TRANSITIONS.length}`);
    await loadFonts();
    log('Burmese font loaded', true);
    const mode = $('mode').value;
    const own = $('file').files[0];
    const canEncode = (await supportedConfigs(mode)).length > 0;
    if (!own && !canEncode) throw new Error('No H.264 encoder to make the sample. Choose your own video and tick the fallback box.');
    $('status').textContent = own ? 'ဖတ်နေသည်…' : 'နမူနာ ဗီဒီယို ဖန်တီးနေသည်…';
    const t0 = performance.now();
    sources = await openSources([own || (await sampleClip())]);
    log(own ? 'Open own file' : 'Make 10s sample', `${((performance.now() - t0) / 1000).toFixed(1)}s`);

    const plan = samplePlan(sources[0].duration);
    let peakHeap = performance.memory?.usedJSHeapSize || 0;
    timer = setInterval(() => { peakHeap = Math.max(peakHeap, performance.memory?.usedJSHeapSize || 0); }, 200);
    const job = { plan, sources, mode, onProgress: (p) => ($('bar').value = p) };
    $('status').textContent = 'Rendering…';
    const t1 = performance.now();
    let result;
    if ($('forceRecorder').checked) result = await recordVideo(job);
    else {
      try { result = await exportVideo(job); } catch (err) {
        if (!err.fallback) throw err;
        log('WebCodecs failed', err.message);
        result = await recordVideo(job);
      }
    }
    const took = (performance.now() - t1) / 1000;
    const { width, height } = result.config;
    const timeline = buildTimeline(plan);
    log('Method', result.method);
    log('Output', `${width}x${height}, ${result.duration.toFixed(1)}s, ${timeline.frames} frames, ${mb(result.blob.size)}`);
    log('Render time', `${took.toFixed(1)}s (${(timeline.frames / took).toFixed(1)} fps, ${(took / result.duration).toFixed(2)}x real time)`);
    log('Estimated time for 30s video', `${((took / result.duration) * 30).toFixed(0)}s`);
    // Estimate: compositing canvases (RGBA) + ~10 decoded YUV frames + ~8 encoder frames + output file twice.
    const canvases = width * height * 4 * 5;
    const frames = sources[0].width * sources[0].height * 1.5 * 10 + width * height * 1.5 * 8;
    log('Peak JS heap (measured)', peakHeap ? mb(peakHeap) : 'not available');
    log('Peak memory estimate (heap + canvases + video frames + file)', mb(peakHeap + canvases + frames + result.blob.size * 2));
    const url = URL.createObjectURL(result.blob);
    $('out').src = url;
    $('download').href = url;
    $('download').download = result.blob.type.includes('webm') ? 'test.webm' : 'test.mp4';
    $('out').hidden = $('download').hidden = false;
    $('status').textContent = 'ပြီးပါပြီ ✅';
    window.testResult = { url, blob: result.blob, took };
  } catch (err) {
    console.error(err);
    log('ERROR', err.message);
    $('status').textContent = '❌';
    window.testResult = { error: err.message };
  } finally {
    clearInterval(timer);
    closeSources(sources);
    await letSleep();
    $('run').disabled = false;
  }
};
$('copy').onclick = () => navigator.clipboard.writeText($('report').textContent);
