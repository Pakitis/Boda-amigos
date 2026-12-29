import { esc, img, $ } from './ui.js';
import { WifiController } from './WifiController.js';
import { TimelineController } from './TimelineController.js';

export class WelcomeController {
  constructor({ config, auth, wedding, wifiService }) {
    Object.assign(this, { config, auth, wedding });
    this.wifi = new WifiController({ auth, wifiService });
    this.timeline = new TimelineController({ wedding });
  }

  render(root) {
    const { config, wedding } = this;
    const [a, b] = config.coupleNames.split('&').map((s) => s.trim());
    const place = config.venueName
      ? `<div class="info-row"><span class="info-icon lav">📍</span><div><small>Lugar</small><b>${esc(config.venueName)}</b>${config.venueAddress ? `<em>${esc(config.venueAddress)}</em>` : ''}</div></div>`
      : '';

    root.innerHTML = `
      <section class="welcome">
        <div class="petals" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <p class="eyebrow">Hola, ${esc(this.auth.user.name)} ✨</p>
        <div class="hero">
          <div class="arch">${img(config.couplePhoto, 'alt="La pareja"')}</div>
          <div class="ring ring-1" aria-hidden="true"></div>
          <div class="ring ring-2" aria-hidden="true"></div>
        </div>
        <p class="eyebrow">¡Nos casamos!</p>
        <h1 class="names">${esc(a)} <span>&amp;</span> ${esc(b)}</h1>

        <div class="card info">
          <div class="info-row"><span class="info-icon pink">📅</span><div><small>Fecha</small><b>${esc(wedding.formattedDate())}</b></div></div>
          <div class="info-row"><span class="info-icon mint">🕦</span><div><small>Hora</small><b>${esc(wedding.formattedTime())}</b></div></div>
          ${place}
        </div>

        <h2 class="section-title">Cuenta atrás</h2>
        <div class="countdown" id="countdown"></div>

        <nav class="quick" aria-label="Accesos rápidos">
          <a href="#fotos" class="quick-item q-pink"><span>📸</span><b>Fotos</b></a>
          <a href="#juego" class="quick-item q-lav"><span>🐶</span><b>Juego</b></a>
          <a href="#comida" class="quick-item q-mint"><span>🍽️</span><b>Alergias</b></a>
        </nav>

        <div id="wifi"></div>

        <div id="timeline"></div>
      </section>`;

    this.wifi.render($('#wifi', root));
    this.timeline.render($('#timeline', root));

    const box = $('#countdown', root);
    const tick = () => {
      const c = wedding.countdown();
      box.innerHTML = c.started
        ? `<p class="just-married">💍 ¡Ya estamos casados! Gracias por estar aquí 💕</p>`
        : [['days', 'días'], ['hours', 'horas'], ['minutes', 'min'], ['seconds', 'seg']]
            .map(([k, label]) => `<div class="cd"><b>${String(c[k]).padStart(2, '0')}</b><small>${label}</small></div>`).join('');
    };
    tick();
    this.interval = setInterval(tick, 1000);
  }

  destroy() { clearInterval(this.interval); this.timeline.destroy(); }
}
