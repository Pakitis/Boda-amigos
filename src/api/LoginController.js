import { esc, img, $ } from './ui.js';

export class LoginController {
  constructor({ config, auth, wedding, onLogin }) {
    Object.assign(this, { config, auth, wedding, onLogin });
  }

  render(root) {
    const [a, b] = this.config.coupleNames.split('&').map((s) => s.trim());
    root.innerHTML = `
      <section class="login">
        <div class="petals" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="arch arch-sm">${img(this.config.couplePhoto, 'alt="La pareja"')}</div>
        <p class="eyebrow">Bienvenidos a la boda de</p>
        <h1 class="names">${esc(a)} <span>&amp;</span> ${esc(b)}</h1>
        <p class="login-date">${esc(this.wedding.formattedDate())}</p>

        <form class="card login-card" novalidate>
          <label class="field">
            <span>Usuario</span>
            <input name="user" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="tu usuario" required>
          </label>
          <label class="field">
            <span>Contraseña</span>
            <input name="pass" type="password" autocomplete="current-password" placeholder="••••••••" required>
          </label>
          <button class="btn btn-primary btn-block" type="submit">Entrar</button>
          <p class="form-error" aria-live="polite"></p>
        </form>
        <p class="hint">¿No tienes usuario? Pide a los novios el enlace de invitación 💌</p>
      </section>`;

    const form = $('form', root);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button', form);
      const error = $('.form-error', form);
      btn.disabled = true;
      btn.textContent = 'Entrando…';
      error.textContent = '';
      try {
        await this.auth.login(form.user.value, form.pass.value);
        this.onLogin();
      } catch (err) {
        error.textContent = err.message;
        btn.disabled = false;
        btn.textContent = 'Entrar';
      }
    });
  }
}
