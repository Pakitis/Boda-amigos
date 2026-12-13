export class Score {
  /**
   * @param {{username:string, name:string, clicks:number}} data
   */
  constructor({ username, name, clicks = 0 }) {
    this.username = username;
    this.name = name;
    this.clicks = Number(clicks) || 0;
  }
}
