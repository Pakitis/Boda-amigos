export class Photo {
  /**
   * @param {{id:string, url:string, thumbUrl?:string, uploadedBy:string, uploadedByName:string,
   *          createdAt:Date|string|number, width?:number, height?:number}} data
   */
  constructor({ id, url, thumbUrl, uploadedBy, uploadedByName, createdAt, width, height }) {
    this.id = id;
    this.url = url;
    this.thumbUrl = thumbUrl || url;
    this.uploadedBy = uploadedBy;
    this.uploadedByName = uploadedByName;
    this.createdAt = new Date(createdAt);
    // Medidas de la foto: sirven para reservar su hueco antes de que cargue (sin saltos).
    this.width = Number(width) || 1;
    this.height = Number(height) || 1;
  }

  get ratio() { return this.height / this.width; }
}
