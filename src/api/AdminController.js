import { esc, $, toast, confirmDialog } from './ui.js';

const DEFAULT_PASSWORD = 'boda2027';

export class AdminController {
  constructor({ auth, wedding, guestService, photoService, wifiService, inviteService }) {
    Object.assign(this, { auth, wedding, guestService, photoService, wifiService, inviteService });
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
            ? '¡La boda ha terminado! Descarga todas las fotos en archivos comprimidos (.zip) de hasta 200 fotos, ordenadas por invitado.'
            : `La descarga se activará cuando termine la boda: <b>${esc(this.wedding.formattedEnd())}</b>.`}</p>
          <button class="btn btn-primary btn-block" id="zip" ${ready ? '' : 'disabled'}>
            ${ready ? 'Preparar descarga' : '🔒 Disponible tras la boda'}
          </button>
          <div class="zip-parts" id="zip-parts"></div>
          <div class="progress" hidden><div class="progress-bar"></div><small></small></div>
        </div>

        <div class="card">
          <h2 class="card-title">📶 WiFi de la boda</h2>
          <p class="muted">Solo lo ven los invitados que han entrado en la web. Aparece en Inicio con botón para conectarse y código QR.</p>
          <form id="wifi-form" class="stack" novalidate>
            <label class="field light"><span>Nombre de la red</span><input name="ssid" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="p. ej. Finca_Invitados"></label>
            <label class="field light"><span>Contraseña</span><input name="password" autocapitalize="none" spellcheck="false" autocomplete="off"></label>
            <label class="field light"><span>Seguridad</span>
              <select name="security">
                <option value="WPA">WPA / WPA2 / WPA3 (lo normal)</option>
                <option value="WEP">WEP (antigua)</option>
                <option value="nopass">Abierta, sin contraseña</option>
              </select>
            </label>
            <div class="row-btns">
              <button class="btn btn-primary" type="submit">Guardar WiFi</button>
              <button class="btn btn-soft" type="button" id="wifi-clear">Quitar</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h2 class="card-title">🔗 Enlace de invitación</h2>
          <p class="muted">Compártelo por WhatsApp o enseña el QR: cada invitado se registra solo con su nombre y contraseña.</p>
          <div id="invite"><div class="loader"></div></div>
        </div>

        <div class="card">
          <h2 class="card-title">💌 Añadir invitado a mano</h2>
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
          <div class="gallery mod" id="mod"></div>
          <div id="mod-status"><div class="loader"></div></div>
        </div>
      </section>`;

    this.bindGuestForm();
    this.bindWifiForm();
    this.loadInvite();
    $('#invite', root).addEventListener('click', (e) => {
      const action = e.target.closest('[data-invite]')?.dataset.invite;
      if (action) this.inviteAction(action);
    });
    $('#zip', root).addEventListener('click', () => this.prepareZip());
    $('#zip-parts', root).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-part]');
      if (btn) this.downloadZip(Number(btn.dataset.part), btn);
    });
    $('#guests', root).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-user]');
      if (btn) this.removeGuest(btn.dataset.delUser, btn.dataset.name);
    });
    $('#mod', root).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-photo]');
      if (btn) this.removePhoto(btn.dataset.delPhoto);
    });
    this.loadGuests();
    this.modPhotos = [];
    this.loadPhotos();
  }

  async loadInvite() {
    try {
      this.renderInvite(await this.inviteService.current());
    } catch (e) {
      $('#invite', this.root).innerHTML = `<p class="muted">No se pudo cargar el enlace: ${esc(e.message)}</p>`;
    }
  }

  renderInvite(link) {
    this.inviteLink = link;
    const box = $('#invite', this.root);
    if (!box) return;
    if (!link) {
      box.innerHTML = `
        <p class="muted">No hay ningún enlace activo.</p>
        <button class="btn btn-primary btn-block" data-invite="renew">Crear enlace de invitación</button>`;
      return;
    }
    box.innerHTML = `
      <div class="invite-link" data-invite="copy" title="Copiar">${esc(link)}</div>
      <div class="row-btns">
        <button class="btn btn-primary" data-invite="share">📤 Compartir</button>
        <button class="btn btn-soft" data-invite="copy">📋 Copiar</button>
      </div>
      <details class="wifi-qr invite-qr">
        <summary>Ver código QR para imprimir o enseñar</summary>
        <div class="qr-box" id="invite-qr"><div class="loader"></div></div>
      </details>
      <div class="row-btns invite-danger">
        <button class="btn btn-soft" data-invite="renew">🔄 Cambiar</button>
        <button class="btn btn-soft" data-invite="disable">⛔ Desactivar</button>
      </div>
      <small class="muted">Al cambiarlo o desactivarlo, el enlace anterior deja de funcionar. Los ya registrados siguen entrando.</small>`;
    $('.invite-qr', box).addEventListener('toggle', async (e) => {
      if (!e.target.open || this.inviteQrDone) return;
      this.inviteQrDone = true;
      $('#invite-qr', box).innerHTML = await this.inviteService.qrSvg(link);
    });
    this.inviteQrDone = false;
  }

  async inviteAction(action) {
    const link = this.inviteLink;
    try {
      if (action === 'copy') {
        await navigator.clipboard.writeText(link);
        toast('Enlace copiado 📋', 'ok');
      } else if (action === 'share') {
        const text = '¡Estás invitado! Regístrate en la web de la boda de Miriam & Alan para subir fotos y jugar 💕';
        if (navigator.share) {
          await navigator.share({ title: 'Boda de Miriam & Alan', text, url: link }).catch(() => {});
        } else {
          open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`, '_blank');
        }
      } else if (action === 'renew') {
        if (link && !(await confirmDialog('¿Crear un enlace nuevo? El actual dejará de funcionar.', { ok: 'Cambiar' }))) return;
        this.renderInvite(await this.inviteService.renew());
        toast('Enlace de invitación listo 🔗', 'ok');
      } else if (action === 'disable') {
        if (!(await confirmDialog('¿Desactivar el enlace? Nadie más podrá registrarse con él.', { ok: 'Desactivar', danger: true }))) return;
        await this.inviteService.disable();
        this.renderInvite(null);
        toast('Enlace desactivado.', 'ok');
      }
    } catch (e) {
      toast(e.message, 'error');
    }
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

  bindWifiForm() {
    const form = $('#wifi-form', this.root);
    const sync = () => { form.password.disabled = form.security.value === 'nopass'; };
    form.security.addEventListener('change', sync);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        await this.wifiService.save({ ssid: form.ssid.value, password: form.password.value, security: form.security.value });
        toast('WiFi guardado. Ya aparece en Inicio 📶', 'ok');
      } catch (err) { toast(err.message, 'error'); }
      btn.disabled = false;
    });
    $('#wifi-clear', this.root).addEventListener('click', async () => {
      if (!(await confirmDialog('¿Quitar el WiFi de la web?', { ok: 'Quitar', danger: true }))) return;
      try {
        await this.wifiService.clear();
        form.reset(); sync();
        toast('WiFi quitado.');
      } catch (err) { toast(err.message, 'error'); }
    });

    // Rellena con el WiFi guardado (si no se ha empezado a escribir).
    this.wifiService.get().then((wifi) => {
      if (!wifi || form.ssid.value) return;
      form.ssid.value = wifi.ssid;
      form.password.value = wifi.password;
      form.security.value = wifi.security;
      sync();
    }).catch(console.error);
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

  /** Moderación por páginas: con cientos de fotos no se cargan todas a la vez. */
  async loadPhotos({ more = false } = {}) {
    const PAGE = 30;
    const status = $('#mod-status', this.root);
    try {
      if (!more) {
        this.modPhotos = [];
        $('#mod', this.root).innerHTML = '';
        this.photoService.stats().then(({ photos }) => {
          $('#photo-count', this.root).textContent = `(${photos.toLocaleString('es-ES')})`;
        }).catch(console.error);
      }
      status.innerHTML = '<div class="loader"></div>';
      const page = await this.photoService.page({ limit: PAGE, before: this.modPhotos.at(-1)?.createdAt });
      this.modPhotos.push(...page);
      $('#mod', this.root).insertAdjacentHTML('beforeend', page.map((p) => `
        <div class="photo" data-photo="${esc(p.id)}">
          <img src="${esc(p.thumbUrl)}" loading="lazy" decoding="async" alt="">
          <span class="by">${esc(p.uploadedByName)}</span>
          <button class="del" data-del-photo="${esc(p.id)}" aria-label="Borrar foto">🗑️</button>
        </div>`).join(''));
      status.innerHTML = page.length === PAGE
        ? '<button class="btn btn-soft btn-block" id="mod-more">Ver más fotos</button>'
        : this.modPhotos.length ? '' : '<p class="empty">No hay fotos todavía.</p>';
      $('#mod-more', this.root)?.addEventListener('click', () => this.loadPhotos({ more: true }));
    } catch (e) {
      status.innerHTML = '';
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
      this.root.querySelector(`[data-photo="${CSS.escape(id)}"]`)?.remove();
      this.modPhotos = this.modPhotos.filter((p) => p.id !== id);
      const count = $('#photo-count', this.root);
      const n = Number(count.textContent.replace(/\D/g, '')) - 1;
      if (n >= 0) count.textContent = `(${n.toLocaleString('es-ES')})`;
    } catch (e) { toast(e.message, 'error'); }
  }

  async prepareZip() {
    const btn = $('#zip', this.root);
    btn.disabled = true;
    btn.textContent = 'Contando fotos…';
    try {
      const { photos, parts } = await this.photoService.zipParts();
      btn.hidden = true;
      $('#zip-parts', this.root).innerHTML = photos
        ? `<p class="muted">${photos.toLocaleString('es-ES')} fotos${parts > 1 ? ` en ${parts} partes. Descárgalas una a una` : ''}.</p>` +
          Array.from({ length: parts }, (_, i) => {
            const from = i * 200 + 1, to = Math.min((i + 1) * 200, photos);
            return `<button class="btn btn-primary btn-block" data-part="${i + 1}">
              ⬇️ ${parts > 1 ? `Parte ${i + 1} · fotos ${from}–${to}` : 'Descargar fotos (.zip)'}</button>`;
          }).join('')
        : '<p class="muted">Todavía no hay fotos.</p>';
    } catch (e) {
      toast(e.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Preparar descarga';
    }
  }

  async downloadZip(part, btn) {
    const bar = $('.progress', this.root.querySelector('#zip').parentElement);
    const buttons = this.root.querySelectorAll('[data-part]');
    buttons.forEach((b) => { b.disabled = true; });
    bar.hidden = false;
    try {
      const total = await this.photoService.downloadZip(part, (done, all) => {
        $('.progress-bar', bar).style.width = `${Math.round((done / all) * 100)}%`;
        $('small', bar).textContent = `Preparando ${done} de ${all}…`;
      });
      toast(`ZIP listo con ${total} fotos 🎉`, 'ok');
      btn.classList.replace('btn-primary', 'btn-soft');
      btn.textContent = `✅ ${btn.textContent.replace('⬇️', '').trim()}`;
    } catch (e) {
      toast(e.message, 'error');
    }
    bar.hidden = true;
    buttons.forEach((b) => { b.disabled = false; });
  }
}
