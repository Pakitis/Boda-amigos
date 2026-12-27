import { esc, img, $ } from './ui.js';

/** Pantalla a la que lleva el enlace de invitación: cada invitado crea su usuario. */
export class RegisterController {
  constructor({ config, wedding, inviteService, code, onDone }) {
    Object.assign(this, { config, wedding, inviteService, code, onDone });
  }

  async render(root) {
    this.root = root;
    const [a, b] = this.config.coupleNames.split('&').map((s) => s.trim());
    root.innerHTML = `
      <section class="login">
        <div class="petals" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="arch arch-sm">${img(this.config.couplePhoto, 'alt="La pareja"')}</div>
        <p class="eyebrow">Estás invitado a la boda de</p>
        <h1 class="names">${esc(a)} <span>&amp;</span> ${esc(b)}</h1>
        <p class="login-date">${esc(this.wedding.formattedDate())}</p>
        <div id="register-body"><div class="loader"></div></div>
      </section>`;

    let valid;
    try { valid = await this.inviteService.check(this.code); }
    catch { valid = null; }
    const body = $('#register-body', root);
    if (!body) return;
    if (!valid) {
      body.innerHTML = `
        <div class="card login-card">
          <p class="register-msg">${valid === null
            ? '📴 No hay conexión. Para registrarte necesitas internet.'
            : '💌 Este enlace de invitación ya no es válido. Pide uno nuevo a los novios.'}</p>
          <a class="btn btn-soft btn-block" href="#">Ya tengo usuario</a>
        </div>`;
      return;
    }

    body.innerHTML = `
      <form class="card login-card" novalidate>
        <p class="register-msg">Crea tu usuario para subir fotos y jugar 💕</p>
        <label class="field">
          <span>Tu nombre</span>
          <input name="name" autocomplete="name" placeholder="p. ej. Lucía Pérez" maxlength="40" required>
        </label>
        <label class="field">
          <span>Usuario</span>
          <input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="se genera solo" maxlength="30" required>
        </label>
        <label class="field">
          <span>Contraseña</span>
          <input name="password" type="password" autocomplete="new-password" placeholder="mínimo 4 caracteres" required>
        </label>
        <button class="btn btn-primary btn-block" type="submit">Registrarme</button>
        <p class="form-error" aria-live="polite"></p>
      </form>
      <p class="hint">¿Ya tienes usuario? <a href="#">Entra aquí</a></p>`;

    const form = $('form', body);
    let touched = false;
    form.username.addEventListener('input', () => { touched = form.username.value !== ''; });
    form.name.addEventListener('input', () => {
      if (!touched) form.username.value = this.inviteService.suggestUsername(form.name.value);
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button', form);
      const error = $('.form-error', form);
      btn.disabled = true;
      btn.textContent = 'Creando tu usuario…';
      error.textContent = '';
      try {
        await this.inviteService.register(this.code, {
          name: form.name.value, username: form.username.value, password: form.password.value,
        });
        this.onDone();
      } catch (err) {
        error.textContent = err.message;
        btn.disabled = false;
        btn.textContent = 'Registrarme';
      }
    });
  }
}
