import { MAX_VIDEO_SECONDS } from '../domain/model/Video.js';
import { recorderMimeType, cleanType, snapshot } from './VideoProcessor.js';

/** Medidas reales y un fotograma del vídeo ya grabado. */
async function describe(blob, duration) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = URL.createObjectURL(blob);
  const wait = (ev) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), 3000);
    v.addEventListener(ev, () => { clearTimeout(t); resolve(); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(t); reject(new Error('error')); }, { once: true });
  });
  try {
    await wait('loadedmetadata');
    v.currentTime = Math.min(0.6, duration / 2);
    await wait('seeked');
    return { width: v.videoWidth, height: v.videoHeight, poster: v.videoWidth ? await snapshot(v) : null };
  } finally {
    URL.revokeObjectURL(v.src);
  }
}

/** Graba desde la cámara del móvil (máximo 30 s), ya en calidad ligera para subir rápido. */
export class VideoRecorder {
  static supported() {
    return Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && recorderMimeType());
  }

  /** Enciende la cámara ('user' = frontal, 'environment' = trasera). */
  async open(facingMode = 'user') {
    this.close();
    this.facingMode = facingMode;
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30, max: 30 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    return this.stream;
  }

  /**
   * Empieza a grabar. `preview` es el <video> con la cámara (de él sale la portada).
   * `onTick(segundos)` mientras graba; se para sola a los 30 s.
   */
  start(preview, { onTick = () => {}, onAutoStop = () => {} } = {}) {
    const mimeType = recorderMimeType();
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: 1_400_000, audioBitsPerSecond: 96_000 });
    this.recorder.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.stopped = new Promise((r) => { this.recorder.onstop = r; });
    this.recorder.start(500);
    this.startedAt = performance.now();
    this.poster = null;
    setTimeout(async () => { try { this.poster = await snapshot(preview); } catch { /* sin portada */ } }, 700);
    this.timer = setInterval(() => {
      const s = (performance.now() - this.startedAt) / 1000;
      onTick(Math.min(s, MAX_VIDEO_SECONDS));
      if (s >= MAX_VIDEO_SECONDS) onAutoStop();
    }, 100);
  }

  get recording() { return this.recorder?.state === 'recording'; }

  /** Para la grabación y devuelve el vídeo listo para subir. */
  async stop(preview) {
    clearInterval(this.timer);
    if (!this.recorder || this.recorder.state === 'inactive') return null;
    const duration = Math.min((performance.now() - this.startedAt) / 1000, MAX_VIDEO_SECONDS);
    this.recorder.stop();
    await this.stopped;
    const video = cleanType(new Blob(this.chunks, { type: this.recorder.mimeType || recorderMimeType() }));
    // Medidas y portada sacadas del propio vídeo grabado (ya girado como se verá).
    const info = await describe(video, duration).catch(() => null);
    const poster = info?.poster || this.poster || await snapshot(preview);
    const width = Math.round(info?.width || preview?.videoWidth || 720);
    const height = Math.round(info?.height || preview?.videoHeight || 1280);
    return { video, poster, duration, width, height };
  }

  close() {
    clearInterval(this.timer);
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}
