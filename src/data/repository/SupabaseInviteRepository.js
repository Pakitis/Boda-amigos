import { InviteRepository } from '../../domain/repository/InviteRepository.js';
import { Session } from '../../domain/model/Session.js';
import { User } from '../../domain/model/User.js';

export class SupabaseInviteRepository extends InviteRepository {
  constructor(api) { super(); this.api = api; }

  get(token) { return this.api.rpc('get_invite', { p_token: token }); }
  create(token) { return this.api.rpc('new_invite', { p_token: token }); }
  async disable(token) { await this.api.rpc('disable_invite', { p_token: token }); }
  check(code) { return this.api.rpc('check_invite', { p_code: code }); }

  async register(code, { username, name, password }) {
    const row = await this.api.rpc('register_guest', {
      p_code: code, p_username: username, p_name: name, p_password: password,
    });
    return new Session({ token: row.token, user: new User({ username: row.username, name: row.name, isAdmin: row.is_admin }) });
  }
}
