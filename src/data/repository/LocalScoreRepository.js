import { ScoreRepository } from '../../domain/repository/ScoreRepository.js';
import { Score } from '../../domain/model/Score.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

export class LocalScoreRepository extends ScoreRepository {
  async ranking() {
    const users = (await LocalDatabase.get('users')) || [];
    const scores = (await LocalDatabase.get('scores')) || {};
    return users
      .map((u) => new Score({ username: u.username, name: u.name, clicks: scores[u.username] || 0 }))
      .sort((a, b) => b.clicks - a.clicks || a.name.localeCompare(b.name));
  }

  async addClicks(token, amount) {
    const scores = (await LocalDatabase.get('scores')) || {};
    scores[token] = (scores[token] || 0) + amount;
    await LocalDatabase.set('scores', scores);
  }
}
