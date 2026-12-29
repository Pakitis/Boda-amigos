import { DietRepository } from '../../domain/repository/DietRepository.js';
import { Diet } from '../../domain/model/Diet.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

/** Implementación de prueba en este dispositivo. */
export class LocalDietRepository extends DietRepository {
  constructor(users) { super(); this.users = users; }

  async #me(token) {
    const user = await this.users.resume(token);
    if (!user) throw new Error('Sesión caducada.');
    return user;
  }

  async getMine(token) {
    const me = await this.#me(token);
    const data = ((await LocalDatabase.get('diets')) || {})[me.username];
    return data ? new Diet(data) : null;
  }

  async saveMine(token, { items, notes }) {
    const me = await this.#me(token);
    const all = (await LocalDatabase.get('diets')) || {};
    all[me.username] = { username: me.username, name: me.name, items, notes, updatedAt: new Date() };
    await LocalDatabase.set('diets', all);
  }

  async list(token) {
    const guests = await this.users.list(token); // comprueba que es administrador
    const all = (await LocalDatabase.get('diets')) || {};
    return guests.map((g) => new Diet(all[g.username]
      ? { ...all[g.username], name: g.name }
      : { username: g.username, name: g.name, answered: false }));
  }
}
