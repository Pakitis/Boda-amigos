import { User } from './User.js';

/** Usuario identificado + token con el que firma las operaciones. */
export class Session {
  constructor({ token, user }) {
    this.token = token;
    this.user = user instanceof User ? user : new User(user);
  }
}
