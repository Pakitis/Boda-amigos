const FLUSH_EVERY_MS = 2500;
const STORE = 'boda.clicks-pendientes';

/**
 * Cuenta los clicks al instante en pantalla y los envía agrupados al servidor cada pocos
 * segundos. Los que aún no se han enviado se guardan en el móvil: sin conexión no se pierden
 * y se envían solos cuando vuelve.
 */
export class GameService {
  /**
   * @param {import('../domain/repository/ScoreRepository.js').ScoreRepository} scores
   * @param {import('./AuthService.js').AuthService} auth
   */
  constructor(scores, auth) {
    this.scores = scores;
    this.auth = auth;
    this.timer = null;
    const flushNow = () => this.flush({ keepalive: true });
    addEventListener('pagehide', flushNow);
    addEventListener('online', () => this.flush());
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); });
    setTimeout(() => this.flush(), 1500); // clicks que quedaron pendientes de la última vez
  }

  /** Clicks guardados del usuario actual que aún no ha recibido el servidor. */
  get pending() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE) || 'null');
      return data && data.username === this.auth.user?.username ? data.amount : 0;
    } catch { return 0; }
  }

  #setPending(amount) {
    const username = this.auth.user?.username;
    if (!username || amount <= 0) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify({ username, amount }));
  }

  click() {
    this.#setPending(this.pending + 1);
    if (!this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_EVERY_MS);
  }

  async flush({ keepalive = false } = {}) {
    clearTimeout(this.timer);
    this.timer = null;
    const amount = this.pending;
    if (!amount || !this.auth.token || this.sending || !navigator.onLine) return;
    this.sending = true;
    try {
      await this.scores.addClicks(this.auth.token, amount, { keepalive });
      this.#setPending(this.pending - amount); // los hechos mientras se enviaba se quedan para el siguiente
    } catch (e) {
      console.error(e); // se reintentará en el siguiente envío o al volver la conexión
    } finally {
      this.sending = false;
    }
    if (this.pending && !this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_EVERY_MS);
  }

  /** Ranking con los clicks aún no enviados ya sumados al jugador actual. */
  async ranking() {
    const list = await this.scores.ranking();
    const me = list.find((s) => s.username === this.auth.user?.username);
    if (me) me.clicks += this.pending;
    return list.sort((a, b) => b.clicks - a.clicks || a.name.localeCompare(b.name));
  }
}
