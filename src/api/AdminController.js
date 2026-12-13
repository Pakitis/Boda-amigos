import { esc, $, toast, confirmDialog } from './ui.js';

const DEFAULT_PASSWORD = 'boda2027';

export class AdminController {
  constructor({ auth, wedding, guestService, photoService }) {
    Object.assign(this, { auth, wedding, guestService, photoService });
  }

  render(root) {
    this.root = root;
    const ready = this.photoService.canDownloadAll();
    root.innerHTML = `
      <section class="page admin">
        <header class="page-head">
          <p class="eyebrow">Solo administradores</p>
          <h1 class="title">Panel de los novios</h1>
        </header>

        <div class="card">
          <h2 class="card-title">📦 Álbum completo</h2>
          <p class="muted">${ready
            ? '¡La boda ha terminado! Descarga todas las fotos en un archivo comprimido (.zip), ordenadas por invitado.'
            : `La descarga se activará cuando termine la boda: <b>${esc(this.wedding.formattedEnd())}</b>.`}</p>
          <button class="btn btn-primary btn-block" id="zip" ${ready ? '' : 'disabled'}>
            ${ready ? 'Descargar fotos (.zip)' : '🔒 Disponible tras la boda'}
          </button>
          <div class="progress" hidden><div class="progress-bar"></div><small></small></div>
        </div>

        <div class="card">
          <h2 class="card-title">💌 Añadir invitado</h2>
          <form id="guest-form" class="stack" novalidate>
            <label class="field light"><span>Nombre</span><input name="name" placeholder="p. ej. Lucía Pérez" autocomplete="off"></label>
            <label class="field light"><span>Usuario</span><input name="username" placeholder="se genera solo" autocapitalize="none" spellcheck="false" autocomplete="off"></label>
            <label class="field light"><span>Contraseña</span><input name="password" value="${DEFAULT_PASSWORD}" autocapitalize="none" autocomplete="off"></label>
            <label class="check"><input type="checkbox" name="isAdmin"> <span>Hacer administrador</span></label>
            <button class="btn btn-primary btn-block" type="submit">Añadir</button>
          </form>
        </div>

        <div class="card">
          <h2 class="card-title">👥 Invitados <small id="guest-count"></small></h2>
          <ul class="guest-list" id="guests"><div class="loader"></div></ul>
        </div>

        <div class="card">
          <h2 class="card-title">🧹 Moderar fotos <small id="photo-count"></small></h2>
          <p class="muted">Toca la papelera para borrar una foto que no guste.</p>
          <div class="gallery mod" id="mod"><div class="loader"></div></div>
        </div>
      </section>`;

    this.bindGuestForm();
    $('#zip', root).addEventListener('click', () => this.downloadZip());
    $('#guests', root).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-user]');
      if (btn) this.removeGuest(btn.dataset.delUser, btn.dataset.name);
    });
    $('#mod', root).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-photo]');
      if (btn) this.removePhoto(btn.dataset.delPhoto);
    });
    this.loadGuests();
    this.loadPhotos();
  }

  bindGuestForm() {
    const form = $('#guest-form', this.root);
    let touched = false;
    form.username.addEventListener('input', () => { touched = form.username.value !== ''; });
    form.name.addEventListener('input', () => {
      if (!touched) form.username.value = this.guestService.suggestUsername(form.name.value);
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        const username = await this.guestService.add({
          name: form.name.value,
          username: form.username.value,
          password: form.password.value,
          isAdmin: form.isAdmin.checked,
        });
        toast(`Añadido. Usuario: ${username} · Contraseña: ${form.password.value}`, 'ok');
        form.name.value = '';
        form.username.value = '';
        form.password.value = DEFAULT_PASSWORD;
        form.isAdmin.checked = false;
        touched = false;
        this.loadGuests();
      } catch (err) {
        toast(err.message, 'error');
      }
      btn.disabled = false;
    });
  }

  async loadGuests() {
    try {
      const guests = await this.guestService.list();
      $('#guest-count', this.root).textContent = `(${guests.length})`;
      $('#guests', this.root).innerHTML = guests.map((g) => `
        <li>
          <span class="avatar sm">${esc(g.initial)}</span>
          <span class="g-info"><b>${esc(g.name)}</b><small>@${esc(g.username)}${g.isAdmin ? ' · <span class="tag">admin</span>' : ''}</small></span>
          ${g.username === this.auth.user.username ? '' :
            `<button class="icon-btn" data-del-user="${esc(g.username)}" data-name="${esc(g.name)}" aria-label="Borrar ${esc(g.name)}">🗑️</button>`}
        </li>`).join('');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async loadPhotos() {
    try {
      const photos = await this.photoService.list();
      $('#photo-count', this.root).textContent = `(${photos.length})`;
      $('#mod', this.root).innerHTML = photos.length
        ? photos.map((p) => `
            <div class="photo">
              <img src="${esc(p.thumbUrl)}" loading="lazy" alt="">
              <span class="by">${esc(p.uploadedByName)}</span>
              <button class="del" data-del-photo="${esc(p.id)}" aria-label="Borrar foto">🗑️</button>
            </div>`).join('')
        : '<p class="empty">No hay fotos todavía.</p>';
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async removeGuest(username, name) {
    if (!(await confirmDialog(`¿Borrar a ${name}? Ya no podrá entrar y saldrá del ranking.`, { ok: 'Borrar', danger: true }))) return;
    try {
      await this.guestService.remove(username);
      toast('Invitado borrado.');
      this.loadGuests();
    } catch (e) { toast(e.message, 'error'); }
  }

  async removePhoto(id) {
    if (!(await confirmDialog('¿Borrar esta foto? No se puede deshacer.', { ok: 'Borrar', danger: true }))) return;
    try {
      await this.photoService.remove(id);
      toast('Foto borrada.');
      this.loadPhotos();
    } catch (e) { toast(e.message, 'error'); }
  }

  async downloadZip() {
    const btn = $('#zip', this.root);
    const bar = $('.progress', btn.parentElement);
    btn.disabled = true;
    bar.hidden = false;
    try {
      const total = await this.photoService.downloadZip((done, all) => {
        $('.progress-bar', bar).style.width = `${Math.round((done / all) * 100)}%`;
        $('small', bar).textContent = `Preparando ${done} de ${all}…`;
      });
      toast(`ZIP listo con ${total} fotos 🎉`, 'ok');
    } catch (e) {
      toast(e.message, 'error');
    }
    bar.hidden = true;
    btn.disabled = false;
  }
}
