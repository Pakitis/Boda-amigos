import { compressImage } from './ImageCompressor.js';
import { loadLibrary } from './LibraryLoader.js';

const UPLOAD_PARALLEL = 3;
const DOWNLOAD_PARALLEL = 6;
const ZIP_PART = 200;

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

  /** Fotos de una en una página (más recientes primero). */
  page(options) { return this.photos.page(options); }

  stats() { return this.photos.stats(); }

  /** Sube varias fotos a la vez (3 en paralelo); `onProgress(hechas, total)` para el progreso. */
  async upload(files, onProgress = () => {}) {
    let done = 0, failed = 0, next = 0;
    const worker = async () => {
      while (next < files.length) {
        const file = files[next++];
        try {
          await this.photos.add(this.auth.token, await compressImage(file));
        } catch (e) {
          console.error(e);
          failed++;
        }
        onProgress(++done, files.length);
      }
    };
    await Promise.all(Array.from({ length: Math.min(UPLOAD_PARALLEL, files.length) }, worker));
    return { uploaded: done - failed, failed };
  }

  async remove(photoId) {
    if (!this.auth.isAdmin) throw new Error('Solo los administradores pueden borrar fotos.');
    await this.photos.remove(this.auth.token, photoId);
  }

  canDownloadAll() {
    return this.auth.isAdmin && this.wedding.isOver();
  }

  /** Todas las fotos, de la más antigua a la más reciente (para el ZIP). */
  async all() {
    const list = [];
    let before;
    for (;;) {
      const page = await this.photos.page({ limit: 500, before });
      list.push(...page);
      if (page.length < 500) break;
      before = page[page.length - 1].createdAt;
    }
    return list.reverse();
  }

  /** Cuántos ZIP hacen falta (cada uno con ZIP_PART fotos, para no agotar la memoria del móvil). */
  async zipParts() {
    this.#checkZip();
    this.allPhotos = await this.all();
    return { photos: this.allPhotos.length, parts: Math.ceil(this.allPhotos.length / ZIP_PART) };
  }

  /** Genera y descarga la parte `part` (empezando en 1) del álbum, con carpetas por invitado. */
  async downloadZip(part, onProgress = () => {}) {
    this.#checkZip();
    const photos = this.allPhotos ?? await this.all();
    const JSZip = await loadLibrary('lib/jszip.min.js', 'JSZip');
    const zip = new JSZip();

    // Numeración por invitado contando todo el álbum, para que no se repitan nombres entre partes.
    const numbers = new Map(), counters = {};
    for (const p of photos) {
      const who = slug(p.uploadedByName) || 'invitado';
      counters[who] = (counters[who] || 0) + 1;
      numbers.set(p.id, `${who}/${who}_${String(counters[who]).padStart(3, '0')}`);
    }

    const slice = photos.slice((part - 1) * ZIP_PART, part * ZIP_PART);
    let done = 0, next = 0;
    const worker = async () => {
      while (next < slice.length) {
        const photo = slice[next++];
        try {
          const blob = await this.photos.download(photo);
          const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
          zip.file(`${numbers.get(photo.id)}.${ext}`, blob);
        } catch (e) { console.error(e); }
        onProgress(++done, slice.length);
      }
    };
    await Promise.all(Array.from({ length: DOWNLOAD_PARALLEL }, worker));

    // Las fotos ya están comprimidas: guardarlas sin volver a comprimir es mucho más rápido.
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    const total = Math.ceil(photos.length / ZIP_PART);
    const name = `fotos-boda-${slug(this.wedding.config.coupleNames)}${total > 1 ? `-parte-${part}-de-${total}` : ''}.zip`;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    return slice.length;
  }

  #checkZip() {
    if (!this.auth.isAdmin) throw new Error('Solo los administradores pueden descargar el álbum.');
    if (!this.wedding.isOver()) throw new Error('El álbum se podrá descargar cuando termine la boda.');
  }
}

export function slug(text = '') {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
