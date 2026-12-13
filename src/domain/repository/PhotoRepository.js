export class PhotoRepository {
  /** @returns {Promise<import('../model/Photo.js').Photo[]>} más recientes primero */
  async list() { throw new Error('not implemented'); }
  /** @param {{full:Blob, thumb:Blob}} images */
  async add(token, images) { throw new Error('not implemented'); }
  async remove(token, photoId) { throw new Error('not implemented'); }
  /** @returns {Promise<Blob>} la foto a tamaño completo */
  async download(photo) { throw new Error('not implemented'); }
}
