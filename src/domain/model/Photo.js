export class Photo {
  /**
   * @param {{id:string, url:string, thumbUrl?:string, uploadedBy:string, uploadedByName:string, createdAt:Date|string|number}} data
   */
  constructor({ id, url, thumbUrl, uploadedBy, uploadedByName, createdAt }) {
    this.id = id;
    this.url = url;
    this.thumbUrl = thumbUrl || url;
    this.uploadedBy = uploadedBy;
    this.uploadedByName = uploadedByName;
    this.createdAt = new Date(createdAt);
  }
}
