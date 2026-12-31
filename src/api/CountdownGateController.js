import { esc, img, $ } from './ui.js';
import { FoodController } from './FoodController.js';

/**
 * Pantalla de espera para los invitados: solo la cuenta atrás hasta la boda.
 * Al llegar a 0 se abre la web (onOpen). Desde aquí pueden indicar sus alergias.
 */
export class CountdownGateController {
  constructor(deps) {
    this.deps = deps;
    Object.assign(this, { config: deps.config, auth: deps.auth, wedding: deps.wedding, onOpen: deps.onOpen, onLogout: deps.onLogout });
  }

  render(root) {
    const { config, wedding, auth } = this;
    const [a, b] = config.coupleNames.split('&').map((s) => s.trim());
    const first = auth.user.name.split(' ')[0];
    root.innerHTML = `
      <section class="gate">
        <div class="gate-bg" aria-hidden="true">
          ${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}">${['💗', '🌸', '✨', '🤍', '🌷'][i % 5]}</i>`).join('')}
        </div>
        <button class="gate-logout" id="gate-logout">Salir</button>

        <p class="gate-hello">Hola, ${esc(first)} ✨</p>
        <div class="gate-photo">
          <div class="gate-halo" aria-hidden="true"></div>
          ${img(config.couplePhoto, 'alt="La pareja"')}
        </div>
        <h1 class="gate-names">${esc(a)} <span>&amp;</span> ${esc(b)}</h1>
        <p class="gate-date">${esc(wedding.formattedDate())} · ${esc(wedding.formattedTime())}</p>

        <div class="gate-card">
          <p class="gate-label">Faltan</p>
          <div class="gate-count" id="gate-count" role="timer" aria-live="off"></div>
          <div class="gate-bar" aria-hidden="true"><span id="gate-bar"></span></div>
          <p class="gate-msg">La web de la boda se abrirá aquí mismo cuando el contador llegue a cero 💕<br>
            <small>Ese día podrás subir fotos, jugar y ver nuestra historia.</small></p>
        </div>

        <div class="gate-actions">
          <button class="gate-btn gate-btn-main" id="gate-food">🍽️ Indicar alergias</button>
          <button class="gate-btn" id="gate-cal">📅 Guardar en el calendario</button>
        </div>
      </section>`;

    $('#gate-logout', root).addEventListener('click', () => this.onLogout());
    $('#gate-food', root).addEventListener('click', () => this.openFood());
    $('#gate-cal', root).addEventListener('click', () => this.saveCalendar());

    // Cuenta atrás
    const box = $('#gate-count', root);
    const bar = $('#gate-bar', root);
    const units = [['days', 'días'], ['hours', 'horas'], ['minutes', 'min'], ['seconds', 'seg']];
    box.innerHTML = units.map(([k, l]) => `<div class="gate-unit" data-k="${k}"><b>00</b><small>${l}</small></div>`).join('');
    const cells = Object.fromEntries(units.map(([k]) => [k, box.querySelector(`[data-k="${k}"] b`)]));
    // La barra se llena durante los últimos 100 días.
    const span = 100 * 86_400_000;
    const tick = () => {
      const c = wedding.countdown();
      if (c.started) return this.open(root);
      for (const [k] of units) {
        const v = String(c[k]).padStart(2, '0');
        if (cells[k].textContent !== v) {
          cells[k].textContent = v;
          cells[k].classList.remove('tick'); void cells[k].offsetWidth; cells[k].classList.add('tick');
        }
      }
      const left = wedding.start - Date.now();
      bar.style.width = `${Math.max(3, Math.min(100, 100 - (left / span) * 100))}%`;
    };
    tick();
    this.interval = setInterval(tick, 1000);
  }

  /** ¡Hora de la boda! Confeti y se abre la web. */
  open(root) {
    clearInterval(this.interval);
    const gate = root.querySelector('.gate');
    gate.insertAdjacentHTML('beforeend', `
      <div class="gate-open">
        <div class="gate-confetti" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
        <p>💍</p><h2>¡Ha llegado el día!</h2><small>Abriendo la web…</small>
      </div>`);
    this.openTimer = setTimeout(() => this.onOpen(), 2600);
  }

  openFood() {
    const sheet = document.createElement('div');
    sheet.className = 'gate-sheet';
    sheet.innerHTML = `<div class="gate-sheet-panel"><button class="gate-sheet-close" aria-label="Cerrar">✕</button><div id="gate-food-view"></div></div>`;
    document.body.appendChild(sheet);
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => sheet.classList.add('open'));
    this.food = new FoodController(this.deps);
    this.food.render($('#gate-food-view', sheet));
    const close = () => {
      this.food?.destroy?.();
      this.food = null;
      document.body.classList.remove('no-scroll');
      sheet.classList.remove('open');
      setTimeout(() => sheet.remove(), 300);
    };
    sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('.gate-sheet-close')) close(); });
    this.closeFood = close;
  }

  saveCalendar() {
    const blob = new Blob([this.wedding.calendarFile()], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'boda.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  destroy() {
    clearInterval(this.interval);
    clearTimeout(this.openTimer);
    this.closeFood?.();
  }
}
