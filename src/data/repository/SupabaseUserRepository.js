import { UserRepository } from '../../domain/repository/UserRepository.js';
import { Session } from '../../domain/model/Session.js';
import { User } from '../../domain/model/User.js';

const toUser = (row) => new User({ username: row.username, name: row.name, isAdmin: row.is_admin });

/** Invitados guardados en Supabase. Las contraseñas se comprueban en el servidor (ver supabase/schema.sql). */
export class SupabaseUserRepository extends UserRepository {
  constructor(api) { super(); this.api = api; }

  async login(username, password) {
    const row = await this.api.rpc('login', { p_username: username, p_password: password });
    return row ? new Session({ token: row.token, user: toUser(row) }) : null;
  }

  async resume(token) {
    const row = await this.api.rpc('whoami', { p_token: token });
    return row ? toUser(row) : null;
  }

  async logout(token) {
    await this.api.rpc('logout', { p_token: token }).catch(() => {});
  }

  async list(token) {
    const rows = await this.api.rpc('list_guests', { p_token: token });
    return (rows || []).map(toUser);
  }

  async add(token, { username, name, password, isAdmin = false }) {
    await this.api.rpc('add_guest', {
      p_token: token, p_username: username, p_name: name, p_password: password, p_is_admin: isAdmin,
    });
  }

  async remove(token, username) {
    await this.api.rpc('remove_guest', { p_token: token, p_username: username });
  }
}
