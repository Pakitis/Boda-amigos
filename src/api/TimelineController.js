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
                ${this.photos(e)}
                ${e.title ? `<h3>${esc(e.title)}</h3>` : ''}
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

    // Carruseles: el punto y el contador siguen a la foto que se ve.
    root.querySelectorAll('.tl-carousel').forEach((c) => {
      const track = c.querySelector('.tl-track');
      const dots = [...c.querySelectorAll('.tl-dots i')];
      const count = c.querySelector('.tl-count');
      track.addEventListener('scroll', () => {
        const i = Math.round(track.scrollLeft / track.clientWidth);
        dots.forEach((d, j) => d.classList.toggle('on', i === j));
        count.textContent = `${i + 1}/${dots.length}`;
      }, { passive: true });
    });
  }

  /** Una foto, o un carrusel que se desliza con el dedo si hay varias. */
  photos(e) {
    if (!e.photos.length) return '<div class="tl-photo"><span class="tl-placeholder">📷<small>Foto pronto</small></span></div>';
    const alt = esc(e.title || e.year);
    const slides = e.photos.map((src, i) => `<div class="tl-photo">${img(src, `alt="${alt} (${i + 1})" loading="lazy" decoding="async"`)}</div>`).join('');
    if (e.photos.length === 1) return slides;
    return `
      <div class="tl-carousel">
        <div class="tl-track">${slides}</div>
        <div class="tl-dots">${e.photos.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
        <span class="tl-count">1/${e.photos.length}</span>
      </div>`;
  }

  destroy() { this.observer?.disconnect(); }
}
