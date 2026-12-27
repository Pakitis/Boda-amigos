import { WifiRepository } from '../../domain/repository/WifiRepository.js';
import { Wifi } from '../../domain/model/Wifi.js';

/** El WiFi se guarda en la base de datos y solo se entrega a usuarios con sesión (ver supabase/schema.sql). */
export class SupabaseWifiRepository extends WifiRepository {
  constructor(api) { super(); this.api = api; }

  async get(token) {
    const row = await this.api.rpc('get_wifi', { p_token: token });
    return row?.ssid ? new Wifi(row) : null;
  }

  async save(token, wifi) {
    await this.api.rpc('set_wifi', {
      p_token: token,
      p_ssid: wifi?.ssid ?? null,
      p_password: wifi?.password ?? null,
      p_security: wifi?.security ?? null,
    });
  }
}
