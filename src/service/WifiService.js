import { Wifi } from '../domain/model/Wifi.js';
import { loadLibrary } from './LibraryLoader.js';

const escQr = (s) => String(s).replace(/([\\;,:"])/g, '\\$1');
const escXml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

export class WifiService {
  /**
   * @param {import('../domain/repository/WifiRepository.js').WifiRepository} wifi
   * @param {import('./AuthService.js').AuthService} auth
   */
  constructor(wifi, auth, config) {
    this.wifi = wifi;
    this.auth = auth;
    this.config = config;
  }

  get() { return this.wifi.get(this.auth.token); }

  async save({ ssid, password, security }) {
    if (!this.auth.isAdmin) throw new Error('Solo los administradores pueden cambiar el WiFi.');
    ssid = (ssid || '').trim();
    if (!ssid) throw new Error('Escribe el nombre de la red WiFi.');
    if (security !== 'nopass' && !password) throw new Error('Escribe la contraseña del WiFi.');
    const wifi = new Wifi({ ssid, password: security === 'nopass' ? '' : password, security });
    await this.wifi.save(this.auth.token, wifi);
    return wifi;
  }

  async clear() {
    if (!this.auth.isAdmin) throw new Error('Solo los administradores pueden cambiar el WiFi.');
    await this.wifi.save(this.auth.token, null);
  }

  /** Texto estándar que entienden las cámaras de iPhone y Android al escanear un QR de WiFi. */
  qrText(wifi) {
    return `WIFI:T:${wifi.security};S:${escQr(wifi.ssid)};${wifi.isOpen ? '' : `P:${escQr(wifi.password)};`};`;
  }

  /** Imagen SVG del código QR (la librería se descarga solo la primera vez que se pide). */
  async qrSvg(wifi) {
    const qrcode = await loadLibrary('lib/qrcode.js', 'qrcode');
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; // admite tildes y ñ
    const qr = qrcode(0, 'M');
    qr.addData(this.qrText(wifi), 'Byte');
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }

  /** Perfil de configuración de Apple: al abrirlo en iPhone se instala el WiFi y se conecta solo. */
  appleProfile(wifi) {
    const uuid = () => crypto.randomUUID().toUpperCase();
    const encryption = { WPA: 'WPA', WEP: 'WEP', nopass: 'None' }[wifi.security];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>AutoJoin</key><true/>
      <key>EncryptionType</key><string>${encryption}</string>
      <key>HIDDEN_NETWORK</key><false/>
      <key>SSID_STR</key><string>${escXml(wifi.ssid)}</string>
      ${wifi.isOpen ? '' : `<key>Password</key><string>${escXml(wifi.password)}</string>`}
      <key>PayloadType</key><string>com.apple.wifi.managed</string>
      <key>PayloadIdentifier</key><string>boda.amigos.wifi.red</string>
      <key>PayloadUUID</key><string>${uuid()}</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>PayloadDisplayName</key><string>WiFi ${escXml(wifi.ssid)}</string>
    </dict>
  </array>
  <key>PayloadDisplayName</key><string>WiFi de la boda · ${escXml(this.config.coupleNames)}</string>
  <key>PayloadDescription</key><string>Conecta este iPhone al WiFi de la boda.</string>
  <key>PayloadIdentifier</key><string>boda.amigos.wifi</string>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadUUID</key><string>${uuid()}</string>
  <key>PayloadVersion</key><integer>1</integer>
</dict>
</plist>`;
    return new Blob([xml], { type: 'application/x-apple-aspen-config' });
  }

  platform() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'other';
  }
}
