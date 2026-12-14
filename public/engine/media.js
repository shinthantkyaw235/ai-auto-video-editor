// Opening user files. Files stay on disk; mediabunny reads them in small pieces.
import { Input, BlobSource, ALL_FORMATS, VideoSampleSink } from '../vendor/mediabunny.min.js';

export const hasWebCodecs = () => typeof VideoDecoder !== 'undefined' && typeof VideoEncoder !== 'undefined';

export function videoElement(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = URL.createObjectURL(file);
    v.onloadeddata = () => resolve(v);
    v.onerror = () => { URL.revokeObjectURL(v.src); reject(new Error(`ဒီ format ကို ဖတ်မရပါ · Unsupported video: ${file.name || 'file'}`)); };
  });
}
export function closeVideoElement(v) {
  const url = v.src;
  v.pause();
  v.removeAttribute('src');
  v.load();
  URL.revokeObjectURL(url);
}

// -> [{ file, duration, width, height, input, video, audio, decodable }]
export async function openSource(file) {
  if (hasWebCodecs()) {
    let input;
    try {
      input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const video = await input.getPrimaryVideoTrack();
      if (video && (await video.canDecode())) {
        let audio = await input.getPrimaryAudioTrack();
        if (audio && !(await audio.canDecode())) audio = null;
        const duration = await input.computeDuration();
        if (!Number.isFinite(duration) || duration <= 0) throw new Error('bad duration');
        return {
          file, input, video, audio, decodable: true, duration,
          width: await video.getDisplayWidth(), height: await video.getDisplayHeight(),
        };
      }
    } catch (err) {
      console.warn('demux failed', err);
    }
    input?.dispose();
  }
  const el = await videoElement(file); // only the real-time fallback can use this file
  const source = { file, decodable: false, duration: el.duration, width: el.videoWidth, height: el.videoHeight };
  closeVideoElement(el);
  if (!Number.isFinite(source.duration) || source.duration <= 0 || !source.width) throw new Error(`ဗီဒီယို အရှည်/ပုံ ဖတ်မရပါ · Cannot read ${file.name}`);
  return source;
}
export async function openSources(files) {
  const out = [];
  try {
    for (const file of files) out.push(await openSource(file));
  } catch (err) {
    closeSources(out);
    throw err;
  }
  return out;
}
export const closeSources = (sources) => sources.forEach((s) => s.input?.dispose());

/* Calls onFrame(k, frame) for every requested timestamp, in order. Each decoded
   sample is closed right after use, so at most a few frames are alive at once. */
export async function eachFrame(source, count, timeAt, onFrame) {
  const sink = new VideoSampleSink(source.video);
  const first = await source.video.getFirstTimestamp();
  function* stamps() { for (let k = 0; k < count; k++) yield first + timeAt(k); }
  let k = 0;
  const frame = { w: source.width, h: source.height, sample: null, draw(ctx, x, y, w, h) { this.sample?.draw(ctx, x, y, w, h); } };
  let held = null; // reused when the decoder has nothing for a timestamp
  try {
    for await (const sample of sink.samplesAtTimestamps(stamps())) {
      if (sample) { held?.close(); held = sample; }
      frame.sample = held;
      await onFrame(k++, frame);
    }
  } finally {
    held?.close();
  }
}
