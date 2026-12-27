import { WifiRepository } from '../../domain/repository/WifiRepository.js';
import { Wifi } from '../../domain/model/Wifi.js';
import { LocalDatabase } from '../source/LocalDatabase.js';

export class LocalWifiRepository extends WifiRepository {
  constructor(userRepository) { super(); this.users = userRepository; }

  async get(token) {
    if (!(await this.users.resume(token))) return null;
    const data = await LocalDatabase.get('wifi');
    return data ? new Wifi(data) : null;
  }

  async save(token, wifi) {
    const user = await this.users.resume(token);
    if (!user?.isAdmin) throw new Error('Solo los administradores pueden cambiar el WiFi.');
    if (wifi) await LocalDatabase.set('wifi', { ...wifi });
    else await LocalDatabase.delete('wifi');
  }
}
