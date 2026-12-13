import { PhotoRepository } from '../../domain/repository/PhotoRepository.js';
import { Photo } from '../../domain/model/Photo.js';

const BUCKET = 'fotos';

export class SupabasePhotoRepository extends PhotoRepository {
  constructor(api) { super(); this.api = api; }

  async list() {
    const rows = await this.api.select('photos', 'order=created_at.desc');
    return rows.map((r) => new Photo({
      id: r.id,
      url: this.api.publicUrl(BUCKET, r.path),
      thumbUrl: this.api.publicUrl(BUCKET, r.thumb_path || r.path),
      uploadedBy: r.uploaded_by,
      uploadedByName: r.uploaded_by_name,
      createdAt: r.created_at,
    }));
  }

  async add(token, { full, thumb }) {
    const id = crypto.randomUUID();
    const path = `${id}.jpg`;
    const thumbPath = `${id}_mini.jpg`;
    await this.api.upload(BUCKET, path, full);
    await this.api.upload(BUCKET, thumbPath, thumb);
    await this.api.rpc('add_photo', { p_token: token, p_path: path, p_thumb_path: thumbPath });
  }

  async remove(token, photoId) {
    await this.api.rpc('delete_photo', { p_token: token, p_id: photoId });
  }

  async download(photo) {
    const res = await fetch(photo.url);
    if (!res.ok) throw new Error('No se pudo descargar una foto.');
    return res.blob();
  }
}
