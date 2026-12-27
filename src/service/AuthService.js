import { User } from '../domain/model/User.js';

const KEY = 'boda.session';
const USER_KEY = 'boda.user';

export class AuthService {
  /** @param {import('../domain/repository/UserRepository.js').UserRepository} users */
  constructor(users) {
    this.users = users;
    this.session = null; // { token, user }
  }

  get user() { return this.session?.user ?? null; }
  get token() { return this.session?.token ?? null; }
  get isAdmin() { return Boolean(this.user?.isAdmin); }

  async login(username, password) {
    const clean = username.trim().toLowerCase();
    if (!clean || !password) throw new Error('Escribe tu usuario y contraseña.');
    let session;
    try {
      session = await this.users.login(clean, password);
    } catch (e) {
      throw new Error(navigator.onLine ? e.message : 'Sin conexión. Para entrar la primera vez necesitas internet.');
    }
    if (!session) throw new Error('Usuario o contraseña incorrectos.');
    this.#save(session.token, session.user);
    return session.user;
  }

  /** Deja iniciada una sesión obtenida por otra vía (p. ej. al registrarse con invitación). */
  start(session) { this.#save(session.token, session.user); }

  /**
   * Recupera la sesión guardada al abrir la web. Si hay una guardada, entra al momento
   * (también sin conexión) y la comprueba en segundo plano; `onInvalid` se llama si el
   * servidor dice que ya no vale (p. ej. un admin borró a ese invitado).
   */
  async restore(onInvalid = () => {}) {
    const token = localStorage.getItem(KEY);
    if (!token) return null;
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch {}

    const verify = this.users.resume(token).then((user) => {
      if (user) { this.#save(token, user); return user; }
      this.#clear();
      return null;
    }, () => undefined); // sin red: no sabemos, se mantiene la sesión guardada

    if (cached) {
      this.session = { token, user: new User(cached) };
      verify.then((user) => { if (user === null) onInvalid(); });
      return this.session.user;
    }
    const user = await verify;
    return user ?? null;
  }

  async logout() {
    const token = this.token;
    this.#clear();
    if (token) await this.users.logout(token).catch(() => {});
  }

  #save(token, user) {
    this.session = { token, user };
    localStorage.setItem(KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify({ username: user.username, name: user.name, isAdmin: user.isAdmin }));
  }

  #clear() {
    this.session = null;
    localStorage.removeItem(KEY);
    localStorage.removeItem(USER_KEY);
  }
}
