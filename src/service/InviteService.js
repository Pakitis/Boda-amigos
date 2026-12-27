import { qrSvg } from './QrService.js';

/** Enlace de invitación: los novios lo comparten y cada invitado crea su propio usuario. */
export class InviteService {
  /**
   * @param {import('../domain/repository/InviteRepository.js').InviteRepository} invites
   * @param {import('./AuthService.js').AuthService} auth
   * @param {import('./GuestService.js').GuestService} guests
   */
  constructor(invites, auth, guests) {
    Object.assign(this, { invites, auth, guests });
  }

  /** Enlace completo para compartir, p. ej. https://web/#registro/abc123 */
  link(code) {
    return `${location.origin}${location.pathname}#registro/${code}`;
  }

  /** Código de la dirección actual si es un enlace de invitación, o null. */
  codeFromUrl(hash = location.hash) {
    const m = hash.match(/^#registro\/([a-z0-9]+)$/i);
    return m ? m[1].toLowerCase() : null;
  }

  async current() {
    const code = await this.invites.get(this.auth.token);
    return code ? this.link(code) : null;
  }

  async renew() { return this.link(await this.invites.create(this.auth.token)); }
  disable() { return this.invites.disable(this.auth.token); }
  check(code) { return this.invites.check(code); }
  qrSvg(link) { return qrSvg(link); }

  suggestUsername(name) { return this.guests.suggestUsername(name); }

  /** Crea el usuario y deja la sesión iniciada. */
  async register(code, { name, username, password }) {
    name = name.trim();
    username = (username || this.suggestUsername(name)).trim().toLowerCase();
    if (name.length < 2) throw new Error('Escribe tu nombre.');
    if (!/^[a-z0-9._-]{2,30}$/.test(username)) throw new Error('Usuario no válido (solo letras, números, . _ -).');
    if (!password || password.length < 4) throw new Error('La contraseña debe tener al menos 4 caracteres.');
    const session = await this.invites.register(code, { username, name, password });
    this.auth.start(session);
    return session.user;
  }
}
