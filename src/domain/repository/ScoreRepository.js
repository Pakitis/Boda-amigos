export class ScoreRepository {
  /** @returns {Promise<import('../model/Score.js').Score[]>} ordenado de más a menos clicks */
  async ranking() { throw new Error('not implemented'); }
  /** Suma `amount` clicks al usuario de la sesión. */
  async addClicks(token, amount, { keepalive = false } = {}) { throw new Error('not implemented'); }
}
