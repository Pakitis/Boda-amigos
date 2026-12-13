import { UserRepository } from '../../domain/repository/UserRepository.js';
import { Session } from '../../domain/model/Session.js';
import { User } from '../../domain/model/User.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

const DEFAULT_PASSWORD = 'boda2027';
const SEED = [
  { username: 'alan', name: 'Alan', password: DEFAULT_PASSWORD, isAdmin: true },
  { username: 'miryam', name: 'Miryam', password: DEFAULT_PASSWORD, isAdmin: true },
  { username: 'admin', name: 'Admin', password: DEFAULT_PASSWORD, isAdmin: true },
];

/** Implementación de prueba: guarda los invitados en este dispositivo. */
export class LocalUserRepository extends UserRepository {
  async #all() {
    let users = await LocalDatabase.get('users');
    if (!users) {
      users = SEED;
      await LocalDatabase.set('users', users);
    }
    return users;
  }

  async #requireAdmin(token) {
    const user = await this.resume(token);
    if (!user?.isAdmin) throw new Error('Solo los administradores pueden hacer esto.');
  }

  async login(username, password) {
    const users = await this.#all();
    const found = users.find((u) => u.username === username.toLowerCase() && u.password === password);
    return found ? new Session({ token: found.username, user: new User(found) }) : null;
  }

  async resume(token) {
    const found = (await this.#all()).find((u) => u.username === token);
    return found ? new User(found) : null;
  }

  async logout() {}

  async list(token) {
    await this.#requireAdmin(token);
    return (await this.#all()).map((u) => new User(u));
  }

  async add(token, { username, name, password, isAdmin = false }) {
    await this.#requireAdmin(token);
    const users = await this.#all();
    if (users.some((u) => u.username === username)) throw new Error('Ese usuario ya existe.');
    users.push({ username, name, password, isAdmin });
    await LocalDatabase.set('users', users);
  }

  async remove(token, username) {
    await this.#requireAdmin(token);
    const users = (await this.#all()).filter((u) => u.username !== username);
    await LocalDatabase.set('users', users);
    const scores = (await LocalDatabase.get('scores')) || {};
    delete scores[username];
    await LocalDatabase.set('scores', scores);
  }
}
