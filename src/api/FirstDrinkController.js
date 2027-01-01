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
        <h2 class="section-title" id="copa-title">Los vídeos <small id="copa-count"></small></h2>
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
    root.addEventListener('click', (e) => {
      const folder = e.target.closest('[data-folder]');
      if (folder) { this.folder = folder.dataset.folder; this.draw(); $('#copa-grid', root).scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      if (e.target.closest('[data-back]')) { this.folder = null; this.draw(); return; }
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
      this.videos = await this.videoService.page({ limit: 1000 });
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

  /** Carpetas por persona: cada una con sus vídeos de más antiguo (nº 1) a más reciente. */
  folders() {
    const me = this.auth.user;
    const map = new Map();
    const folder = (username, name) => {
      if (!map.has(username)) map.set(username, { username, name, videos: [], pending: [] });
      return map.get(username);
    };
    for (const v of this.videos) folder(v.uploadedBy || v.uploadedByName, v.uploadedByName).videos.push(v);
    const pending = this.videoService.pending().filter((p) => !this.videos.some((v) => v.id === p.id));
    if (pending.length) folder(me.username, me.name).pending.push(...pending);
    for (const f of map.values()) {
      f.videos.sort((a, b) => a.createdAt - b.createdAt);
      f.pending.sort((a, b) => a.createdAt - b.createdAt);
      f.count = f.videos.length + f.pending.length;
      f.cover = f.videos[f.videos.length - 1]?.posterUrl || (f.pending[0] && this.posterFor(f.pending[0])) || '';
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  }

  draw() {
    const grid = this.root && $('#copa-grid', this.root);
    if (!grid?.isConnected) return;
    const me = this.auth.user.username;
    const folders = this.folders();
    const total = folders.reduce((n, f) => n + f.count, 0);
    const current = this.folder && folders.find((f) => f.username === this.folder);
    if (this.folder && !current) this.folder = null;

    if (!current) {
      $('#copa-title', this.root).innerHTML = `Los vídeos <small>${total ? `(${total})` : ''}</small>`;
      grid.className = 'copa-folders';
      grid.innerHTML = folders.length
        ? folders.map((f) => `
          <button class="copa-folder ${f.username === me ? 'mine' : ''}" data-folder="${esc(f.username)}">
            <span class="copa-folder-cover">${f.cover ? `<img src="${esc(f.cover)}" alt="" loading="lazy" decoding="async">` : '🥂'}</span>
            <span class="copa-folder-info">
              <b>${esc(f.name)}${f.username === me ? ' <em>(tú)</em>' : ''}</b>
              <small>${f.count} ${f.count === 1 ? 'vídeo' : 'vídeos'}${f.pending.length ? ` · ${f.pending.some((p) => p.lastError) ? '⚠️ reintentando' : 'subiendo…'}` : ''}</small>
            </span>
            <span class="copa-folder-go" aria-hidden="true">›</span>
          </button>`).join('')
        : this.failed
          ? '<p class="empty">No se han podido cargar los vídeos. Revisa la conexión.</p>'
          : '<p class="empty">Aún no hay vídeos. ¡Estrena tú el muro con tu «primera» copa! 🍸</p>';
      return;
    }

    // Dentro de una carpeta: vídeos numerados por orden de subida (el primero es el nº 1).
    $('#copa-title', this.root).innerHTML = `
      <button class="copa-back" data-back aria-label="Volver a todas las carpetas">‹</button>
      ${esc(current.name)} <small>(${current.count})</small>`;
    grid.className = 'copa-grid';
    let n = 0;
    const card = (v) => `
      <button class="copa-card" data-id="${esc(v.id)}" aria-label="Ver el vídeo ${n} de ${esc(v.uploadedByName)}">
        ${v.posterUrl ? `<img src="${esc(v.posterUrl)}" alt="" loading="lazy" decoding="async">` : '<span class="copa-noposter">🥂</span>'}
        <span class="copa-num">${n}</span>
        <span class="copa-play" aria-hidden="true">▶</span>
        <span class="copa-dur">${fmt(v.duration)}</span>
        <span class="copa-name">${esc(timeAgo(v.createdAt))}</span>
      </button>`;
    const pend = (p) => `
      <div class="copa-card pending">
        <img src="${esc(this.posterFor(p))}" alt="">
        <span class="copa-num">${n}</span>
        <span class="copa-state">${!this.uploads.online ? '📶 Se subirá al volver la conexión'
          : p.lastError ? `⚠️ Reintentando…<small>${esc(p.lastError)}</small>` : '<i class="spin"></i> Subiendo…'}</span>
      </div>`;
    grid.innerHTML = current.videos.map((v) => { n++; return card(v); }).join('')
      + current.pending.map((p) => { n++; return pend(p); }).join('');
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
      // El objectURL no se libera aquí: en Safari puede cortar la subida que acaba de empezar.
      this.urls.set(`preview:${Date.now()}`, url);
      toast(this.uploads.online ? '¡Vídeo en camino! 🥂' : 'Sin conexión: se subirá solo al volver 📶');
      this.folder = this.auth.user.username;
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
        <div class="copa-who"><b>${esc(v.uploadedByName)} · nº ${this.numberOf(v)}</b><small>${esc(timeAgo(v.createdAt))}</small></div>
        ${this.videoService.canDelete(v) ? '<button class="copa-round" data-a="delete" aria-label="Borrar vídeo">🗑️</button>' : '<span></span>'}
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('no-scroll');
    ov.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'close') this.closeOverlay();
      if (a === 'delete' && await confirmDialog(v.uploadedBy === this.auth.user.username
        ? '¿Borrar tu vídeo? Se borrará para siempre.' : `¿Borrar el vídeo de ${v.uploadedByName}? Se borrará para siempre.`, { ok: 'Borrar', danger: true })) {
        try {
          await this.videoService.remove(v);
          this.videos = this.videos.filter((x) => x.id !== v.id);
          this.closeOverlay();
          this.draw();
          toast('Vídeo borrado');
        } catch (err) { toast(err.message, 'error'); }
      }
    });
  }

  numberOf(v) {
    const f = this.folders().find((x) => x.videos.includes(v));
    return f ? f.videos.indexOf(v) + 1 : 1;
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
