import { UploadQueueRepository } from '../../domain/repository/UploadQueueRepository.js';
import { PendingPhoto } from '../../domain/model/PendingPhoto.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

/** Cola en el móvil. Por defecto, la de fotos; con otro `name` y `Model` sirve para los vídeos. */
export class IndexedDbUploadQueueRepository extends UploadQueueRepository {
  constructor({ name = 'upload', Model = PendingPhoto } = {}) {
    super();
    this.index = name === 'upload' ? 'upload-queue' : `${name}-queue`;
    this.prefix = name;
    this.Model = Model;
  }

  async list() {
    const ids = (await LocalDatabase.get(this.index)) || [];
    const items = [];
    for (const id of ids) {
      const data = await LocalDatabase.get(`${this.prefix}:${id}`);
      if (data) items.push(new this.Model(data));
    }
    return items;
  }

  async add(pending) {
    await LocalDatabase.set(`${this.prefix}:${pending.id}`, { ...pending });
    const ids = (await LocalDatabase.get(this.index)) || [];
    if (!ids.includes(pending.id)) ids.push(pending.id);
    await LocalDatabase.set(this.index, ids);
  }

  async remove(id) {
    const ids = ((await LocalDatabase.get(this.index)) || []).filter((x) => x !== id);
    await LocalDatabase.set(this.index, ids);
    await LocalDatabase.delete(`${this.prefix}:${id}`);
  }
}
