/** Vídeo ya preparado que espera a subirse (por ejemplo, porque no hay conexión). */
export class PendingVideo {
  /**
   * @param {{id:string, video:Blob, poster:Blob, duration:number, width:number, height:number,
   *          uploadedBy:string, uploadedByName:string, createdAt?:number}} data
   */
  constructor({ id, video, poster, duration, width, height, uploadedBy, uploadedByName, createdAt = Date.now() }) {
    Object.assign(this, { id, video, poster, duration, width, height, uploadedBy, uploadedByName, createdAt });
  }
}
