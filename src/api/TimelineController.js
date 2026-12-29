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
              <article class="tl-card" data-event="${i}" role="button" tabindex="0" aria-label="Ver las fotos de ${esc(e.year)}">
                ${this.photos(e)}
                ${e.title ? `<h3>${esc(e.title)}</h3>` : ''}
                ${e.text ? `<p>${esc(e.text)}</p>` : ''}
                ${e.photos.length ? `<span class="tl-open">${e.photos.length > 1 ? `Ver las ${e.photos.length} fotos` : 'Ver foto'} ›</span>` : ''}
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

    // Al tocar un año se abre el desplegable con todas sus fotos.
    this.events = events;
    const open = (card) => { if (card && this.events[card.dataset.event].photos.length) this.openSheet(this.events[card.dataset.event]); };
    root.addEventListener('click', (e) => open(e.target.closest('.tl-card')));
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(e.target.closest('.tl-card')); });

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

  /** Desplegable desde abajo con todas las fotos del año. */
  openSheet(event) {
    this.closeSheet(false);
    const sheet = this.sheet = document.createElement('div');
    sheet.className = 'tl-sheet';
    sheet.innerHTML = `
      <div class="tl-sheet-panel" role="dialog" aria-modal="true" aria-label="Fotos de ${esc(event.year)}">
        <span class="tl-sheet-handle" aria-hidden="true"></span>
        <header class="tl-sheet-head">
          <div><b>${esc(event.year)}</b>${event.title ? `<span>${esc(event.title)}</span>` : ''}</div>
          <small>${event.photos.length} ${event.photos.length === 1 ? 'foto' : 'fotos'}</small>
          <button class="tl-sheet-close" aria-label="Cerrar">✕</button>
        </header>
        ${event.text ? `<p class="tl-sheet-text">${esc(event.text)}</p>` : ''}
        <div class="tl-strip" style="--visible: ${Math.min(event.photos.length, 4)}">
          ${event.photos.map((src, i) => `<button class="tl-sheet-photo" data-i="${i}">${img(src, `alt="${esc(event.year)} (${i + 1})" decoding="async"`)}</button>`).join('')}
        </div>
        ${event.photos.length > 4 ? '<p class="tl-strip-hint">Desliza para ver más ‹ ›</p>' : ''}
      </div>`;
    sheet.addEventListener('click', (e) => {
      if (e.target === sheet || e.target.closest('.tl-sheet-close')) return this.closeSheet();
      const photo = e.target.closest('.tl-sheet-photo');
      if (photo) this.openViewer(event, Number(photo.dataset.i));
    });
    document.body.appendChild(sheet);
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => sheet.classList.add('open'));
    this.autoSlide(sheet.querySelector('.tl-strip'), event.photos.length);

    // El botón "atrás" del móvil cierra el desplegable en vez de salir de la web.
    history.pushState({ tlSheet: true }, '');
    // Según dónde quede el historial: cierra solo la foto grande o también el desplegable.
    this.onPop = () => {
      if (this.viewerEl) this.closeViewer(false);
      if (!history.state?.tlSheet) this.closeSheet(false);
    };
    addEventListener('popstate', this.onPop);
    this.onKey = (e) => { if (e.key === 'Escape') { if (this.viewerEl) this.closeViewer(); else this.closeSheet(); } };
    addEventListener('keydown', this.onKey);
  }

  /** Si hay más fotos de las que caben, la fila avanza sola; se para al tocarla. */
  autoSlide(strip, total) {
    clearInterval(this.slideTimer);
    if (total <= 4 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let paused = false;
    const pause = () => { paused = true; clearTimeout(this.resume); this.resume = setTimeout(() => { paused = false; }, 6000); };
    ['touchstart', 'pointerdown', 'wheel'].forEach((ev) => strip.addEventListener(ev, pause, { passive: true }));
    this.slideTimer = setInterval(() => {
      if (paused || this.viewerEl) return;
      const step = strip.firstElementChild.getBoundingClientRect().width + 8;
      const atEnd = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4;
      strip.scrollTo({ left: atEnd ? 0 : strip.scrollLeft + step, behavior: 'smooth' });
    }, 2600);
  }

  closeSheet(back = true) {
    clearInterval(this.slideTimer);
    clearTimeout(this.resume);
    if (!this.sheet) return;
    const sheet = this.sheet;
    this.sheet = null;
    this.closeViewer(false);
    removeEventListener('popstate', this.onPop);
    removeEventListener('keydown', this.onKey);
    if (back && history.state?.tlSheet) history.back();
    document.body.classList.remove('no-scroll');
    sheet.classList.remove('open');
    setTimeout(() => sheet.remove(), 250);
  }

  /** Foto en grande, deslizando para pasar a la siguiente. */
  openViewer(event, index) {
    const v = this.viewerEl = document.createElement('div');
    v.className = 'tl-viewer';
    v.innerHTML = `
      <button class="tl-viewer-close" aria-label="Volver">✕</button>
      <div class="tl-viewer-track">${event.photos.map((src) => `<div class="tl-viewer-slide">${img(src, 'alt="" decoding="async"')}</div>`).join('')}</div>
      ${event.photos.length > 1 ? `<span class="tl-viewer-count"></span>` : ''}`;
    const track = v.querySelector('.tl-viewer-track');
    const count = v.querySelector('.tl-viewer-count');
    const update = () => { if (count) count.textContent = `${Math.round(track.scrollLeft / track.clientWidth) + 1} / ${event.photos.length}`; };
    track.addEventListener('scroll', update, { passive: true });
    v.addEventListener('click', (e) => { if (e.target.closest('.tl-viewer-close') || e.target.classList.contains('tl-viewer-slide')) this.closeViewer(); });
    document.body.appendChild(v);
    track.scrollLeft = index * track.clientWidth;
    update();
    history.pushState({ tlSheet: true, viewer: true }, '');
  }

  closeViewer(back = true) {
    if (!this.viewerEl) return;
    this.viewerEl.remove();
    this.viewerEl = null;
    if (back && history.state?.viewer) history.back();
  }

  destroy() {
    this.observer?.disconnect();
    this.closeSheet(false);
  }
}
