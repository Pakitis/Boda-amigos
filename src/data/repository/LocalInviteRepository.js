import { InviteRepository } from '../../domain/repository/InviteRepository.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

/** Implementación de prueba en este dispositivo (usa el repositorio local de invitados). */
export class LocalInviteRepository extends InviteRepository {
  constructor(users) { super(); this.users = users; }

  async #requireAdmin(token) {
    if (!(await this.users.resume(token))?.isAdmin) throw new Error('Solo los administradores pueden hacer esto.');
  }

  async get(token) { await this.#requireAdmin(token); return (await LocalDatabase.get('invite')) || null; }

  async create(token) {
    await this.#requireAdmin(token);
    const code = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await LocalDatabase.set('invite', code);
    return code;
  }

  async disable(token) { await this.#requireAdmin(token); await LocalDatabase.delete('invite'); }

  async check(code) { return Boolean(code) && (await LocalDatabase.get('invite')) === code; }

  async register(code, { username, name, password }) {
    if (!(await this.check(code))) throw new Error('El enlace de invitación ya no es válido. Pide uno nuevo a los novios.');
    const users = (await LocalDatabase.get('users')) || [];
    if (users.some((u) => u.username === username)) throw new Error('Ese usuario ya existe, prueba con otro.');
    users.push({ username, name, password, isAdmin: false });
    await LocalDatabase.set('users', users);
    return this.users.login(username, password);
  }
}
