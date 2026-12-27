/** Cola de fotos pendientes de subir. Se guarda en el móvil y sobrevive a cerrar la web. */
export class UploadQueueRepository {
  /** @returns {Promise<import('../model/PendingPhoto.js').PendingPhoto[]>} de la más antigua a la más reciente */
  async list() { throw new Error('not implemented'); }
  async add(pending) { throw new Error('not implemented'); }
  async remove(id) { throw new Error('not implemented'); }
}
