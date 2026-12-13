import { esc, $, toast, timeAgo } from './ui.js';

export class PhotosController {
  constructor({ auth, photoService }) {
    Object.assign(this, { auth, photoService });
    this.filter = 'all';
    this.photos = [];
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
        <div class="masonry" id="gallery"><div class="loader"></div></div>

        <label class="fab" aria-label="Subir fotos">
          <input type="file" accept="image/*" multiple hidden>
          <svg class="fab-ring" viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r="33" pathLength="100"></circle>
          </svg>
          <span class="fab-plus">+</span>
          <span class="fab-count"></span>
        </label>
      </section>`;

    $('input[type=file]', root).addEventListener('change', (e) => this.upload([...e.target.files], e.target));
    root.querySelectorAll('[data-filter]').forEach((chip) => chip.addEventListener('click', () => {
      this.filter = chip.dataset.filter;
      root.querySelectorAll('[data-filter]').forEach((c) => c.classList.toggle('active', c === chip));
      this.draw();
    }));
    $('#gallery', root).addEventListener('click', (e) => {
      const item = e.target.closest('[data-id]');
      if (item) this.openViewer(item.dataset.id);
    });

    this.load();
    this.interval = setInterval(() => this.load(), 15_000); // ver fotos nuevas de otros invitados
  }

  destroy() { clearInterval(this.interval); }

  async load() {
    if (this.uploading) return;
    try {
      const photos = await this.photoService.list();
      // Evita repintar (y que parpadee) si no ha cambiado nada.
      const key = photos.map((p) => p.id).join();
      if (key === this.lastKey) return;
      this.lastKey = key;
      this.photos = photos;
      this.draw();
    } catch (e) {
      console.error(e);
      if (!this.photos.length) {
        $('#gallery', this.root).innerHTML = `<p class="empty">No se pudieron cargar las fotos. Revisa tu conexión.</p>`;
      }
    }
  }

  visible() {
    return this.filter === 'mine'
      ? this.photos.filter((p) => p.uploadedBy === this.auth.user.username)
      : this.photos;
  }

  draw() {
    const gallery = $('#gallery', this.root);
    if (!gallery) return;
    const people = new Set(this.photos.map((p) => p.uploadedBy)).size;
    $('#stats', this.root).innerHTML = this.photos.length
      ? `<span>📸 ${this.photos.length} ${this.photos.length === 1 ? 'foto' : 'fotos'}</span><span>💕 ${people} ${people === 1 ? 'invitado' : 'invitados'}</span>`
      : '<span>Comparte lo que vives hoy con todos</span>';

    const list = this.visible();
    gallery.innerHTML = list.length
      ? list.map((p, i) => `
          <button class="m-item" data-id="${esc(p.id)}" style="--i:${Math.min(i, 12)}">
            <img src="${esc(p.thumbUrl)}" loading="lazy" alt="Foto de ${esc(p.uploadedByName)}" onload="this.parentNode.classList.add('ready')">
            <span class="m-meta">
              <span class="m-avatar">${esc(p.uploadedByName.charAt(0).toUpperCase())}</span>
              <span class="m-name">${esc(p.uploadedByName)}</span>
            </span>
          </button>`).join('')
      : `<div class="empty-state">
           <div class="empty-icon">📷</div>
           <b>${this.filter === 'mine' ? 'Aún no has subido fotos' : 'El álbum está esperando'}</b>
           <p>Toca el <span class="mini-plus">+</span> de abajo para añadir tus fotos.</p>
         </div>`;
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
    this.lastKey = null;
    await this.load();
  }

  openViewer(id) {
    const list = this.visible();
    let index = list.findIndex((p) => p.id === id);
    const viewer = document.createElement('div');
    viewer.className = 'viewer';
    const show = () => {
      const p = list[index];
      viewer.innerHTML = `
        <button class="viewer-close" aria-label="Cerrar">✕</button>
        <img src="${esc(p.url)}" alt="">
        <div class="viewer-info"><b>${esc(p.uploadedByName)}</b><small>${esc(timeAgo(p.createdAt))}</small></div>`;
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
      if (e.target.closest('.viewer-close') || e.target === viewer) viewer.remove();
    });
    document.body.appendChild(viewer);
  }
}
