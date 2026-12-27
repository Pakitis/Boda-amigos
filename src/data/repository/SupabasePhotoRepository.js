import { PhotoRepository } from '../../domain/repository/PhotoRepository.js';
import { Photo } from '../../domain/model/Photo.js';

const BUCKET = 'fotos';
const COLUMNS = 'id,path,thumb_path,uploaded_by,uploaded_by_name,created_at,width,height';
const ext = (blob) => (blob.type === 'image/webp' ? 'webp' : 'jpg');

export class SupabasePhotoRepository extends PhotoRepository {
  constructor(api, realtime) { super(); this.api = api; this.realtime = realtime; }

  #toPhoto(r) {
    return new Photo({
      id: r.id,
      url: this.api.publicUrl(BUCKET, r.path),
      thumbUrl: this.api.publicUrl(BUCKET, r.thumb_path || r.path),
      uploadedBy: r.uploaded_by,
      uploadedByName: r.uploaded_by_name,
      createdAt: r.created_at,
      width: r.width,
      height: r.height,
    });
  }

  async page({ limit = 24, before, after, uploadedBy } = {}) {
    const q = new URLSearchParams({ select: COLUMNS, order: 'created_at.desc', limit: String(limit) });
    if (before) q.append('created_at', `lt.${before.toISOString()}`);
    if (after) q.append('created_at', `gt.${after.toISOString()}`);
    if (uploadedBy) q.append('uploaded_by', `eq.${uploadedBy}`);
    const rows = await this.api.get(`/rest/v1/photos?${q}`);
    return rows.map((r) => this.#toPhoto(r));
  }

  async stats() {
    return (await this.api.rpc('photo_stats')) || { photos: 0, people: 0 };
  }

  async add(token, { id = crypto.randomUUID(), full, thumb, width, height }) {
    const path = `${id}.${ext(full)}`;
    const thumbPath = `${id}_mini.${ext(thumb)}`;
    // Si un intento anterior se cortó a medias, el archivo ya existe: no es un error.
    const upload = (p, blob) => this.api.upload(BUCKET, p, blob).catch((e) => {
      if (!/exists|duplicate/i.test(e.message)) throw e;
    });
    await Promise.all([upload(path, full), upload(thumbPath, thumb)]);
    await this.api.rpc('add_photo', {
      p_token: token, p_path: path, p_thumb_path: thumbPath, p_width: width, p_height: height,
    });
  }

  /** Avisa al instante cuando alguien sube o borra una foto. */
  subscribe(listener) {
    if (!this.realtime) return () => {};
    return this.realtime.subscribe('photos', ({ type, record, old }) => {
      if (type === 'INSERT' && record) listener({ type: 'added', photo: this.#toPhoto(record) });
      if (type === 'DELETE' && old?.id) listener({ type: 'removed', id: old.id });
    });
  }

  async remove(token, photoId) {
    await this.api.rpc('delete_photo', { p_token: token, p_id: photoId });
  }

  async download(photo) {
    // "?descarga" hace que el service worker no la guarde en caché (para el ZIP).
    const res = await fetch(`${photo.url}?descarga=1`);
    if (!res.ok) throw new Error('No se pudo descargar una foto.');
    return res.blob();
  }
}
