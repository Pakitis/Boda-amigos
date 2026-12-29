import { esc, $, toast } from './ui.js';

/** Tarjeta "WiFi de la boda" que se muestra dentro de Inicio. */
export class WifiController {
  constructor({ auth, wifiService }) {
    Object.assign(this, { auth, wifiService });
  }

  async render(root) {
    this.root = root;
    let wifi = null;
    try { wifi = await this.wifiService.get(); } catch (e) { console.error(e); }
    if (!root.isConnected) return;

    if (!wifi) {
      root.innerHTML = this.auth.isAdmin
        ? `<a href="#admin" class="card wifi wifi-empty wifi-mini"><span class="mini-icon sky">📶</span>
             <span><b>Añade el WiFi de la boda</b><small>Configúralo en Admin</small></span></a>`
        : '';
      return;
    }

    const platform = this.wifiService.platform();
    const connect = platform === 'ios'
      ? `<button class="btn btn-primary btn-block btn-sm" data-act="profile">📶 Conectar automáticamente</button>
         <p class="wifi-help">Pulsa <b>Permitir</b>, ve a <b>Ajustes → Perfil descargado → Instalar</b> y listo.</p>`
      : `<p class="wifi-help">${platform === 'android'
           ? 'Ve a <b>Ajustes → WiFi</b>, elige la red y pega la contraseña. O escanea el QR desde otro móvil.'
           : 'Elige la red en los ajustes de WiFi y pega la contraseña.'}</p>`;

    // Compacto: una línea con la red y "Copiar"; lo demás se despliega.
    root.innerHTML = `
      <div class="card wifi wifi-mini">
        <div class="wifi-line">
          <span class="mini-icon sky">📶</span>
          <div class="wifi-text"><small>WiFi</small><b>${esc(wifi.ssid)}</b></div>
          ${wifi.isOpen ? '<span class="wifi-open">Abierta</span>' : '<button class="wifi-copy" data-act="copy">Copiar clave</button>'}
        </div>
        <details class="wifi-qr">
          <summary>${wifi.isOpen ? 'Ver código QR' : 'Ver contraseña, QR y conectar'}</summary>
          ${wifi.isOpen ? '' : `<p class="wifi-pass-line">Contraseña: <code>${esc(wifi.password)}</code></p>${connect}`}
          <div class="qr-box"><div class="loader"></div></div>
          <p class="wifi-help">Escanéalo con la cámara de otro móvil para conectarlo al instante.</p>
        </details>
      </div>`;

    // El QR (y su librería) solo se genera al abrir "Ver código QR".
    $('.wifi-qr', root).addEventListener('toggle', async (e) => {
      const box = $('.qr-box', root);
      if (!e.target.open || box.dataset.done) return;
      box.dataset.done = '1';
      try { box.innerHTML = await this.wifiService.qrSvg(wifi); }
      catch { box.innerHTML = '<p class="empty">No se pudo generar el QR.</p>'; box.dataset.done = ''; }
    });
    root.querySelectorAll('[data-act="copy"]').forEach((b) => b.addEventListener('click', () => this.copy(wifi.password)));
    $('[data-act="profile"]', root)?.addEventListener('click', () => this.installProfile(wifi));
  }

  async copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
    }
    toast('Contraseña copiada 📋', 'ok');
  }

  installProfile(wifi) {
    // Safari abre el perfil y ofrece instalarlo; desde ahí el iPhone se conecta solo.
    const url = URL.createObjectURL(this.wifiService.appleProfile(wifi));
    location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
