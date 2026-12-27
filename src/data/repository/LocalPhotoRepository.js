import { PhotoRepository } from '../../domain/repository/PhotoRepository.js';
import { Photo } from '../../domain/model/Photo.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

/** Implementación de prueba (un solo móvil) con la misma paginación que la real. */
export class LocalPhotoRepository extends PhotoRepository {
  constructor(userRepository) {
    super();
    this.users = userRepository;
    this.urls = new Map(); // id -> objectURL (evita crear uno nuevo en cada render)
  }

  #url(key, blob) {
    if (!this.urls.has(key)) this.urls.set(key, URL.createObjectURL(blob));
    return this.urls.get(key);
  }

  async #index() {
    return ((await LocalDatabase.get('photos')) || []).sort((a, b) => b.createdAt - a.createdAt);
  }

  async page({ limit = 24, before, after, uploadedBy } = {}) {
    const metas = (await this.#index())
      .filter((m) => (!before || m.createdAt < +before) && (!after || m.createdAt > +after))
      .filter((m) => !uploadedBy || m.uploadedBy === uploadedBy)
      .slice(0, limit);
    const photos = [];
    for (const meta of metas) {
      const full = await LocalDatabase.get(`photo:${meta.id}`);
      if (!full) continue;
      const thumb = (await LocalDatabase.get(`thumb:${meta.id}`)) || full;
      photos.push(new Photo({ ...meta, url: this.#url(meta.id, full), thumbUrl: this.#url(`${meta.id}t`, thumb) }));
    }
    return photos;
  }

  async stats() {
    const index = await this.#index();
    return { photos: index.length, people: new Set(index.map((m) => m.uploadedBy)).size };
  }

  async add(token, { id = crypto.randomUUID(), full, thumb, width, height }) {
    const user = await this.users.resume(token);
    if (!user) throw new Error('Sesión caducada.');
    if (((await LocalDatabase.get('photos')) || []).some((p) => p.id === id)) return; // ya subida
    await LocalDatabase.set(`photo:${id}`, full);
    await LocalDatabase.set(`thumb:${id}`, thumb);
    const index = (await LocalDatabase.get('photos')) || [];
    index.push({ id, uploadedBy: user.username, uploadedByName: user.name, createdAt: Date.now(), width, height });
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
