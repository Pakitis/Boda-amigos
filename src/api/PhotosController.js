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
      <section class="page">
        <header class="page-head">
          <p class="eyebrow">Álbum compartido</p>
          <h1 class="title">Fotos de la boda</h1>
          <p class="lead">Sube las fotos que vayas haciendo. Aparecerán con tu nombre para que todos las vean.</p>
        </header>

        <label class="upload">
          <input type="file" accept="image/*" multiple hidden>
          <span class="upload-icon">＋</span>
          <span><b>Subir fotos</b><small>Puedes elegir varias a la vez</small></span>
        </label>
        <div class="progress" hidden><div class="progress-bar"></div><small></small></div>

        <div class="chips">
          <button class="chip active" data-filter="all">Todas</button>
          <button class="chip" data-filter="mine">Mis fotos</button>
        </div>
        <div class="gallery" id="gallery"><div class="loader"></div></div>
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
    this.interval = setInterval(() => this.load(), 20_000); // ver fotos nuevas de otros invitados
  }

  destroy() { clearInterval(this.interval); }

  async load() {
    try {
      this.photos = await this.photoService.list();
      this.draw();
    } catch (e) {
      console.error(e);
      $('#gallery', this.root).innerHTML = `<p class="empty">No se pudieron cargar las fotos. Revisa tu conexión.</p>`;
    }
  }

  visible() {
    return this.filter === 'mine'
      ? this.photos.filter((p) => p.uploadedBy === this.auth.user.username)
      : this.photos;
  }

  draw() {
    const list = this.visible();
    const gallery = $('#gallery', this.root);
    if (!gallery) return;
    gallery.innerHTML = list.length
      ? list.map((p) => `
          <button class="photo" data-id="${esc(p.id)}">
            <img src="${esc(p.thumbUrl)}" loading="lazy" alt="Foto de ${esc(p.uploadedByName)}">
            <span class="by">${esc(p.uploadedByName)}</span>
          </button>`).join('')
      : `<p class="empty">${this.filter === 'mine' ? 'Aún no has subido ninguna foto.' : 'Todavía no hay fotos. ¡Sé el primero en subir una! 📷'}</p>`;
  }

  async upload(files, input) {
    if (!files.length) return;
    const bar = $('.progress', this.root);
    bar.hidden = false;
    const setProgress = (done, total) => {
      $('.progress-bar', bar).style.width = `${Math.round((done / total) * 100)}%`;
      $('small', bar).textContent = `Subiendo ${Math.min(done + 1, total)} de ${total}…`;
    };
    setProgress(0, files.length);
    const { uploaded, failed } = await this.photoService.upload(files, setProgress);
    bar.hidden = true;
    input.value = '';
    if (uploaded) toast(uploaded === 1 ? '¡Foto subida! 💕' : `¡${uploaded} fotos subidas! 💕`, 'ok');
    if (failed) toast(`${failed} foto(s) no se pudieron subir.`, 'error');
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
