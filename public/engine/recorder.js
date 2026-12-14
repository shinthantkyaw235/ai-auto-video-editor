// Last-resort path: play the sources in <video> elements and record the canvas in real time.
import { buildTimeline, END } from './timeline.js';
import { createRenderer } from './renderer.js';
import { videoElement, closeVideoElement } from './media.js';
import { loadFonts } from './captions.js';
import { releaseScratch } from './canvas.js';
import { throwIfAborted } from './export.js';

// Bare 'video/mp4' is last: Chrome may put VP9/Opus inside it, which many apps reject.
export function recorderType() {
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
    .find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
}

const once = (el, event) => new Promise((r) => el.addEventListener(event, r, { once: true }));
async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.04) return;
  const done = once(v, 'seeked');
  v.currentTime = t;
  await done;
}

// The canvas must be in the DOM-capable HTMLCanvasElement form for captureStream.
// Only one source <video> is open at a time, to keep memory low.
export async function recordVideo({ plan, sources, music = null, logo = null, mode = 'lowmem', onProgress, signal }) {
  const mime = recorderType();
  if (!mime) throw new Error('ဒီ browser က ဗီဒီယို မထုတ်နိုင်ပါ · This browser cannot create video. Use a recent Chrome.');
  await loadFonts();
  const timeline = buildTimeline(plan);
  const canvas = document.createElement('canvas');
  canvas.width = mode === 'saver' ? 360 : 540;
  canvas.height = mode === 'saver' ? 640 : 960;
  const render = createRenderer(canvas, plan, timeline, { lowEnd: mode !== 'standard', logo });
  const audio = new AudioContext();
  await audio.resume();
  const mix = audio.createMediaStreamDestination();
  const original = audio.createGain();
  original.gain.value = plan.audio.keepOriginal ? plan.audio.originalVolume : 0;
  original.connect(mix);
  let video = null, node = null, musicEl, recorder, stream;
  const closeCurrent = () => {
    node?.disconnect();
    if (video) closeVideoElement(video);
    video = node = null;
  };
  const open = async (src) => {
    closeCurrent();
    video = await videoElement(sources[src].file);
    video.muted = false;
    node = audio.createMediaElementSource(video);
    node.connect(original);
  };
  try {
    if (music) {
      musicEl = new Audio(URL.createObjectURL(music.file));
      musicEl.loop = true;
      const gain = audio.createGain();
      gain.gain.value = plan.audio.musicVolume;
      audio.createMediaElementSource(musicEl).connect(gain).connect(mix);
    }
    stream = canvas.captureStream(timeline.fps);
    stream.addTrack(mix.stream.getAudioTracks()[0]);
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: mode === 'saver' ? 1_200_000 : 2_500_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    let index = -1, openSrc = -1;
    const frame = { w: 1, h: 1, draw(ctx, x, y, w, h) { ctx.drawImage(video, x, y, w, h); } };
    openSrc = plan.clips[0].src;
    await open(openSrc);
    await seek(video, plan.clips[0].start);
    recorder.start(1000);
    await musicEl?.play();
    let i = 0, start = performance.now();
    while (i < timeline.frames) {
      throwIfAborted(signal);
      const clip = timeline.clip[i];
      if (clip !== END) {
        if (clip !== index) { // pause the clock while seeking to the next cut
          const before = performance.now();
          video?.pause();
          recorder.pause();
          musicEl?.pause();
          index = clip;
          if (plan.clips[clip].src !== openSrc) { openSrc = plan.clips[clip].src; await open(openSrc); }
          await seek(video, timeline.time[i]);
          frame.w = video.videoWidth;
          frame.h = video.videoHeight;
          recorder.resume();
          await musicEl?.play();
          start += performance.now() - before;
        }
        if (timeline.frozen[i]) video.pause();
        else {
          const rate = Math.max(0.25, Math.min(4, plan.clips[clip].speed));
          if (video.playbackRate !== rate) video.playbackRate = rate;
          if (video.paused) await video.play().catch(() => {});
          if (Math.abs(video.currentTime - timeline.time[i]) > 0.35) video.currentTime = timeline.time[i];
        }
        render(i, frame);
      } else {
        video?.pause();
        render(i, null);
      }
      onProgress?.((i + 1) / timeline.frames);
      await new Promise((r) => requestAnimationFrame(r));
      i = Math.max(i, Math.floor(((performance.now() - start) / 1000) * timeline.fps));
    }
    const stopped = once(recorder, 'stop');
    recorder.stop();
    await stopped;
    return { blob: new Blob(chunks, { type: mime.split(';')[0] }), config: { width: canvas.width, height: canvas.height }, duration: timeline.duration, method: 'mediarecorder' };
  } finally {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream?.getTracks().forEach((t) => t.stop());
    closeCurrent();
    if (musicEl) { musicEl.pause(); URL.revokeObjectURL(musicEl.src); }
    await audio.close().catch(() => {});
    releaseScratch();
  }
}
