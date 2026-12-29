import { DietRepository } from '../../domain/repository/DietRepository.js';
import { Diet } from '../../domain/model/Diet.js';

const toDiet = (row) => new Diet({
  username: row.username, name: row.name, answered: row.answered ?? true,
  items: row.items || [], notes: row.notes || '', updatedAt: row.updated_at ? new Date(row.updated_at) : null,
});

export class SupabaseDietRepository extends DietRepository {
  constructor(api) { super(); this.api = api; }

  async getMine(token) {
    const row = await this.api.rpc('get_my_diet', { p_token: token });
    return row ? toDiet(row) : null;
  }

  async saveMine(token, { items, notes }) {
    await this.api.rpc('set_my_diet', { p_token: token, p_items: items, p_notes: notes });
  }

  async list(token) {
    return ((await this.api.rpc('list_diets', { p_token: token })) || []).map(toDiet);
  }
}
