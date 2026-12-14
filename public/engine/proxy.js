// Small 360p copy of all clips joined together, only for the AI to look at.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioSampleSource, AudioSample } from '../vendor/mediabunny.min.js';
import { eachFrame, videoElement, closeVideoElement } from './media.js';
import { mixAudio, RATE } from './audio.js';
import { ensureAac, supportedConfigs } from './capability.js';
import { makeCanvas } from './canvas.js';
import { recorderType } from './recorder.js';
import { throwIfAborted } from './export.js';

const MAX_BYTES = 14 * 1024 * 1024;
const FPS = 10; // Gemini samples about 1 fps, so this is plenty

function size(sources) {
  const portrait = sources[0].height >= sources[0].width;
  return portrait ? [360, 640] : [640, 360];
}
function contain(ctx, W, H, frame) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const s = Math.min(W / frame.w, H / frame.h);
  frame.draw(ctx, (W - frame.w * s) / 2, (H - frame.h * s) / 2, frame.w * s, frame.h * s);
}

export async function makeProxy(sources, onProgress, signal) {
  const total = sources.reduce((n, s) => n + s.duration, 0);
  const bitrate = Math.round(Math.min(600_000, (MAX_BYTES * 8) / total - 80_000));
  const [W, H] = size(sources);
  const native = sources.every((s) => s.decodable) && (await supportedConfigs('lowmem')).length;
  const blob = native ? await encodeProxy(sources, total, W, H, bitrate, onProgress, signal) : await recordProxy(sources, total, W, H, bitrate, onProgress, signal);
  if (blob.size > 15 * 1024 * 1024) throw new Error('Preview copy က 15 MB ကျော်နေပါတယ် · Preview copy is too large, use shorter clips');
  return blob;
}

async function encodeProxy(sources, total, W, H, bitrate, onProgress, signal) {
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d', { alpha: false });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 4 });
  output.addVideoTrack(video, { frameRate: FPS });

  const segments = [];
  let at = 0;
  for (const s of sources) {
    segments.push({ from: at, to: at + s.duration, start: 0, rate: 1, gain: 1, track: s.audio });
    at += s.duration;
  }
  let audio, mixer, audioTime = 0;
  if (sources.some((s) => s.audio)) {
    await ensureAac();
    audio = new AudioSampleSource({ codec: 'aac', bitrate: 64000 });
    output.addAudioTrack(audio);
    mixer = mixAudio(segments, total, null, true);
  }
  const feedAudio = async (until) => {
    while (mixer && audioTime < until) {
      const { value, done } = await mixer.next();
      if (done) { mixer = null; break; }
      const sample = new AudioSample({ data: value.data, format: 'f32-planar', numberOfChannels: 1, sampleRate: RATE, timestamp: value.time });
      await audio.add(sample);
      sample.close();
      audioTime = value.time + value.frames / RATE;
    }
  };

  try {
    await output.start();
    const frames = Math.floor(total * FPS);
    let n = 0, offset = 0;
    for (const source of sources) {
      const end = offset + source.duration;
      const count = Math.max(0, Math.min(frames, Math.ceil(end * FPS)) - n);
      const first = n;
      await eachFrame(source, count, (k) => Math.max(0, (first + k) / FPS - offset), async (k, frame) => {
        throwIfAborted(signal);
        contain(ctx, W, H, frame);
        await video.add((first + k) / FPS, 1 / FPS);
        if (k % 5 === 0) await feedAudio((first + k) / FPS + 0.5);
        onProgress?.((first + k + 1) / frames);
      });
      n += count;
      offset = end;
    }
    await feedAudio(total);
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  } finally {
    mixer?.return();
  }
}

async function recordProxy(sources, total, W, H, bitrate, onProgress, signal) {
  const mime = recorderType();
  if (!mime) throw new Error('This browser cannot process video. Please use a recent Chrome.');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const audio = new AudioContext();
  await audio.resume();
  const mix = audio.createMediaStreamDestination();
  const stream = canvas.captureStream(FPS);
  stream.addTrack(mix.stream.getAudioTracks()[0]);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate, audioBitsPerSecond: 64000 });
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  try {
    recorder.start(1000);
    recorder.pause();
    let done = 0;
    for (const s of sources) {
      const v = await videoElement(s.file);
      v.muted = false;
      audio.createMediaElementSource(v).connect(mix);
      try {
        await v.play();
        recorder.resume();
        while (!v.ended) {
          throwIfAborted(signal);
          contain(ctx, W, H, { w: v.videoWidth, h: v.videoHeight, draw: (c, x, y, w, h) => c.drawImage(v, x, y, w, h) });
          onProgress?.(Math.min(1, (done + v.currentTime) / total));
          await new Promise((r) => requestAnimationFrame(r));
        }
        recorder.pause();
      } finally {
        closeVideoElement(v);
      }
      done += s.duration;
    }
    const stopped = new Promise((r) => (recorder.onstop = r));
    recorder.stop();
    await stopped;
    return new Blob(chunks, { type: mime.split(';')[0] });
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    await audio.close().catch(() => {});
  }
}
