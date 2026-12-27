import { esc, img, $, formatNumber } from './ui.js';

const MEDALS = ['🥇', '🥈', '🥉'];

export class GameController {
  constructor({ config, auth, gameService }) {
    Object.assign(this, { config, auth, gameService });
    this.ranking = [];
  }

  render(root) {
    this.root = root;
    const dog = this.config.dogName || 'nuestro perrito';
    root.innerHTML = `
      <section class="page game">
        <header class="page-head">
          <p class="eyebrow">Minijuego</p>
          <h1 class="title">¡Achucha a ${esc(dog)}!</h1>
          <p class="lead">Toca la foto todas las veces que puedas. ¿Quién llegará al podio?</p>
        </header>

        <div class="stage">
          <div class="my-score"><small>Tus clicks</small><b id="my-clicks">0</b></div>
          <button class="dog" id="dog" aria-label="Tocar al perro">
            ${img(this.config.dogPhoto, 'alt="" draggable="false"')}
          </button>
        </div>

        <h2 class="section-title">Podio</h2>
        <div class="podium" id="podium"></div>

        <h2 class="section-title">Ranking de invitados</h2>
        <ol class="ranking" id="ranking"><div class="loader"></div></ol>
      </section>`;

    this.myClicksEl = $('#my-clicks', root);
    const dogBtn = $('#dog', root);
    dogBtn.addEventListener('pointerdown', (e) => this.hit(e, dogBtn));
    dogBtn.addEventListener('contextmenu', (e) => e.preventDefault());

    // Precarga la burbuja para que salga desde el primer toque.
    new Image().src = this.config.bubblePhoto;

    this.load();
    this.interval = setInterval(() => { if (!document.hidden) this.load(); }, 4000);
  }

  destroy() {
    clearInterval(this.interval);
    this.gameService.flush();
  }

  hit(e, dogBtn) {
    e.preventDefault();
    this.gameService.click();
    navigator.vibrate?.(6);

    // Burbuja con la foto del perro justo donde se ha pulsado.
    const bubble = document.createElement('span');
    bubble.className = 'bubble';
    bubble.style.left = `${e.clientX}px`;
    bubble.style.top = `${e.clientY}px`;
    bubble.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
    bubble.style.setProperty('--rot', `${(Math.random() - 0.5) * 50}deg`);
    bubble.style.setProperty('--size', `${34 + Math.random() * 18}px`);
    bubble.innerHTML = img(this.config.bubblePhoto, 'alt=""');
    document.body.appendChild(bubble);
    bubble.addEventListener('animationend', () => bubble.remove());

    dogBtn.classList.remove('squish');
    void dogBtn.offsetWidth; // reinicia la animación
    dogBtn.classList.add('squish');

    const me = this.ranking.find((s) => s.username === this.auth.user.username);
    if (me) me.clicks++;
    this.myClicks = (this.myClicks || 0) + 1;
    this.myClicksEl.textContent = formatNumber(this.myClicks);

    // Actualiza podio y ranking al momento (como mucho una vez por fotograma).
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        this.ranking.sort((a, b) => b.clicks - a.clicks || a.name.localeCompare(b.name));
        this.draw();
      });
    }
  }

  async load() {
    try {
      this.ranking = await this.gameService.ranking();
      this.draw();
    } catch (e) {
      console.error(e);
    }
  }

  draw() {
    if (!this.root.isConnected) return;
    const me = this.auth.user.username;
    const mine = this.ranking.find((s) => s.username === me);
    this.myClicks = mine ? mine.clicks : this.myClicks || 0;
    this.myClicksEl.textContent = formatNumber(this.myClicks);

    const top = this.ranking.slice(0, 3);
    // Orden visual del podio: 2º, 1º, 3º
    const order = [1, 0, 2].filter((i) => top[i]);
    $('#podium', this.root).innerHTML = top.length
      ? order.map((i) => {
          const s = top[i];
          return `
            <div class="podium-spot p${i + 1} ${s.username === me ? 'me' : ''}">
              <span class="medal">${MEDALS[i]}</span>
              <span class="avatar">${esc(s.name.charAt(0).toUpperCase())}</span>
              <b class="p-name">${esc(s.name)}</b>
              <small>${formatNumber(s.clicks)}</small>
              <div class="block">${i + 1}</div>
            </div>`;
        }).join('')
      : '<p class="empty">Aún no hay jugadores.</p>';

    $('#ranking', this.root).innerHTML = this.ranking.map((s, i) => `
      <li class="${s.username === me ? 'me' : ''}">
        <span class="pos">${i < 3 ? MEDALS[i] : i + 1}</span>
        <span class="avatar sm">${esc(s.name.charAt(0).toUpperCase())}</span>
        <span class="r-name">${esc(s.name)}${s.username === me ? ' <em>(tú)</em>' : ''}</span>
        <b class="r-clicks">${formatNumber(s.clicks)}</b>
      </li>`).join('');
  }
}
