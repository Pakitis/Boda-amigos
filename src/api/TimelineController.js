import { esc, img } from './ui.js';
import { attachZoom } from './pinchZoom.js';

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
                ${e.photos.length ? `<span class="tl-open">${this.openLabel(e, i)}</span>` : ''}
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

    // Al tocar un año, sus fotos se despliegan en el lado contrario, a la misma altura.
    this.events = events;
    const open = (card) => {
      if (!card) return;
      const ev = this.events[card.dataset.event];
      if (ev.photos.length > 1) this.toggleSpread(card);
      else if (ev.photos.length) this.openViewer(ev, 0);
    };
    root.addEventListener('click', (e) => {
      const photo = e.target.closest('.tl-spread-photo');
      if (photo) return this.openViewer(this.events[photo.dataset.event], Number(photo.dataset.i));
      open(e.target.closest('.tl-card'));
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(e.target.closest('.tl-card')); });
    this.onResize = () => this.place();
    addEventListener('resize', this.onResize);

    // Al bajar a la cronología se esconde la barra inferior y aparece "volver arriba".
    const story = root.querySelector('.story');
    this.toTop = document.createElement('button');
    this.toTop.className = 'to-top';
    this.toTop.setAttribute('aria-label', 'Volver arriba');
    this.toTop.innerHTML = '<span aria-hidden="true">↑</span>';
    this.toTop.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.appendChild(this.toTop);
    let ticking = false;
    this.onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        document.body.classList.toggle('in-story', story.getBoundingClientRect().top < innerHeight * 0.55);
      });
    };
    addEventListener('scroll', this.onScroll, { passive: true });
    this.onScroll();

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

  openLabel(e, i) {
    const text = e.photos.length > 1 ? `Ver las ${e.photos.length} fotos` : 'Ver en grande';
    return i % 2 ? `‹ ${text}` : `${text} ›`;
  }

  /** Abre (o cierra) las fotos del año al otro lado de la línea; solo un año abierto a la vez. */
  toggleSpread(card) {
    const item = card.closest('.tl-item');
    const wasOpen = item.classList.contains('spread-open');
    this.closeSpread();
    if (wasOpen) return;
    const i = Number(card.dataset.event);
    const event = this.events[i];
    const spread = document.createElement('div');
    // Las demás fotos del año (la 1.ª ya se ve en la tarjeta), una a una y del mismo tamaño.
    const rest = event.photos.slice(1);
    const total = event.photos.length;
    spread.className = 'tl-spread';
    spread.innerHTML = `
      <div class="tl-spread-track">
        ${rest.map((src, k) => `<button class="tl-spread-photo" data-event="${i}" data-i="${k + 1}" aria-label="Ver en grande la foto ${k + 2} de ${esc(event.year)}">${img(src, 'alt="" decoding="async"')}</button>`).join('')}
      </div>
      <span class="tl-count">2/${total}</span>
      ${rest.length > 1 ? `<div class="tl-dots">${rest.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div>
      <span class="tl-spread-hint">${i % 2 ? '‹ desliza' : 'desliza ›'}</span>` : ''}`;
    const track = spread.querySelector('.tl-spread-track');
    const dots = [...spread.querySelectorAll('.tl-dots i')];
    const count = spread.querySelector('.tl-count');
    track.addEventListener('scroll', () => {
      const n = Math.round(track.scrollLeft / track.clientWidth);
      dots.forEach((d, j) => d.classList.toggle('on', j === n));
      count.textContent = `${n + 2}/${total}`;
    }, { passive: true });
    item.appendChild(spread);
    item.classList.add('spread-open');
    card.querySelector('.tl-open').textContent = 'Ocultar';
    this.open = { item, card, spread, event, i };
    this.place();
    requestAnimationFrame(() => spread.classList.add('open'));
    this.autoSlide(track, rest.length);
  }

  /** El desplegable ocupa exactamente la altura de la tarjeta. */
  place() {
    if (!this.open) return;
    const { card, spread } = this.open;
    spread.style.top = `${card.offsetTop}px`;
    spread.style.height = `${card.offsetHeight}px`;
  }

  closeSpread() {
    clearInterval(this.slideTimer);
    clearTimeout(this.resume);
    if (!this.open) return;
    const { item, card, spread, event, i } = this.open;
    this.open = null;
    item.classList.remove('spread-open');
    card.querySelector('.tl-open').textContent = this.openLabel(event, i);
    spread.classList.remove('open');
    setTimeout(() => spread.remove(), 300);
  }

  /** Si quedan varias fotos, pasan solas una a una; se para al tocarla. */
  autoSlide(track, total) {
    if (total <= 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let paused = false;
    const pause = () => { paused = true; clearTimeout(this.resume); this.resume = setTimeout(() => { paused = false; }, 6000); };
    ['touchstart', 'pointerdown', 'wheel'].forEach((ev) => track.addEventListener(ev, pause, { passive: true }));
    this.slideTimer = setInterval(() => {
      if (paused || this.viewerEl) return;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + track.clientWidth, behavior: 'smooth' });
    }, 3500);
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
    v.querySelectorAll('.tl-viewer-slide img').forEach((im) => attachZoom(im));
    // Con la foto ampliada no se pasa a la siguiente.
    const lock = () => { track.style.overflowX = v.querySelector('img[data-zoom]') ? 'hidden' : ''; };
    v.addEventListener('touchmove', lock, { passive: true });
    v.addEventListener('touchend', () => setTimeout(lock, 300), { passive: true });
    const update = () => { if (count) count.textContent = `${Math.round(track.scrollLeft / track.clientWidth) + 1} / ${event.photos.length}`; };
    track.addEventListener('scroll', update, { passive: true });
    v.addEventListener('click', (e) => { if (e.target.closest('.tl-viewer-close') || e.target.classList.contains('tl-viewer-slide')) this.closeViewer(); });
    document.body.appendChild(v);
    track.scrollLeft = index * track.clientWidth;
    update();
    document.body.classList.add('no-scroll');
    // El botón "atrás" del móvil cierra la foto en vez de salir de la web.
    history.pushState({ viewer: true }, '');
    this.onPop = () => this.closeViewer(false);
    addEventListener('popstate', this.onPop);
    this.onKey = (e) => { if (e.key === 'Escape') this.closeViewer(); };
    addEventListener('keydown', this.onKey);
  }

  closeViewer(back = true) {
    if (!this.viewerEl) return;
    this.viewerEl.remove();
    this.viewerEl = null;
    document.body.classList.remove('no-scroll');
    removeEventListener('popstate', this.onPop);
    removeEventListener('keydown', this.onKey);
    if (back && history.state?.viewer) history.back();
  }

  destroy() {
    this.observer?.disconnect();
    removeEventListener('resize', this.onResize);
    removeEventListener('scroll', this.onScroll);
    document.body.classList.remove('in-story');
    this.toTop?.remove();
    this.closeViewer(false);
    this.closeSpread();
  }
}
