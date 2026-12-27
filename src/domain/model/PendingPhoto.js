/** Foto ya comprimida que espera a subirse (por ejemplo, porque no hay conexión). */
export class PendingPhoto {
  /**
   * @param {{id:string, full:Blob, thumb:Blob, width:number, height:number,
   *          uploadedBy:string, uploadedByName:string, createdAt?:number}} data
   */
  constructor({ id, full, thumb, width, height, uploadedBy, uploadedByName, createdAt = Date.now() }) {
    Object.assign(this, { id, full, thumb, width, height, uploadedBy, uploadedByName, createdAt });
  }

  get ratio() { return this.height / this.width; }
}
