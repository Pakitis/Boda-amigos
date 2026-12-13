/**
 * Contrato de acceso a los invitados. El dominio solo conoce esta interfaz;
 * las implementaciones concretas viven en data/repository.
 */
export class UserRepository {
  /** @returns {Promise<import('../model/Session.js').Session|null>} */
  async login(username, password) { throw new Error('not implemented'); }
  /** @returns {Promise<import('../model/User.js').User|null>} */
  async resume(token) { throw new Error('not implemented'); }
  async logout(token) { throw new Error('not implemented'); }
  /** @returns {Promise<import('../model/User.js').User[]>} */
  async list(token) { throw new Error('not implemented'); }
  async add(token, { username, name, password, isAdmin }) { throw new Error('not implemented'); }
  async remove(token, username) { throw new Error('not implemented'); }
}
