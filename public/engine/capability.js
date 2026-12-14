import { canEncodeVideo, canEncodeAudio } from '../vendor/mediabunny.min.js';
import { hasWebCodecs } from './media.js';

export const lowEndDevice = () => (navigator.deviceMemory || 4) <= 4;

// Render modes: standard | lowmem | saver. Each list is tried in order.
export function ladder(mode) {
  const hd = (bitrate) => ({ width: 720, height: 1280, bitrate });
  const sd = { width: 540, height: 960, bitrate: 1_600_000 };
  if (mode === 'saver') return [sd, { width: 360, height: 640, bitrate: 900_000 }];
  return [hd(mode === 'lowmem' ? 3_500_000 : 6_000_000), hd(2_000_000), sd];
}
export async function supportedConfigs(mode) {
  if (!hasWebCodecs()) return [];
  const out = [];
  for (const c of ladder(mode)) if (await canEncodeVideo('avc', c)) out.push(c);
  return out;
}

let aacReady;
export async function ensureAac() {
  aacReady ||= (async () => {
    if (typeof AudioEncoder !== 'undefined' && (await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 128000 }))) return 'native';
    const { registerAacEncoder } = await import('../vendor/aac-encoder.min.js'); // ~1 MB, only when needed
    registerAacEncoder();
    return 'wasm';
  })();
  return aacReady;
}

export async function report() {
  const check = async (Kind, config) => {
    try { return typeof Kind !== 'undefined' && (await Kind.isConfigSupported(config)).supported; } catch { return false; }
  };
  const video = (codec, width, height) => ({ codec, width, height, bitrate: 2_000_000, framerate: 30 });
  return {
    webcodecs: hasWebCodecs(),
    'H.264 baseline encode 720x1280': await check(globalThis.VideoEncoder, video('avc1.42001f', 720, 1280)),
    'H.264 main encode 720x1280': await check(globalThis.VideoEncoder, video('avc1.4d001f', 720, 1280)),
    'H.264 high encode 720x1280': await check(globalThis.VideoEncoder, video('avc1.64001f', 720, 1280)),
    'H.264 encode 540x960': await check(globalThis.VideoEncoder, video('avc1.42001f', 540, 960)),
    'H.264 decode': await check(globalThis.VideoDecoder, { codec: 'avc1.64001f' }),
    'HEVC decode': await check(globalThis.VideoDecoder, { codec: 'hvc1.1.6.L93.B0' }),
    'AAC encode (native)': await check(globalThis.AudioEncoder, { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }),
    'MediaRecorder fallback': typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream,
    'Canvas 2D': !!document.createElement('canvas').getContext('2d'),
    'OffscreenCanvas': typeof OffscreenCanvas !== 'undefined',
    'AudioContext': typeof AudioContext !== 'undefined',
    'Video playback MP4 (H.264)': document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"') || false,
    'Video playback WebM': document.createElement('video').canPlayType('video/webm; codecs="vp8"') || false,
    'VP8 decode': await check(globalThis.VideoDecoder, { codec: 'vp8' }),
    'Recorder export formats': typeof MediaRecorder === 'undefined' ? 'none' : ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].filter((t) => MediaRecorder.isTypeSupported(t)).join(' | ') || 'none',
    'Secure context (HTTPS / localhost)': isSecureContext,
    'Wake Lock': 'wakeLock' in navigator,
    deviceMemory: navigator.deviceMemory ?? 'unknown',
    cores: navigator.hardwareConcurrency ?? 'unknown',
  };
}
