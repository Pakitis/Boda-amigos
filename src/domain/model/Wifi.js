export const WIFI_SECURITY = ['WPA', 'WEP', 'nopass'];

export class Wifi {
  /**
   * @param {{ssid:string, password?:string, security?:'WPA'|'WEP'|'nopass'}} data
   */
  constructor({ ssid, password = '', security = 'WPA' }) {
    this.ssid = ssid;
    this.password = password;
    this.security = WIFI_SECURITY.includes(security) ? security : 'WPA';
  }

  get isOpen() { return this.security === 'nopass'; }
}
