import { esc, $, toast, timeAgo, confirmDialog } from './ui.js';

const fmt = (s) => `0:${String(Math.floor(s)).padStart(2, '0')}`;
const RING = 2 * Math.PI * 44; // perímetro del círculo del botón de grabar

/** Juego "Esta es mi primera copa": muro de vídeos de hasta 30 s, grabar y subir. */
export class FirstDrinkController {
  constructor({ auth, videoService, videoUploads }) {
    Object.assign(this, { auth, videoService, uploads: videoUploads });
    this.videos = [];
    this.urls = new Map(); // id pendiente -> objectURL de su portada
    this.offs = [];
  }

  render(root) {
    this.root = root;
    const max = this.videoService.maxSeconds;
    root.innerHTML = `
      <div class="copa">
        <header class="page-head">
          <p class="eyebrow">Minijuego</p>
          <h1 class="title">Esta es mi primera copa 🥂</h1>
          <p class="lead">Graba un vídeo de hasta ${max} s diciendo <b>«esta es mi primera copa»</b>… ¡aunque todos sepamos que no lo es! 😉</p>
        </header>
        <div class="copa-actions">
          <button class="btn btn-primary copa-rec" id="copa-rec">🎥 Grabar vídeo</button>
          <button class="btn btn-soft" id="copa-gallery">📁 Subir de la galería</button>
          <input type="file" accept="video/*" hidden id="copa-file">
          <input type="file" accept="video/*" capture="user" hidden id="copa-native">
        </div>
        <h2 class="section-title">Los vídeos <small id="copa-count"></small></h2>
        <div class="copa-grid" id="copa-grid"><div class="loader"></div></div>
      </div>`;

    $('#copa-rec', root).addEventListener('click', () => {
      if (this.videoService.canRecord()) this.openRecorder();
      else $('#copa-native', root).click(); // móviles sin grabación en la web: cámara del sistema
    });
    $('#copa-gallery', root).addEventListener('click', () => $('#copa-file', root).click());
    const onFile = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) this.openGalleryPreview(f); };
    $('#copa-file', root).addEventListener('change', onFile);
    $('#copa-native', root).addEventListener('change', onFile);
    $('#copa-grid', root).addEventListener('click', (e) => {
      const card = e.target.closest('.copa-card[data-id]');
      if (card) this.openPlayer(card.dataset.id);
    });

    const on = (type, fn) => { this.uploads.addEventListener(type, fn); this.offs.push(() => this.uploads.removeEventListener(type, fn)); };
    on('queued', () => this.draw());
    on('uploaded', () => this.load());
    on('change', () => this.draw());
    on('error', (e) => toast(`No se pudo subir un vídeo: ${e.detail.message}. Se reintentará.`, 'error'));
    this.offs.push(this.videoService.subscribe((ev) => {
      if (ev.type === 'added' && !this.videos.some((v) => v.id === ev.video.id)) this.videos.unshift(ev.video);
      if (ev.type === 'removed') this.videos = this.videos.filter((v) => v.id !== ev.id);
      this.draw();
    }));
    this.load();
  }

  async load() {
    try {
      this.videos = await this.videoService.page({ limit: 60 });
      this.failed = false;
    } catch (e) {
      console.error(e);
      this.failed = true;
    }
    this.draw();
  }

  posterFor(p) {
    if (!this.urls.has(p.id)) this.urls.set(p.id, URL.createObjectURL(p.poster));
    return this.urls.get(p.id);
  }

  draw() {
    const grid = this.root && $('#copa-grid', this.root);
    if (!grid?.isConnected) return;
    const pending = this.videoService.pending().filter((p) => !this.videos.some((v) => v.id === p.id));
    const card = (v) => `
      <button class="copa-card" data-id="${esc(v.id)}" aria-label="Ver el vídeo de ${esc(v.uploadedByName)}">
        ${v.posterUrl ? `<img src="${esc(v.posterUrl)}" alt="" loading="lazy" decoding="async">` : '<span class="copa-noposter">🥂</span>'}
        <span class="copa-play" aria-hidden="true">▶</span>
        <span class="copa-dur">${fmt(v.duration)}</span>
        <span class="copa-name">${esc(v.uploadedByName)}</span>
      </button>`;
    const pend = (p) => `
      <div class="copa-card pending">
        <img src="${esc(this.posterFor(p))}" alt="">
        <span class="copa-state">${this.uploads.online ? '<i class="spin"></i> Subiendo…' : '📶 Se subirá al volver la conexión'}</span>
        <span class="copa-name">Tú</span>
      </div>`;
    const total = this.videos.length;
    $('#copa-count', this.root).textContent = total ? `(${total})` : '';
    grid.innerHTML = pending.length || total
      ? pending.map(pend).join('') + this.videos.map(card).join('')
      : this.failed
        ? '<p class="empty">No se han podido cargar los vídeos. Revisa la conexión.</p>'
        : '<p class="empty">Aún no hay vídeos. ¡Estrena tú el muro con tu «primera» copa! 🍸</p>';
  }

  // ───────── Grabar desde la web ─────────
  async openRecorder() {
    const rec = this.recorder = this.videoService.createRecorder();
    const ov = this.overlay = document.createElement('div');
    ov.className = 'copa-recorder';
    ov.innerHTML = `
      <video class="copa-live mirror" autoplay muted playsinline></video>
      <div class="copa-top">
        <button class="copa-round" data-a="close" aria-label="Cerrar">✕</button>
        <span class="copa-timer">${fmt(0)} / ${fmt(this.videoService.maxSeconds)}</span>
        <button class="copa-round" data-a="flip" aria-label="Cambiar de cámara">🔄</button>
      </div>
      <p class="copa-hint">Di: «Esta es mi primera copa» 🥂</p>
      <div class="copa-bottom">
        <button class="copa-shutter" data-a="rec" aria-label="Grabar">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" class="track"/><circle cx="50" cy="50" r="44" class="bar" style="stroke-dasharray:${RING};stroke-dashoffset:${RING}"/></svg>
          <span class="dot"></span>
        </button>
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('no-scroll');
    const live = $('.copa-live', ov);
    const timer = $('.copa-timer', ov);
    const bar = $('.bar', ov);
    const shutter = $('.copa-shutter', ov);

    const openCam = async (facing) => {
      try {
        live.srcObject = await rec.open(facing);
        live.classList.toggle('mirror', facing === 'user');
        await live.play().catch(() => {});
      } catch (e) {
        console.error(e);
        this.closeOverlay();
        toast('No se ha podido abrir la cámara. Revisa los permisos o sube un vídeo de la galería.', 'error');
      }
    };
    const stop = async () => {
      if (!rec.recording) return;
      shutter.disabled = true;
      const data = await rec.stop(live);
      rec.close();
      this.closeOverlay();
      if (data) this.openPreview({ url: URL.createObjectURL(data.video), data });
    };

    ov.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'close') { rec.close(); this.closeOverlay(); }
      if (a === 'flip' && !rec.recording) openCam(rec.facingMode === 'user' ? 'environment' : 'user');
      if (a === 'rec') {
        if (rec.recording) return stop();
        ov.classList.add('recording');
        rec.start(live, {
          onTick: (s) => {
            timer.textContent = `${fmt(s)} / ${fmt(this.videoService.maxSeconds)}`;
            bar.style.strokeDashoffset = String(RING * (1 - s / this.videoService.maxSeconds));
          },
          onAutoStop: stop,
        });
      }
    });
    await openCam('user');
  }

  // ───────── Vídeo de la galería ─────────
  async openGalleryPreview(file) {
    const url = URL.createObjectURL(file);
    this.openPreview({ url, file });
    const error = await this.videoService.check(file);
    if (error && this.overlay) {
      $('.copa-preview-error', this.overlay).textContent = error;
      $('[data-a="send"]', this.overlay).disabled = true;
    }
  }

  /** Ver el vídeo antes de subirlo: "Repetir" o "Subir". */
  openPreview({ url, data, file }) {
    const ov = this.overlay = document.createElement('div');
    ov.className = 'copa-recorder copa-preview';
    ov.innerHTML = `
      <video src="${url}" autoplay loop playsinline controls></video>
      <p class="copa-preview-error" role="alert"></p>
      <div class="copa-progress" hidden><span></span><small>Preparando el vídeo…</small></div>
      <div class="copa-choice">
        <button class="btn btn-soft" data-a="again">${data ? '↺ Repetir' : 'Elegir otro'}</button>
        <button class="btn btn-primary" data-a="send">Subir 🥂</button>
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('no-scroll');
    const player = $('video', ov);

    ov.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'again') {
        this.closeOverlay();
        URL.revokeObjectURL(url);
        if (data) this.openRecorder(); else $('#copa-file', this.root).click();
      }
      if (a === 'send') {
        if (data) return this.send(data, url);
        // Galería: hay que empezar a prepararlo dentro de este mismo toque (iPhone).
        const job = this.videoService.startGallery(file);
        player.pause();
        ov.classList.add('busy');
        const bar = $('.copa-progress', ov);
        bar.hidden = false;
        try {
          const ready = await job.prepare((p) => {
            bar.querySelector('span').style.width = `${Math.round(p * 100)}%`;
            bar.querySelector('small').textContent = `Preparando el vídeo… ${Math.round(p * 100)} %`;
          });
          this.send(ready, url);
        } catch (err) {
          ov.classList.remove('busy');
          bar.hidden = true;
          $('.copa-preview-error', ov).textContent = err.message;
        }
      }
    });
  }

  async send(data, url) {
    try {
      await this.videoService.enqueue(data);
      this.closeOverlay();
      URL.revokeObjectURL(url);
      toast(this.uploads.online ? '¡Vídeo en camino! 🥂' : 'Sin conexión: se subirá solo al volver 📶');
      this.draw();
    } catch (e) {
      console.error(e);
      toast('No se pudo guardar el vídeo. Inténtalo de nuevo.', 'error');
    }
  }

  // ───────── Reproductor ─────────
  openPlayer(id) {
    const v = this.videos.find((x) => x.id === id);
    if (!v) return;
    const ov = this.overlay = document.createElement('div');
    ov.className = 'copa-recorder copa-player';
    ov.innerHTML = `
      <video src="${esc(v.url)}" ${v.posterUrl ? `poster="${esc(v.posterUrl)}"` : ''} autoplay playsinline controls></video>
      <div class="copa-top">
        <button class="copa-round" data-a="close" aria-label="Cerrar">✕</button>
        <div class="copa-who"><b>${esc(v.uploadedByName)}</b><small>${esc(timeAgo(v.createdAt))}</small></div>
        ${this.auth.isAdmin ? '<button class="copa-round" data-a="delete" aria-label="Borrar vídeo">🗑️</button>' : '<span></span>'}
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('no-scroll');
    ov.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'close') this.closeOverlay();
      if (a === 'delete' && await confirmDialog(`¿Borrar el vídeo de ${v.uploadedByName}?`, { ok: 'Borrar', danger: true })) {
        try {
          await this.videoService.remove(v.id);
          this.videos = this.videos.filter((x) => x.id !== v.id);
          this.closeOverlay();
          this.draw();
          toast('Vídeo borrado');
        } catch (err) { toast(err.message, 'error'); }
      }
    });
  }

  closeOverlay() {
    const ov = this.overlay;
    if (!ov) return;
    this.overlay = null;
    ov.querySelectorAll('video').forEach((v) => { v.pause(); v.removeAttribute('src'); v.srcObject = null; v.load(); });
    ov.remove();
    document.body.classList.remove('no-scroll');
  }

  destroy() {
    this.recorder?.close();
    this.closeOverlay();
    this.offs.forEach((off) => off());
    this.urls.forEach((u) => URL.revokeObjectURL(u));
  }
}
