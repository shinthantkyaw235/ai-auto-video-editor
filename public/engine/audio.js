// Streaming audio: decode, resample and mix in 0.1 s chunks. Never holds a whole track.
import { AudioSampleSink } from '../vendor/mediabunny.min.js';

export const RATE = 48000;
const CHUNK = 4800;

// Transparent below 0.9, then bends smoothly towards 1 so loud mixes do not clip.
export function softLimit(x) {
  const a = Math.abs(x);
  return a <= 0.9 ? x : Math.sign(x) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1));
}

// Sequential reader with linear interpolation.
class Reader {
  constructor(track, start, end) {
    this.iterator = new AudioSampleSink(track).samples(start, end);
    this.buf = null;
    this.done = false;
  }
  async load() {
    const { value, done } = await this.iterator.next();
    if (done) { this.done = true; this.buf = null; return; }
    const channels = [];
    for (let c = 0; c < Math.min(2, value.numberOfChannels); c++) {
      const data = new Float32Array(value.numberOfFrames);
      value.copyTo(data, { planeIndex: c, format: 'f32-planar' });
      channels.push(data);
    }
    this.buf = { t: value.timestamp, rate: value.sampleRate, n: value.numberOfFrames, l: channels[0], r: channels[1] || channels[0] };
    value.close();
  }
  needs(t) { return !this.done && (!this.buf || t >= this.buf.t + this.buf.n / this.buf.rate); }
  // Adds the sample at time t into out[i] / out[i + offset].
  mix(t, out, i, offset, gain) {
    const b = this.buf;
    if (!b || t < b.t) return;
    const x = (t - b.t) * b.rate;
    const a = Math.floor(x), f = x - a, z = Math.min(a + 1, b.n - 1);
    if (a >= b.n) return;
    out[i] += (b.l[a] + (b.l[z] - b.l[a]) * f) * gain;
    out[i + offset] += (b.r[a] + (b.r[z] - b.r[a]) * f) * gain;
  }
  close() { this.iterator.return?.(); this.buf = null; }
}

/* segments: [{ from, to (output seconds), track, start, rate, gain }]
   music: { track, duration, gain } | null
   Yields planar stereo Float32Array chunks (reused buffer: consume before next()). */
export async function* mixAudio(segments, seconds, music = null, mono = false) {
  const total = Math.round(seconds * RATE);
  const out = new Float32Array(CHUNK * 2);
  let seg = 0, reader = null, musicReader = null, musicBase = 0;
  try {
    for (let pos = 0; pos < total; pos += CHUNK) {
      const n = Math.min(CHUNK, total - pos);
      out.fill(0);
      for (let i = 0; i < n; i++) {
        const t = (pos + i) / RATE;
        while (seg < segments.length && t >= segments[seg].to) { reader?.close(); reader = null; seg++; }
        const s = segments[seg];
        if (s?.track && s.gain > 0 && t >= s.from) {
          reader ||= new Reader(s.track, s.start, s.start + (s.to - s.from) * s.rate + 0.2);
          const st = s.start + (t - s.from) * s.rate;
          while (reader.needs(st)) await reader.load();
          const fade = Math.min(1, (t - s.from) * 100, (s.to - t) * 100); // 10 ms, avoids clicks
          reader.mix(st, out, i, CHUNK, s.gain * Math.max(0, fade));
        }
        if (music) {
          let mt = t - musicBase;
          if (mt >= music.duration) { musicBase += music.duration; mt = t - musicBase; musicReader?.close(); musicReader = null; }
          musicReader ||= new Reader(music.track, 0, music.duration);
          while (musicReader.needs(mt)) await musicReader.load();
          musicReader.mix(mt, out, i, CHUNK, music.gain * Math.min(1, (seconds - t) * 2));
        }
      }
      for (let i = 0; i < out.length; i++) out[i] = softLimit(out[i]);
      if (mono) {
        const m = new Float32Array(n);
        for (let i = 0; i < n; i++) m[i] = (out[i] + out[i + CHUNK]) / 2;
        yield { data: m, frames: n, channels: 1, time: pos / RATE };
      } else {
        const data = n === CHUNK ? out : new Float32Array([...out.subarray(0, n), ...out.subarray(CHUNK, CHUNK + n)]);
        yield { data, frames: n, channels: 2, time: pos / RATE };
      }
    }
  } finally {
    reader?.close();
    musicReader?.close();
  }
}

// Simple onset detector on a track: returns beat times in seconds.
export async function detectBeats(track, maxSeconds = 120) {
  const beats = [], history = [];
  let sum = 0, count = 0, at = 0, last = -1;
  for await (const sample of new AudioSampleSink(track).samples(0, maxSeconds)) {
    const data = new Float32Array(sample.numberOfFrames);
    sample.copyTo(data, { planeIndex: 0, format: 'f32-planar' });
    const hop = Math.round(sample.sampleRate * 0.046);
    for (let i = 0; i < data.length; i++) {
      sum += data[i] * data[i];
      if (++count === 1) at = sample.timestamp + i / sample.sampleRate;
      if (count < hop) continue;
      const energy = sum / count;
      const average = history.reduce((a, b) => a + b, 0) / (history.length || 1);
      if (history.length > 8 && energy > average * 1.5 && energy > 0.001 && at - last > 0.3) { beats.push(at); last = at; }
      history.push(energy);
      if (history.length > 22) history.shift();
      sum = 0;
      count = 0;
    }
    sample.close();
  }
  return beats;
}
