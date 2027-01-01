import { VideoRepository } from '../../domain/repository/VideoRepository.js';
import { Video } from '../../domain/model/Video.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

/** Implementación de prueba (un solo móvil). */
export class LocalVideoRepository extends VideoRepository {
  constructor(userRepository) {
    super();
    this.users = userRepository;
    this.urls = new Map();
  }

  #url(key, blob) {
    if (!this.urls.has(key)) this.urls.set(key, URL.createObjectURL(blob));
    return this.urls.get(key);
  }

  async page({ limit = 30, before } = {}) {
    const metas = ((await LocalDatabase.get('videos')) || [])
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((m) => !before || m.createdAt < +before)
      .slice(0, limit);
    const list = [];
    for (const m of metas) {
      const video = await LocalDatabase.get(`video:${m.id}`);
      if (!video) continue;
      const poster = await LocalDatabase.get(`poster:${m.id}`);
      list.push(new Video({ ...m, url: this.#url(m.id, video), posterUrl: poster ? this.#url(`${m.id}p`, poster) : '' }));
    }
    return list;
  }

  async add(token, { id, video, poster, duration, width, height }) {
    const user = await this.users.resume(token);
    if (!user) throw new Error('Sesión caducada.');
    const index = (await LocalDatabase.get('videos')) || [];
    if (index.some((v) => v.id === id)) return;
    await LocalDatabase.set(`video:${id}`, video);
    await LocalDatabase.set(`poster:${id}`, poster);
    index.push({ id, uploadedBy: user.username, uploadedByName: user.name, createdAt: Date.now(), duration, width, height });
    await LocalDatabase.set('videos', index);
  }

  async remove(token, videoId) {
    const user = await this.users.resume(token);
    const video = ((await LocalDatabase.get('videos')) || []).find((v) => v.id === videoId);
    if (!user?.isAdmin && video?.uploadedBy !== user?.username) throw new Error('Solo puedes borrar tus propios vídeos.');
    await LocalDatabase.set('videos', ((await LocalDatabase.get('videos')) || []).filter((v) => v.id !== videoId));
    await LocalDatabase.delete(`video:${videoId}`);
    await LocalDatabase.delete(`poster:${videoId}`);
  }
}
