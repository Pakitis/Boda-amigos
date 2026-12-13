export class User {
  /**
   * @param {{username:string, name:string, isAdmin?:boolean}} data
   */
  constructor({ username, name, isAdmin = false }) {
    this.username = username;
    this.name = name;
    this.isAdmin = Boolean(isAdmin);
  }

  get initial() {
    return (this.name || this.username || '?').trim().charAt(0).toUpperCase();
  }
}
