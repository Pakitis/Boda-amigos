/** Contrato de acceso a los vídeos de "Esta es mi primera copa" (por páginas, más recientes primero). */
export class VideoRepository {
  /**
   * @param {{limit?:number, before?:Date}} options
   * @returns {Promise<import('../model/Video.js').Video[]>}
   */
  async page(options) { throw new Error('not implemented'); }
  /**
   * @param {{id:string, video:Blob, poster:Blob, duration:number, width:number, height:number}} data
   *   Con el mismo id, repetir la subida no duplica el vídeo.
   */
  async add(token, data) { throw new Error('not implemented'); }
  async remove(token, videoId) { throw new Error('not implemented'); }
  /** `listener({type:'added', video})` o `listener({type:'removed', id})`. @returns {() => void} */
  subscribe(listener) { return () => {}; }
}
