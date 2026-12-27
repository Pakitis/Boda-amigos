import { UploadQueueRepository } from '../../domain/repository/UploadQueueRepository.js';
import { PendingPhoto } from '../../domain/model/PendingPhoto.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

const INDEX = 'upload-queue';

export class IndexedDbUploadQueueRepository extends UploadQueueRepository {
  async list() {
    const ids = (await LocalDatabase.get(INDEX)) || [];
    const items = [];
    for (const id of ids) {
      const data = await LocalDatabase.get(`upload:${id}`);
      if (data) items.push(new PendingPhoto(data));
    }
    return items;
  }

  async add(pending) {
    await LocalDatabase.set(`upload:${pending.id}`, { ...pending });
    const ids = (await LocalDatabase.get(INDEX)) || [];
    if (!ids.includes(pending.id)) ids.push(pending.id);
    await LocalDatabase.set(INDEX, ids);
  }

  async remove(id) {
    const ids = ((await LocalDatabase.get(INDEX)) || []).filter((x) => x !== id);
    await LocalDatabase.set(INDEX, ids);
    await LocalDatabase.delete(`upload:${id}`);
  }
}
