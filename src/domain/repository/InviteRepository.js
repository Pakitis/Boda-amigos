/** Enlace de invitación con el que los invitados se registran solos. */
export class InviteRepository {
  /** @returns {Promise<string|null>} código activo (solo administradores) */
  async get(token) { throw new Error('not implemented'); }
  /** Crea un código nuevo; el anterior deja de valer. @returns {Promise<string>} */
  async create(token) { throw new Error('not implemented'); }
  async disable(token) { throw new Error('not implemented'); }
  /** @returns {Promise<boolean>} si el código sirve para registrarse */
  async check(code) { throw new Error('not implemented'); }
  /**
   * Registra un invitado (nunca administrador) y devuelve su sesión ya iniciada.
   * @returns {Promise<import('../model/Session.js').Session>}
   */
  async register(code, { username, name, password }) { throw new Error('not implemented'); }
}
