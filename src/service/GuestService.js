import { slug } from './PhotoService.js';

export class GuestService {
  /**
   * @param {import('../domain/repository/UserRepository.js').UserRepository} users
   * @param {import('./AuthService.js').AuthService} auth
   */
  constructor(users, auth) {
    this.users = users;
    this.auth = auth;
  }

  async list() {
    const list = await this.users.list(this.auth.token);
    return list.sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.name.localeCompare(b.name));
  }

  suggestUsername(name) {
    return slug(name).replace(/-/g, '');
  }

  async add({ name, username, password, isAdmin = false }) {
    name = name.trim();
    username = (username || this.suggestUsername(name)).trim().toLowerCase();
    if (!name) throw new Error('Escribe el nombre del invitado.');
    if (!/^[a-z0-9._-]{2,30}$/.test(username)) throw new Error('Usuario no válido (solo letras, números, . _ -).');
    if (!password || password.length < 4) throw new Error('La contraseña debe tener al menos 4 caracteres.');
    await this.users.add(this.auth.token, { username, name, password, isAdmin });
    return username;
  }

  async remove(username) {
    if (username === this.auth.user?.username) throw new Error('No puedes borrarte a ti mismo.');
    await this.users.remove(this.auth.token, username);
  }
}
