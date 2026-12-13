const FLUSH_EVERY_MS = 2500;

/**
 * Cuenta los clicks al instante en pantalla y los envía agrupados al servidor
 * cada pocos segundos (así no se hace una petición por cada toque).
 */
export class GameService {
  /**
   * @param {import('../domain/repository/ScoreRepository.js').ScoreRepository} scores
   * @param {import('./AuthService.js').AuthService} auth
   */
  constructor(scores, auth) {
    this.scores = scores;
    this.auth = auth;
    this.pending = 0;
    this.timer = null;
    const flushNow = () => this.flush({ keepalive: true });
    addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); });
  }

  click() {
    this.pending++;
    if (!this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_EVERY_MS);
  }

  async flush({ keepalive = false } = {}) {
    clearTimeout(this.timer);
    this.timer = null;
    const amount = this.pending;
    if (!amount || !this.auth.token) return;
    this.pending = 0;
    try {
      await this.scores.addClicks(this.auth.token, amount, { keepalive });
    } catch (e) {
      console.error(e);
      this.pending += amount; // se reintentará en el siguiente envío
    }
  }

  /** Ranking con los clicks aún no enviados ya sumados al jugador actual. */
  async ranking() {
    const list = await this.scores.ranking();
    const me = list.find((s) => s.username === this.auth.user?.username);
    if (me) me.clicks += this.pending;
    return list.sort((a, b) => b.clicks - a.clicks || a.name.localeCompare(b.name));
  }
}
