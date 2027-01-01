/** Vídeo del juego "Esta es mi primera copa" (máximo 30 s). */
export class Video {
  /**
   * @param {{id:string, url:string, posterUrl?:string, uploadedBy:string, uploadedByName:string,
   *          createdAt:Date|string|number, duration:number, width?:number, height?:number}} data
   */
  constructor({ id, url, posterUrl, uploadedBy, uploadedByName, createdAt, duration, width, height }) {
    Object.assign(this, { id, url, posterUrl: posterUrl || '', uploadedBy, uploadedByName });
    this.createdAt = new Date(createdAt);
    this.duration = Number(duration) || 0;
    this.width = Number(width) || 9;
    this.height = Number(height) || 16;
  }
}

export const MAX_VIDEO_SECONDS = 30;
