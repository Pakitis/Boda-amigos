/**
 * Contrato de acceso a las fotos. Pensado para miles de fotos: siempre por páginas,
 * de más recientes a más antiguas.
 */
export class PhotoRepository {
  /**
   * Una página de fotos.
   * @param {{limit?:number, before?:Date, after?:Date, uploadedBy?:string}} options
   *   before: solo fotos anteriores a esa fecha (paginación); after: solo posteriores (novedades).
   * @returns {Promise<import('../model/Photo.js').Photo[]>} más recientes primero
   */
  async page(options) { throw new Error('not implemented'); }
  /** @returns {Promise<{photos:number, people:number}>} */
  async stats() { throw new Error('not implemented'); }
  /**
   * @param {{id?:string, full:Blob, thumb:Blob, width:number, height:number}} images
   *   Con el mismo id, repetir la subida no duplica la foto (para reintentos sin conexión).
   */
  async add(token, images) { throw new Error('not implemented'); }
  async remove(token, photoId) { throw new Error('not implemented'); }
  /**
   * Escucha cambios en directo. `listener({type:'added', photo})` o `listener({type:'removed', id})`.
   * @returns {() => void} para dejar de escuchar
   */
  subscribe(listener) { return () => {}; }
  /** @returns {Promise<Blob>} la foto a tamaño completo */
  async download(photo) { throw new Error('not implemented'); }
}
