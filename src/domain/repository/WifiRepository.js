export class WifiRepository {
  /** @returns {Promise<import('../model/Wifi.js').Wifi|null>} solo para usuarios con sesión */
  async get(token) { throw new Error('not implemented'); }
  /** Guarda el WiFi (solo administradores). `null` lo borra. */
  async save(token, wifi) { throw new Error('not implemented'); }
}
