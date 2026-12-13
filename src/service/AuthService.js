const KEY = 'boda.session';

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
    const session = await this.users.login(clean, password);
    if (!session) throw new Error('Usuario o contraseña incorrectos.');
    this.session = session;
    localStorage.setItem(KEY, session.token);
    return session.user;
  }

  /** Recupera la sesión guardada al recargar la página. */
  async restore() {
    const token = localStorage.getItem(KEY);
    if (!token) return null;
    try {
      const user = await this.users.resume(token);
      if (user) { this.session = { token, user }; return user; }
    } catch { /* sin conexión: se pedirá login */ }
    localStorage.removeItem(KEY);
    return null;
  }

  async logout() {
    const token = this.token;
    this.session = null;
    localStorage.removeItem(KEY);
    if (token) await this.users.logout(token);
  }
}
