/** Un momento de la historia de la pareja. */
export class TimelineEvent {
  constructor({ year = '', title = '', text = '', photo = '' } = {}) {
    Object.assign(this, { year: String(year), title, text, photo });
  }
}
