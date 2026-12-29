import { esc, img } from './ui.js';

/** "Nuestra historia": cronología de la pareja al final de Inicio. */
export class TimelineController {
  constructor({ wedding }) {
    this.wedding = wedding;
  }

  render(root) {
    const events = this.wedding.timeline();
    if (!events.length) { root.innerHTML = ''; return; }
    root.innerHTML = `
      <section class="story">
        <p class="eyebrow">Desliza hacia abajo</p>
        <h2 class="story-title">Nuestra historia</h2>
        <ol class="timeline">
          ${events.map((e, i) => `
            <li class="tl-item ${i % 2 ? 'tl-right' : 'tl-left'}">
              <span class="tl-dot" aria-hidden="true"></span>
              <span class="tl-year">${esc(e.year)}</span>
              <article class="tl-card">
                <div class="tl-photo">${e.photo
                  ? img(e.photo, `alt="${esc(e.title)}" loading="lazy" decoding="async"`)
                  : '<span class="tl-placeholder">📷<small>Foto pronto</small></span>'}</div>
                <h3>${esc(e.title)}</h3>
                ${e.text ? `<p>${esc(e.text)}</p>` : ''}
              </article>
            </li>`).join('')}
          <li class="tl-item tl-end">
            <span class="tl-dot tl-heart" aria-hidden="true">💍</span>
            <span class="tl-year">${esc(this.wedding.start.getFullYear())}</span>
            <p class="tl-final">…y ahora, ¡nos casamos! 💕</p>
          </li>
        </ol>
      </section>`;

    // Cada momento aparece suavemente al llegar a él con el scroll.
    this.observer = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('visible');
        this.observer.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    root.querySelectorAll('.tl-item').forEach((el) => this.observer.observe(el));
  }

  destroy() { this.observer?.disconnect(); }
}
