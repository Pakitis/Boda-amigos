import { attachZoom } from './pinchZoom.js';
import { esc, $, toast, timeAgo } from './ui.js';

const PAGE = 24;              // fotos por página
const POLL_MS = 60_000;       // respaldo por si se corta el tiempo real

/**
 * Álbum compartido. Pensado para miles de fotos:
 * - carga por páginas al hacer scroll (nunca todas de golpe),
 * - se actualiza solo y al instante cuando alguien sube o borra una foto (tiempo real),
 * - las fotos propias aparecen nada más elegirlas y se suben en segundo plano (también sin conexión),
 * - dos columnas fijas: cada foto reserva su hueco con sus medidas, nada salta al cargar.
 */
export class PhotosController {
  constructor({ auth, photoService, uploadService }) {
    Object.assign(this, { auth, photoService, uploadService });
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
        <p class="offline-note" id="offline-note" hidden></p>

        <div class="chips">
          <button class="chip active" data-filter="all">Todas</button>
          <button class="chip" data-filter="mine">Mis fotos</button>
        </div>
        <div class="masonry" id="gallery">
          <div class="m-col"></div><div class="m-col"></div>
        </div>
        <div class="gallery-status" id="status"><div class="loader"></div></div>
        <div id="sentinel" aria-hidden="true"></div>

        <div class="fab-menu" id="fab-menu" hidden>
          <label class="fab-option">
            <input type="file" accept="image/*" multiple hidden data-source="galeria">
            <span class="fab-option-icon">🖼️</span><span>Galería<small>Elige varias a la vez</small></span>
          </label>
          <label class="fab-option">
            <input type="file" accept="image/*" capture="environment" hidden data-source="camara">
            <span class="fab-option-icon">📷</span><span>Cámara<small>Haz una foto ahora</small></span>
          </label>
        </div>
        <button type="button" class="fab" aria-label="Subir fotos" aria-expanded="false">
          <svg class="fab-ring" viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r="33" pathLength="100"></circle>
          </svg>
          <span class="fab-plus">+</span>
          <span class="fab-count"></span>
          <span class="fab-badge" hidden></span>
        </button>
      </section>`;

    this.cols = [...root.querySelectorAll('.m-col')];
    // El + abre un menú: Galería (fotos del móvil, varias a la vez) o Cámara.
    const fab = $('.fab', root);
    const menu = $('#fab-menu', root);
    const toggleMenu = (open = menu.hidden) => {
      menu.hidden = !open;
      fab.classList.toggle('open', open);
      fab.setAttribute('aria-expanded', String(open));
    };
    fab.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
    this.closeMenu = (e) => { if (!menu.hidden && !menu.contains(e.target)) toggleMenu(false); };
    document.addEventListener('click', this.closeMenu);
    root.querySelectorAll('input[type=file]').forEach((input) => input.addEventListener('change', (e) => {
      toggleMenu(false);
      this.upload([...e.target.files], e.target);
    }));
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

    // Tiempo real: fotos nuevas o borradas por cualquiera aparecen/desaparecen al momento.
    this.unsubscribe = this.photoService.subscribe((change) => {
      if (change.type === 'added' && (!this.uploadedBy || change.photo.uploadedBy === this.uploadedBy)) {
        this.add([change.photo], 'start');
        this.setStatus('');
      }
      if (change.type === 'removed') this.removeItem(change.id);
      this.loadStats();
    });

    // Cola de subidas: cada foto elegida aparece ya, con su estado, mientras se sube.
    const on = (type, fn) => { this.uploadService.addEventListener(type, fn); this.offs.push(() => this.uploadService.removeEventListener(type, fn)); };
    this.offs = [];
    on('queued', (e) => { this.addPending(e.detail.pending); this.setStatus(''); });
    on('uploaded', (e) => this.markUploaded(e.detail.id));
    on('change', () => this.updateQueueUi());
    on('error', (e) => toast(`No se pudo subir una foto: ${e.detail.message}. Se reintentará.`, 'error'));

    this.reset();
  }

  destroy() {
    clearInterval(this.interval);
    this.observer?.disconnect();
    this.unsubscribe?.();
    this.offs?.forEach((off) => off());
    document.removeEventListener('visibilitychange', this.onVisible);
    document.removeEventListener('click', this.closeMenu);
    this.viewer?.remove();
    this.pendingUrls?.forEach((url) => URL.revokeObjectURL(url));
  }

  get uploadedBy() { return this.filter === 'mine' ? this.auth.user.username : undefined; }

  reset() {
    this.photos = [];
    this.ids = new Set();
    this.heights = [0, 0];
    this.done = false;
    this.failed = false;
    this.cols.forEach((c) => { c.innerHTML = ''; });
    this.setStatus('<div class="loader"></div>');
    // Las fotos propias que aún esperan a subirse, arriba del todo.
    this.uploadService.pendingFor(this.auth.user.username).forEach((p) => this.addPending(p));
    this.updateQueueUi();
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
    if (this.loading || this.done || this.failed) return;
    this.loading = true;
    const filter = this.filter;
    try {
      const before = this.photos.at(-1)?.createdAt;
      const page = await this.photoService.page({ limit: PAGE, before, uploadedBy: this.uploadedBy });
      if (filter !== this.filter) return; // cambió el filtro mientras cargaba
      this.add(page, 'end');
      this.done = page.length < PAGE;
      const any = this.photos.length || this.root.querySelector('[data-pending]');
      this.setStatus(this.done ? (any ? '' : this.emptyHtml()) : '<div class="loader"></div>');
    } catch (e) {
      // No se reintenta en bucle: se espera a que vuelva la conexión o a que se pulse "Reintentar".
      this.failed = true;
      const retry = () => { this.failed = false; this.loadMore(); };
      if (navigator.onLine) {
        console.error(e);
        this.setStatus(`<p class="empty">No se pudieron cargar las fotos. <button class="link" id="retry">Reintentar</button></p>`);
        $('#retry', this.root)?.addEventListener('click', retry);
      } else {
        this.setStatus(this.photos.length ? '' : `<p class="empty">📴 Sin conexión. Las fotos se cargarán cuando vuelva.</p>`);
      }
      addEventListener('online', retry, { once: true });
    } finally {
      this.loading = false;
    }
    // Si la página no llena la pantalla, el observador no volverá a avisar: pide otra.
    if (!this.done && !this.failed && this.root.isConnected) {
      const s = $('#sentinel', this.root).getBoundingClientRect();
      if (s.top < innerHeight + 1200) this.loadMore();
    }
  }

  /** Solo las fotos subidas desde la última vez (consulta muy ligera). */
  async poll() {
    if (this.loading || !navigator.onLine) return;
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
    this.photos.sort((a, b) => b.createdAt - a.createdAt);

    // Si la foto es una de las nuestras que ya se ve (subida desde este móvil), se reutiliza
    // ese hueco en lugar de añadirla otra vez: no parpadea ni se recoloca.
    list = list.filter((p) => {
      const el = [...this.root.querySelectorAll('[data-pending]')].find((x) => p.thumbUrl.includes(x.dataset.pending));
      if (!el) return true;
      el.removeAttribute('data-pending');
      el.classList.remove('is-pending');
      el.dataset.id = p.id;
      el.querySelector('.m-state')?.remove();
      return false;
    });

    // Las nuevas van arriba en orden (la más reciente la primera), las de paginación abajo.
    const ordered = where === 'start' ? [...list].reverse() : list;
    for (const p of ordered) this.place(this.item(p), p.ratio, where);
  }

  /** Coloca una foto en la columna más corta (arriba o abajo). */
  place(el, ratio, where) {
    const col = this.heights[0] <= this.heights[1] ? 0 : 1;
    this.heights[col] += ratio + 0.06; // altura relativa (+ hueco entre fotos)
    if (where === 'start') this.cols[col].prepend(el);
    else this.cols[col].append(el);
  }

  /** Foto propia recién elegida: se ve ya (desde el móvil) mientras se sube. */
  addPending(pending) {
    if (this.root.querySelector(`[data-pending="${pending.id}"]`)) return;
    this.pendingUrls ??= [];
    const url = URL.createObjectURL(pending.thumb);
    this.pendingUrls.push(url);
    const el = document.createElement('div');
    el.className = 'm-item ready is-pending';
    el.dataset.pending = pending.id;
    el.style.aspectRatio = `${pending.width} / ${pending.height}`;
    el.innerHTML = `
      <img src="${url}" alt="Tu foto">
      <span class="m-state">${navigator.onLine ? '⏳ Subiendo…' : '📴 Pendiente de subir'}</span>
      <span class="m-meta">
        <span class="m-avatar">${esc(pending.uploadedByName.charAt(0).toUpperCase())}</span>
        <span class="m-name">${esc(pending.uploadedByName)}</span>
      </span>`;
    this.place(el, pending.ratio, 'start');
  }

  /** Subida terminada: se quita el aviso; el tiempo real traerá la foto definitiva al mismo hueco. */
  markUploaded(id) {
    const el = this.root.querySelector(`[data-pending="${id}"] .m-state`);
    if (el) { el.textContent = '✓ Subida'; el.classList.add('ok'); }
    // Por si el tiempo real no está disponible, se pregunta enseguida por las novedades.
    setTimeout(() => this.poll(), 1500);
  }

  removeItem(id) {
    this.root.querySelector(`[data-id="${CSS.escape(id)}"]`)?.remove();
    this.photos = this.photos.filter((p) => p.id !== id);
    this.ids.delete(id);
  }

  updateQueueUi() {
    if (!this.root?.isConnected) return;
    const pending = this.uploadService.pendingFor(this.auth.user.username);
    pending.forEach((p) => this.addPending(p)); // las que aún no se veían (p. ej. al abrir la web)
    if (pending.length && $('#status', this.root).querySelector('.empty-state')) this.setStatus('');
    const mine = pending.length;
    const badge = $('.fab-badge', this.root);
    badge.hidden = !mine;
    badge.textContent = mine;
    const note = $('#offline-note', this.root);
    note.hidden = navigator.onLine;
    note.textContent = mine
      ? `📴 Sin conexión. ${mine === 1 ? 'Tu foto se subirá' : `Tus ${mine} fotos se subirán`} solas cuando vuelva.`
      : '📴 Sin conexión. Puedes seguir haciendo fotos: se subirán solas cuando vuelva.';
    this.root.querySelectorAll('[data-pending] .m-state:not(.ok)').forEach((s) => {
      s.textContent = navigator.onLine ? '⏳ Subiendo…' : '📴 Pendiente de subir';
    });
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
    fab.classList.add('busy');
    scrollTo({ top: 0, behavior: 'smooth' });
    // Solo se espera a preparar (comprimir) las fotos; la subida sigue en segundo plano.
    const { queued, failed } = await this.uploadService.enqueue(files, (done, total) => {
      ring.style.strokeDashoffset = 100 - (done / total) * 100;
      count.textContent = `${done}/${total}`;
    });
    fab.classList.remove('busy');
    input.value = '';
    if (queued) toast(navigator.onLine ? (queued === 1 ? '¡Foto añadida! 💕' : `¡${queued} fotos añadidas! 💕`)
                                       : 'Sin conexión: se subirán solas cuando vuelva 📴', 'ok');
    if (failed) toast(`${failed} foto(s) no se pudieron preparar.`, 'error');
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
      attachZoom(viewer.querySelector('.viewer-img'));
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
    const zoomed = () => viewer.querySelector('.viewer-img')?.dataset.zoom === '1';
    viewer.addEventListener('touchstart', (e) => { startX = e.touches.length === 1 && !zoomed() ? e.touches[0].clientX : null; }, { passive: true });
    viewer.addEventListener('touchend', (e) => {
      if (startX === null || zoomed()) { startX = null; return; }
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
