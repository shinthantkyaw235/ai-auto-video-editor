// WebCodecs path: decode -> composite -> encode -> MP4, one frame at a time.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioSampleSource, AudioSample } from '../vendor/mediabunny.min.js';
import { buildTimeline, END } from './timeline.js';
import { createRenderer } from './renderer.js';
import { eachFrame } from './media.js';
import { mixAudio, detectBeats, RATE } from './audio.js';
import { ensureAac, supportedConfigs } from './capability.js';
import { loadFonts } from './captions.js';
import { makeCanvas, releaseScratch } from './canvas.js';

export const throwIfAborted = (signal) => { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError'); };

export function audioPlan(plan, timeline, sources) {
  const { fps } = timeline;
  return timeline.segments.map((s) => ({
    from: s.from / fps, to: s.to / fps, start: s.start, rate: s.rate,
    track: plan.audio.keepOriginal ? sources[s.src].audio : null,
    gain: s.rate < 0.6 || s.rate > 2.2 ? 0 : plan.audio.originalVolume, // pitched too far: mute
  }));
}

// Beat times on the OUTPUT timeline (music if given, else the original sound).
export async function findBeats(plan, timeline, sources, music) {
  if (!plan.effects.some((e) => e.type === 'punch_zoom')) return [];
  if (music) return detectBeats(music.track, timeline.duration);
  const beats = [];
  for (let src = 0; src < sources.length; src++) {
    if (!sources[src].audio) continue;
    for (const b of await detectBeats(sources[src].audio)) {
      for (const s of timeline.segments) {
        if (s.src === src && b >= s.start && b < s.end) beats.push(s.from / timeline.fps + (b - s.start) / s.rate);
      }
    }
  }
  return beats.sort((a, b) => a - b);
}

async function encode({ plan, sources, timeline, config, music, logo, mode, beats, onProgress, signal }) {
  const canvas = makeCanvas(config.width, config.height);
  const render = createRenderer(canvas, plan, timeline, { lowEnd: mode !== 'standard', logo, beats });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: config.bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: timeline.fps });

  const segments = audioPlan(plan, timeline, sources);
  const hasAudio = !!music || segments.some((s) => s.track && s.gain);
  let audio, mixer, audioTime = 0;
  if (hasAudio) {
    await ensureAac();
    audio = new AudioSampleSource({ codec: 'aac', bitrate: 128000 });
    output.addAudioTrack(audio);
    mixer = mixAudio(segments, timeline.duration, music && { ...music, gain: plan.audio.musicVolume });
  }

  const feedAudio = async (until) => {
    while (mixer && audioTime < until) {
      const { value, done } = await mixer.next();
      if (done) { mixer = null; break; }
      const sample = new AudioSample({ data: value.data, format: 'f32-planar', numberOfChannels: value.channels, sampleRate: RATE, timestamp: value.time });
      await audio.add(sample);
      sample.close();
      audioTime = value.time + value.frames / RATE;
    }
  };

  const fps = timeline.fps;
  let lastYield = performance.now();
  const emit = async (i, frame) => {
    throwIfAborted(signal);
    render(i, frame);
    await video.add(i / fps, 1 / fps); // resolves when the encoder can take more
    if (i % 15 === 0) await feedAudio(i / fps + 0.5);
    onProgress?.((i + 1) / timeline.frames);
    if (performance.now() - lastYield > 100) { // keep the UI and Cancel button alive
      await new Promise((r) => setTimeout(r));
      lastYield = performance.now();
    }
  };

  try {
    await output.start();
    for (let i = 0; i < timeline.body; ) {
      const index = timeline.clip[i];
      let j = i;
      while (j < timeline.body && timeline.clip[j] === index) j++;
      const source = sources[plan.clips[index].src];
      const from = i;
      await eachFrame(source, j - i, (k) => Math.min(timeline.time[from + k], source.duration - 0.01), (k, frame) => emit(from + k, frame));
      i = j;
    }
    for (let i = timeline.body; i < timeline.frames; i++) if (timeline.clip[i] === END) await emit(i, null);
    await feedAudio(timeline.duration);
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  } finally {
    mixer?.return();
  }
}

/* Tries 720p, then lower bitrate, then 540x960. Throws err.fallback = true when
   the caller should use the MediaRecorder path instead. */
export async function exportVideo({ plan, sources, music = null, logo = null, mode = 'standard', onProgress, onStatus, signal }) {
  const fail = (message) => Object.assign(new Error(message), { fallback: true });
  if (!sources.every((s) => s.decodable)) throw fail('This video format cannot be decoded with WebCodecs');
  const configs = await supportedConfigs(mode);
  if (!configs.length) throw fail('H.264 encoding is not supported');
  await loadFonts();
  const timeline = buildTimeline(plan);
  if (!timeline.body) throw new Error('The plan has no footage');
  const beats = mode === 'saver' ? [] : await findBeats(plan, timeline, sources, music);
  throwIfAborted(signal);
  let last;
  for (const config of configs) {
    try {
      onStatus?.(`${config.width}x${config.height}`);
      const blob = await encode({ plan, sources, timeline, config, music, logo, mode, beats, onProgress, signal });
      return { blob, config, duration: timeline.duration, method: 'webcodecs' };
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('encode failed', config, err);
      last = err;
    } finally {
      releaseScratch();
    }
  }
  throw fail(last?.message || 'Encoding failed');
}
