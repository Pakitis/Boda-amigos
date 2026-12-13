import { compressImage } from './ImageCompressor.js';

export class PhotoService {
  /**
   * @param {import('../domain/repository/PhotoRepository.js').PhotoRepository} photos
   * @param {import('./AuthService.js').AuthService} auth
   * @param {import('./WeddingService.js').WeddingService} wedding
   */
  constructor(photos, auth, wedding) {
    this.photos = photos;
    this.auth = auth;
    this.wedding = wedding;
  }

  list() { return this.photos.list(); }

  /** Sube varias fotos; `onProgress(hechas, total)` para la barra de progreso. */
  async upload(files, onProgress = () => {}) {
    let done = 0, failed = 0;
    for (const file of files) {
      try {
        const images = await compressImage(file);
        await this.photos.add(this.auth.token, images);
      } catch (e) {
        console.error(e);
        failed++;
      }
      onProgress(++done, files.length);
    }
    return { uploaded: done - failed, failed };
  }

  async remove(photoId) {
    if (!this.auth.isAdmin) throw new Error('Solo los administradores pueden borrar fotos.');
    await this.photos.remove(this.auth.token, photoId);
  }

  canDownloadAll() {
    return this.auth.isAdmin && this.wedding.isOver();
  }

  /** Genera y descarga un .zip con todas las fotos, nombradas por invitado. */
  async downloadZip(onProgress = () => {}) {
    if (!this.auth.isAdmin) throw new Error('Solo los administradores pueden descargar el álbum.');
    if (!this.wedding.isOver()) throw new Error('El álbum se podrá descargar cuando termine la boda.');
    const JSZip = window.JSZip;
    const zip = new JSZip();
    const photos = (await this.list()).sort((a, b) => a.createdAt - b.createdAt);
    const counters = {};
    let done = 0;
    for (const photo of photos) {
      const who = slug(photo.uploadedByName) || 'invitado';
      counters[who] = (counters[who] || 0) + 1;
      const n = String(counters[who]).padStart(3, '0');
      try {
        zip.folder(who).file(`${who}_${n}.jpg`, await this.photos.download(photo));
      } catch (e) { console.error(e); }
      onProgress(++done, photos.length);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fotos-boda-${slug(this.wedding.config.coupleNames)}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    return photos.length;
  }
}

export function slug(text = '') {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
