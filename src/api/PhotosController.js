import { esc, $, toast, timeAgo } from './ui.js';

const PAGE = 24;              // fotos por página
const POLL_MS = 20_000;       // cada cuánto se buscan fotos nuevas de otros invitados

/**
 * Álbum compartido. Pensado para miles de fotos:
 * - carga por páginas al hacer scroll (nunca todas de golpe),
 * - al refrescar solo pide las fotos nuevas,
 * - dos columnas fijas: cada foto reserva su hueco con sus medidas, nada salta al cargar.
 */
export class PhotosController {
  constructor({ auth, photoService }) {
    Object.assign(this, { auth, photoService });
    this.filter = 'all';
  }

  render(root) {
    this.root = root;
    root.innerHTML = `
      <section class="page photos-page">
        <header class="page-head">
          <p class="eyebrow">Álbum compartido</p>
          <h1 class="title">Nuestros momentos</h1>
          <p class="stats" id="stats"></p>
        </header>

        <div class="chips">
          <button class="chip active" data-filter="all">Todas</button>
          <button class="chip" data-filter="mine">Mis fotos</button>
        </div>
        <div class="masonry" id="gallery">
          <div class="m-col"></div><div class="m-col"></div>
        </div>
        <div class="gallery-status" id="status"><div class="loader"></div></div>
        <div id="sentinel" aria-hidden="true"></div>

        <label class="fab" aria-label="Subir fotos">
          <input type="file" accept="image/*" multiple hidden>
          <svg class="fab-ring" viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r="33" pathLength="100"></circle>
          </svg>
          <span class="fab-plus">+</span>
          <span class="fab-count"></span>
        </label>
      </section>`;

    this.cols = [...root.querySelectorAll('.m-col')];
    $('input[type=file]', root).addEventListener('change', (e) => this.upload([...e.target.files], e.target));
    root.querySelectorAll('[data-filter]').forEach((chip) => chip.addEventListener('click', () => {
      if (this.filter === chip.dataset.filter) return;
      this.filter = chip.dataset.filter;
      root.querySelectorAll('[data-filter]').forEach((c) => c.classList.toggle('active', c === chip));
      this.reset();
    }));
    $('#gallery', root).addEventListener('click', (e) => {
      const item = e.target.closest('[data-id]');
      if (item) this.openViewer(item.dataset.id);
    });

    // Carga la siguiente página cuando el final del álbum se acerca a la pantalla.
    this.observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) this.loadMore();
    }, { rootMargin: '1200px 0px' });
    this.observer.observe($('#sentinel', root));

    this.onVisible = () => { if (!document.hidden) this.poll(); };
    document.addEventListener('visibilitychange', this.onVisible);
    this.interval = setInterval(() => { if (!document.hidden) this.poll(); }, POLL_MS);

    this.reset();
  }

  destroy() {
    clearInterval(this.interval);
    this.observer?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisible);
    this.viewer?.remove();
  }

  get uploadedBy() { return this.filter === 'mine' ? this.auth.user.username : undefined; }

  reset() {
    this.photos = [];
    this.ids = new Set();
    this.heights = [0, 0];
    this.done = false;
    this.cols.forEach((c) => { c.innerHTML = ''; });
    this.setStatus('<div class="loader"></div>');
    this.loadStats();
    this.loadMore();
  }

  async loadStats() {
    try {
      const { photos, people } = await this.photoService.stats();
      $('#stats', this.root).innerHTML = photos
        ? `<span>📸 ${photos.toLocaleString('es-ES')} ${photos === 1 ? 'foto' : 'fotos'}</span><span>💕 ${people} ${people === 1 ? 'invitado' : 'invitados'}</span>`
        : '<span>Comparte lo que vives hoy con todos</span>';
    } catch (e) { console.error(e); }
  }

  async loadMore() {
    if (this.loading || this.done) return;
    this.loading = true;
    const filter = this.filter;
    try {
      const before = this.photos.at(-1)?.createdAt;
      const page = await this.photoService.page({ limit: PAGE, before, uploadedBy: this.uploadedBy });
      if (filter !== this.filter) return; // cambió el filtro mientras cargaba
      this.add(page, 'end');
      this.done = page.length < PAGE;
      this.setStatus(this.done ? (this.photos.length ? '' : this.emptyHtml()) : '<div class="loader"></div>');
    } catch (e) {
      console.error(e);
      this.setStatus(`<p class="empty">No se pudieron cargar las fotos. <button class="link" id="retry">Reintentar</button></p>`);
      $('#retry', this.root)?.addEventListener('click', () => this.loadMore());
    } finally {
      this.loading = false;
    }
    // Si la página no llena la pantalla, el observador no volverá a avisar: pide otra.
    if (!this.done && this.root.isConnected) {
      const s = $('#sentinel', this.root).getBoundingClientRect();
      if (s.top < innerHeight + 1200) this.loadMore();
    }
  }

  /** Solo las fotos subidas desde la última vez (consulta muy ligera). */
  async poll() {
    if (this.uploading || this.loading) return;
    try {
      const after = this.photos[0]?.createdAt;
      const fresh = after
        ? await this.photoService.page({ limit: 100, after, uploadedBy: this.uploadedBy })
        : this.done ? await this.photoService.page({ limit: PAGE, uploadedBy: this.uploadedBy }) : [];
      if (fresh.length) {
        this.add(fresh, 'start');
        this.setStatus('');
        this.loadStats();
      }
    } catch (e) { console.error(e); }
  }

  add(list, where) {
    list = list.filter((p) => !this.ids.has(p.id));
    if (!list.length) return;
    list.forEach((p) => this.ids.add(p.id));
    if (where === 'end') this.photos.push(...list);
    else this.photos.unshift(...list);

    // Las nuevas van arriba en orden (la más reciente la primera), las de paginación abajo.
    const ordered = where === 'start' ? [...list].reverse() : list;
    for (const p of ordered) {
      const col = this.heights[0] <= this.heights[1] ? 0 : 1;
      this.heights[col] += p.ratio + 0.06; // altura relativa (+ hueco entre fotos)
      const el = this.item(p);
      if (where === 'start') this.cols[col].prepend(el);
      else this.cols[col].append(el);
    }
  }

  item(p) {
    const el = document.createElement('button');
    el.className = 'm-item';
    el.dataset.id = p.id;
    el.style.aspectRatio = `${p.width} / ${p.height}`;
    el.innerHTML = `
      <img src="${esc(p.thumbUrl)}" loading="lazy" decoding="async" alt="Foto de ${esc(p.uploadedByName)}">
      <span class="m-meta">
        <span class="m-avatar">${esc(p.uploadedByName.charAt(0).toUpperCase())}</span>
        <span class="m-name">${esc(p.uploadedByName)}</span>
      </span>`;
    const img = el.querySelector('img');
    const ready = () => el.classList.add('ready');
    if (img.complete) ready(); else img.addEventListener('load', ready, { once: true });
    img.addEventListener('error', ready, { once: true });
    return el;
  }

  emptyHtml() {
    return `<div class="empty-state">
      <div class="empty-icon">📷</div>
      <b>${this.filter === 'mine' ? 'Aún no has subido fotos' : 'El álbum está esperando'}</b>
      <p>Toca el <span class="mini-plus">+</span> de abajo para añadir tus fotos.</p>
    </div>`;
  }

  setStatus(html) {
    const el = $('#status', this.root);
    if (el) el.innerHTML = html;
  }

  async upload(files, input) {
    if (!files.length) return;
    const fab = $('.fab', this.root);
    const ring = $('.fab-ring circle', fab);
    const count = $('.fab-count', fab);
    this.uploading = true;
    fab.classList.add('busy');
    const setProgress = (done, total) => {
      ring.style.strokeDashoffset = 100 - (done / total) * 100;
      count.textContent = `${done}/${total}`;
    };
    setProgress(0, files.length);
    const { uploaded, failed } = await this.photoService.upload(files, setProgress);
    fab.classList.remove('busy');
    input.value = '';
    this.uploading = false;
    if (uploaded) toast(uploaded === 1 ? '¡Foto subida! 💕' : `¡${uploaded} fotos subidas! 💕`, 'ok');
    if (failed) toast(`${failed} foto(s) no se pudieron subir.`, 'error');
    await this.poll();
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  openViewer(id) {
    const list = this.photos;
    let index = list.findIndex((p) => p.id === id);
    const viewer = this.viewer = document.createElement('div');
    viewer.className = 'viewer';
    const preload = (i) => { const p = list[i]; if (p) new Image().src = p.url; };
    const show = () => {
      const p = list[index];
      viewer.innerHTML = `
        <button class="viewer-close" aria-label="Cerrar">✕</button>
        <img src="${esc(p.thumbUrl)}" alt="" class="viewer-img">
        <div class="viewer-info"><b>${esc(p.uploadedByName)}</b><small>${esc(timeAgo(p.createdAt))} · ${index + 1} de ${list.length}</small></div>`;
      // Se ve al instante la miniatura (ya en caché) y se cambia por la grande al llegar.
      const big = new Image();
      big.onload = () => { const img = viewer.querySelector('.viewer-img'); if (img && list[index] === p) img.src = p.url; };
      big.src = p.url;
      preload(index + 1);
      preload(index - 1);
      // Cerca del final del álbum cargado: pide la siguiente página.
      if (index > list.length - 5) this.loadMore();
    };
    show();
    let startX = null;
    viewer.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    viewer.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 50) { index = (index + (dx < 0 ? 1 : -1) + list.length) % list.length; show(); }
    });
    viewer.addEventListener('click', (e) => {
      if (e.target.closest('.viewer-close') || e.target === viewer) { viewer.remove(); this.viewer = null; }
    });
    document.body.appendChild(viewer);
  }
}
