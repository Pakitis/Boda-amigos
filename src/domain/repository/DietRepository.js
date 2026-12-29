/** Alergias y dieta de los invitados. */
export class DietRepository {
  /** @returns {Promise<import('../model/Diet.js').Diet|null>} la del usuario (null si aún no contestó) */
  async getMine(token) { throw new Error('not implemented'); }
  async saveMine(token, { items, notes }) { throw new Error('not implemented'); }
  /** Solo administradores: todos los invitados, hayan contestado o no. */
  async list(token) { throw new Error('not implemented'); }
}
