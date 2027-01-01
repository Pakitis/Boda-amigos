import { VideoRecorder } from './VideoRecorder.js';
import { startGalleryVideo, probeDuration, tooLongMessage } from './VideoProcessor.js';
import { MAX_VIDEO_SECONDS } from '../domain/model/Video.js';

/** Juego "Esta es mi primera copa": muro de vídeos, grabar, subir de la galería y borrar (admins). */
export class VideoService {
  /**
   * @param {import('../domain/repository/VideoRepository.js').VideoRepository} videos
   * @param {import('./AuthService.js').AuthService} auth
   * @param {import('./UploadService.js').UploadService} uploads  cola de subida de vídeos
   */
  constructor(videos, auth, uploads) {
    Object.assign(this, { videos, auth, uploads });
    this.maxSeconds = MAX_VIDEO_SECONDS;
  }

  page(options) { return this.videos.page(options); }
  subscribe(listener) { return this.videos.subscribe(listener); }

  canRecord() { return VideoRecorder.supported(); }
  createRecorder() { return new VideoRecorder(); }

  /** Comprueba la duración de un vídeo de la galería. @returns {Promise<string|null>} error o null */
  async check(file) {
    if (!file.type.startsWith('video/')) return 'Ese archivo no es un vídeo.';
    try {
      const d = await probeDuration(file);
      return d > MAX_VIDEO_SECONDS + 0.7 ? tooLongMessage(d) : null;
    } catch { return null; } // si no se puede leer aquí, se vuelve a comprobar al prepararlo
  }

  /** Vídeo de la galería: llamar dentro del toque en "Subir" (ver startGalleryVideo). */
  startGallery(file) { return startGalleryVideo(file); }

  /** Pone en cola un vídeo ya preparado; se sube en segundo plano (también sin conexión). */
  enqueue(data) { return this.uploads.add(data); }

  pending() { return this.uploads.pendingFor(this.auth.user.username); }

  /** Borra un vídeo (y su archivo): los administradores, cualquiera; los invitados, los suyos. */
  canDelete(video) {
    const me = this.auth.user;
    return !!me && (me.isAdmin || video.uploadedBy === me.username);
  }

  async remove(video) {
    if (!this.canDelete(video)) throw new Error('Solo puedes borrar tus propios vídeos.');
    await this.videos.remove(this.auth.token, video.id);
  }
}
