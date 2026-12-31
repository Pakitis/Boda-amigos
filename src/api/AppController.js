import { esc, $, confirmDialog } from './ui.js';
import { LoginController } from './LoginController.js';
import { RegisterController } from './RegisterController.js';
import { WelcomeController } from './WelcomeController.js';
import { PhotosController } from './PhotosController.js';
import { GameController } from './GameController.js';
import { AdminController } from './AdminController.js';
import { FoodController } from './FoodController.js';
import { CountdownGateController } from './CountdownGateController.js';

const TABS = [
  { id: 'inicio', label: 'Inicio', icon: '💍', Controller: WelcomeController },
  { id: 'fotos', label: 'Fotos', icon: '📸', Controller: PhotosController },
  { id: 'juego', label: 'Juego', icon: '🐶', Controller: GameController },
  { id: 'comida', label: 'Comida', icon: '🍽️', Controller: FoodController },
  { id: 'admin', label: 'Admin', icon: '🔑', Controller: AdminController, adminOnly: true },
];

/** Controlador raíz: decide si se ve el login o la app y enruta entre pestañas (#inicio, #fotos...). */
export class AppController {
  constructor(deps) {
    this.deps = deps;
    this.current = null;
    addEventListener('hashchange', () => this.route());
    // Al volver a la web (desbloquear el móvil, cambiar de app): busca versión nueva y
    // comprueba si debe verse la cuenta atrás o ya la web completa.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
      const { auth, wedding } = this.deps;
      if (!auth.user || !this.root) return;
      const locked = wedding.isLockedFor(auth.user);
      if (locked !== (this.current instanceof CountdownGateController) && location.hash !== '#espera') this.route();
    });
  }

  async start(root) {
    this.root = root;
    // Entra al momento con la sesión guardada (también sin conexión); si el servidor
    // dice luego que ya no vale, vuelve a la pantalla de entrada.
    // La cola de subidas no debe retrasar la entrada: como mucho se espera un instante.
    const queue = this.deps.uploadService.start();
    await Promise.all([this.deps.auth.restore(() => this.route()), Promise.race([queue, new Promise((r) => setTimeout(r, 800))])]);
    this.route();
  }

  tabs() {
    return TABS.filter((t) => !t.adminOnly || this.deps.auth.isAdmin);
  }

  route() {
    this.current?.destroy?.();
    // Enlace de invitación (#registro/código): si ya hay sesión, se entra directamente.
    const code = this.deps.inviteService.codeFromUrl();
    if (code && this.deps.auth.user) history.replaceState(null, '', '#inicio');
    if (code && !this.deps.auth.user) {
      this.current = new RegisterController({
        ...this.deps, code,
        onDone: () => { history.replaceState(null, '', '#inicio'); this.route(); this.deps.uploadService.process(); },
      });
      this.current.render(this.root);
      return;
    }
    if (!this.deps.auth.user) {
      this.current = new LoginController({ ...this.deps, onLogin: () => { location.hash = '#inicio'; this.route(); this.deps.uploadService.process(); } });
      this.current.render(this.root);
      return;
    }
    // Invitados: hasta la hora de la boda solo ven la cuenta atrás.
    // Los administradores pueden ver esa pantalla con #espera.
    const { auth, wedding } = this.deps;
    if (wedding.isLockedFor(auth.user) || (auth.isAdmin && location.hash === '#espera')) {
      this.current = new CountdownGateController({
        ...this.deps,
        onOpen: () => { history.replaceState(null, '', '#inicio'); this.route(); },
        onLogout: () => this.logout(),
      });
      this.current.render(this.root);
      scrollTo(0, 0);
      return;
    }
    const tabs = this.tabs();
    const tab = tabs.find((t) => `#${t.id}` === location.hash) || tabs[0];
    this.renderShell(tab);
    this.current = new tab.Controller(this.deps);
    this.current.render($('#view', this.root));
    scrollTo(0, 0);
  }

  renderShell(active) {
    const { auth, localMode } = this.deps;
    this.root.innerHTML = `
      <header class="topbar">
        <span class="hello">${esc(auth.user.name)}${auth.isAdmin ? ' <span class="tag">admin</span>' : ''}</span>
        <button class="logout" id="logout">Salir</button>
      </header>
      ${localMode ? '<div class="banner">Modo prueba: los datos solo se guardan en este móvil. Configura Supabase para compartirlos.</div>' : ''}
      <main id="view"></main>
      <nav class="tabbar">
        ${this.tabs().map((t) => `
          <a href="#${t.id}" class="${t.id === active.id ? 'active' : ''}">
            <span class="t-icon">${t.icon}</span><span>${t.label}</span>
          </a>`).join('')}
      </nav>`;
    $('#logout', this.root).addEventListener('click', () => this.logout());
  }

  async logout() {
    const { auth } = this.deps;
    const pending = this.deps.uploadService.pendingFor(auth.user.username).length;
    const ask = pending
      ? `Tienes ${pending} foto(s) sin subir todavía. Se subirán cuando vuelvas a entrar. ¿Cerrar sesión?`
      : '¿Cerrar sesión?';
    if (!(await confirmDialog(ask, { ok: 'Salir' }))) return;
    await this.deps.gameService.flush();
    await auth.logout();
    this.route();
    this.deps.uploadService.process();
  }
}
