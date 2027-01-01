// Prepara los vídeos de "Esta es mi primera copa" antes de subirlos:
// comprueba que duran como mucho 30 s, saca una portada y, si pesan mucho (vídeos de la galería
// en alta calidad), los reduce a calidad tipo WhatsApp dentro del propio móvil.
import { MAX_VIDEO_SECONDS } from '../domain/model/Video.js';

const TOLERANCE = 0.7;               // margen de redondeo de la duración
const DIRECT_MAX = 9 * 1024 * 1024;  // hasta aquí se sube tal cual
const HARD_MAX = 15 * 1024 * 1024;   // límite de la carpeta en Supabase
const TARGET = { side: 720, videoBitsPerSecond: 1_400_000, audioBitsPerSecond: 96_000 };
const POSTER_SIDE = 540;

/** Formato de grabación que entiende este móvil (MP4 primero: se ve en iPhone y Android). */
export function recorderMimeType() {
  if (!window.MediaRecorder) return '';
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

const baseType = (type = '') => type.split(';')[0].trim() || 'video/mp4';
const SUPPORTED = ['video/mp4', 'video/webm', 'video/quicktime'];
/** Quita los "codecs=..." del tipo: Supabase compara el tipo exacto. */
export const cleanType = (blob) => new Blob([blob], { type: baseType(blob.type) });

const once = (el, ...events) => new Promise((resolve, reject) => {
  const ok = () => { off(); resolve(); };
  const ko = () => { off(); reject(new Error('No se pudo leer el vídeo.')); };
  const off = () => { events.forEach((e) => el.removeEventListener(e, ok)); el.removeEventListener('error', ko); };
  events.forEach((e) => el.addEventListener(e, ok));
  el.addEventListener('error', ko);
});

function fit(w, h, side) {
  const s = Math.min(1, side / Math.max(w, h));
  // Medidas pares: algunos codificadores no aceptan impares.
  return { width: Math.round((w * s) / 2) * 2, height: Math.round((h * s) / 2) * 2 };
}

/** Foto del fotograma actual de un <video> (portada). */
export async function snapshot(video, side = POSTER_SIDE) {
  const { width, height } = fit(video.videoWidth || 720, video.videoHeight || 1280, side);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').drawImage(video, 0, 0, width, height);
  const toBlob = (type, q) => new Promise((r) => canvas.toBlob(r, type, q));
  const webp = await toBlob('image/webp', 0.75);
  return webp?.type === 'image/webp' ? webp : toBlob('image/jpeg', 0.78);
}

/** Duración real (los WebM grabados en Android dicen "Infinity" hasta que se recorren). */
async function realDuration(video) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  video.currentTime = 1e9;
  await once(video, 'timeupdate', 'durationchange');
  const d = video.duration;
  video.currentTime = 0;
  return Number.isFinite(d) ? d : 0;
}

export function tooLongMessage(seconds) {
  return `El vídeo dura ${Math.round(seconds)} s y el máximo son ${MAX_VIDEO_SECONDS} s. Recórtalo en la galería o grábalo desde aquí.`;
}

/** Duración de un archivo de vídeo, para avisar antes de preparar nada. */
export async function probeDuration(file) {
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = URL.createObjectURL(file);
  try {
    await once(video, 'loadedmetadata');
    return await realDuration(video);
  } finally {
    URL.revokeObjectURL(video.src);
  }
}

/**
 * Vídeo de la galería. HAY QUE LLAMARLO DENTRO DEL TOQUE del botón (sin "await" antes):
 * el iPhone solo deja reproducir el vídeo con sonido (necesario para reducirlo) si empieza
 * con un toque del usuario. Devuelve `prepare(onProgress)`, que ya puede esperar.
 */
export function startGalleryVideo(file) {
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.src = URL.createObjectURL(file);
  Object.assign(video.style, { position: 'fixed', width: '2px', height: '2px', opacity: '0', pointerEvents: 'none', left: '-10px' });
  document.body.appendChild(video);

  // El sonido va a la grabación, no a los altavoces.
  let audio = null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const source = ctx.createMediaElementSource(video);
    const dest = ctx.createMediaStreamDestination();
    source.connect(dest);
    ctx.resume();
    audio = { ctx, dest };
  } catch (e) { console.warn('Sin audio para reducir el vídeo', e); video.muted = true; }
  const unlocked = video.play().then(() => video.pause()).catch(() => {});

  const cleanup = () => {
    video.pause();
    URL.revokeObjectURL(video.src);
    video.remove();
    audio?.ctx.close().catch(() => {});
  };

  return {
    async prepare(onProgress = () => {}) {
      try {
        await unlocked;
        if (video.readyState < 1) await once(video, 'loadedmetadata');
        const duration = await realDuration(video);
        if (duration > MAX_VIDEO_SECONDS + TOLERANCE) throw new Error(tooLongMessage(duration));

        // Portada: un fotograma de los primeros instantes.
        video.currentTime = Math.min(0.6, duration / 2);
        await once(video, 'seeked');
        const poster = await snapshot(video);
        const dims = fit(video.videoWidth, video.videoHeight, TARGET.side);
        const direct = { video: cleanType(file), poster, duration: Math.min(duration, MAX_VIDEO_SECONDS), ...fit(video.videoWidth, video.videoHeight, 4096) };

        const canSend = SUPPORTED.includes(baseType(file.type)) && file.size <= HARD_MAX;
        if (file.size <= DIRECT_MAX && canSend) return direct;

        try {
          const blob = await reencode(video, duration, dims, audio, onProgress);
          if (blob.size > HARD_MAX) throw new Error('demasiado grande');
          return { video: blob, poster, duration: Math.min(duration, MAX_VIDEO_SECONDS), ...dims };
        } catch (e) {
          console.warn('No se pudo reducir el vídeo', e);
          if (canSend) return direct;
          throw new Error('Este vídeo pesa demasiado y no se ha podido reducir. Prueba a grabarlo desde aquí.');
        }
      } finally {
        cleanup();
      }
    },
    cancel: cleanup,
  };
}

/** Reproduce el vídeo dentro de un lienzo más pequeño y lo vuelve a grabar. Tarda lo que dura el vídeo. */
async function reencode(video, duration, { width, height }, audio, onProgress) {
  const mimeType = recorderMimeType();
  if (!mimeType || !HTMLCanvasElement.prototype.captureStream) throw new Error('Este móvil no puede reducir vídeos.');
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx2d = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  audio?.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: TARGET.videoBitsPerSecond, audioBitsPerSecond: TARGET.audioBitsPerSecond });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });

  video.currentTime = 0;
  await once(video, 'seeked');
  ctx2d.drawImage(video, 0, 0, width, height);
  rec.start(1000);
  let running = true;
  const draw = () => {
    if (!running) return;
    ctx2d.drawImage(video, 0, 0, width, height);
    onProgress(Math.min(1, video.currentTime / duration));
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(draw); else requestAnimationFrame(draw);
  };
  await video.play();
  draw();
  await Promise.race([
    once(video, 'ended'),
    new Promise((r) => { video.addEventListener('timeupdate', () => { if (video.currentTime >= MAX_VIDEO_SECONDS + TOLERANCE) r(); }); }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('Tiempo agotado')), (duration + 15) * 1000)),
  ]).finally(() => { running = false; });
  video.pause();
  rec.stop();
  await stopped;
  onProgress(1);
  return new Blob(chunks, { type: baseType(mimeType) });
}
