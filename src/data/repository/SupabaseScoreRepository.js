import { ScoreRepository } from '../../domain/repository/ScoreRepository.js';
import { Score } from '../../domain/model/Score.js';

export class SupabaseScoreRepository extends ScoreRepository {
  constructor(api) { super(); this.api = api; }

  async ranking() {
    const rows = await this.api.select('scores', 'order=clicks.desc,name.asc');
    return rows.map((r) => new Score(r));
  }

  async addClicks(token, amount, { keepalive = false } = {}) {
    await this.api.rpc('add_clicks', { p_token: token, p_amount: amount }, { keepalive });
  }
}
