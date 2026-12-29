/** Un año (o momento) de la historia de la pareja, con una o varias fotos. */
export class TimelineEvent {
  constructor({ year = '', title = '', text = '', photo = '', photos = [] } = {}) {
    Object.assign(this, { year: String(year), title, text });
    this.photos = [...photos, ...(photo ? [photo] : [])];
  }
}
