import { PhotoRepository } from '../../domain/repository/PhotoRepository.js';
import { Photo } from '../../domain/model/Photo.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

export class LocalPhotoRepository extends PhotoRepository {
  constructor(userRepository) {
    super();
    this.users = userRepository;
    this.urls = new Map(); // id -> objectURL (evita crear uno nuevo en cada render)
  }

  #url(id, blob) {
    if (!this.urls.has(id)) this.urls.set(id, URL.createObjectURL(blob));
    return this.urls.get(id);
  }

  async list() {
    const index = (await LocalDatabase.get('photos')) || [];
    const photos = [];
    for (const meta of index) {
      const blob = await LocalDatabase.get(`photo:${meta.id}`);
      if (!blob) continue;
      const thumb = (await LocalDatabase.get(`thumb:${meta.id}`)) || blob;
      photos.push(new Photo({ ...meta, url: this.#url(meta.id, blob), thumbUrl: this.#url(meta.id + 't', thumb) }));
    }
    return photos.sort((a, b) => b.createdAt - a.createdAt);
  }

  async add(token, { full, thumb }) {
    const user = await this.users.resume(token);
    if (!user) throw new Error('Sesión caducada.');
    const id = crypto.randomUUID();
    await LocalDatabase.set(`photo:${id}`, full);
    await LocalDatabase.set(`thumb:${id}`, thumb);
    const index = (await LocalDatabase.get('photos')) || [];
    index.push({ id, uploadedBy: user.username, uploadedByName: user.name, createdAt: Date.now() });
    await LocalDatabase.set('photos', index);
  }

  async remove(token, photoId) {
    const user = await this.users.resume(token);
    if (!user?.isAdmin) throw new Error('Solo los administradores pueden borrar fotos.');
    const index = ((await LocalDatabase.get('photos')) || []).filter((p) => p.id !== photoId);
    await LocalDatabase.set('photos', index);
    await LocalDatabase.delete(`photo:${photoId}`);
    await LocalDatabase.delete(`thumb:${photoId}`);
  }

  async download(photo) {
    return LocalDatabase.get(`photo:${photo.id}`);
  }
}
