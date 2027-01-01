// Cliente mínimo para la API REST de Supabase (sin dependencias).
export class SupabaseApi {
  constructor({ url, anonKey }) {
    this.url = url.replace(/\/$/, '');
    // Claves antiguas (JWT "eyJ...") van también en Authorization; las nuevas
    // ("sb_publishable_...") solo en la cabecera apikey.
    this.headers = anonKey.startsWith('eyJ')
      ? { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
      : { apikey: anonKey };
  }

  async #request(path, { method = 'GET', body, headers = {}, keepalive = false, timeout = 30_000 } = {}) {
    // Sin respuesta en `timeout` ms se corta: así una conexión colgada (pasa en Safari) no
    // bloquea la cola de subidas para siempre. Cuenta como fallo de red y se reintenta.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(this.url + path, {
        method,
        keepalive,
        headers: { ...this.headers, ...headers },
        body,
        signal: ctrl.signal,
      });
      if (!res.ok) {
        let message = res.statusText;
        try { const j = await res.json(); message = j.message || j.error || message; } catch {}
        throw new Error(message);
      }
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } catch (e) {
      if (e.name === 'AbortError') throw new TypeError('La conexión tardó demasiado.');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Llama a una función SQL (`create function ...`) expuesta como RPC. */
  rpc(name, params = {}, opts = {}) {
    return this.#request(`/rest/v1/rpc/${name}`, {
      method: 'POST',
      body: JSON.stringify(params),
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
  }

  /** GET a una ruta ya construida (p. ej. '/rest/v1/photos?select=...'). */
  get(path) {
    return this.#request(path);
  }

  /** SELECT sobre una tabla/vista con los filtros de PostgREST, p. ej. 'order=clicks.desc'. */
  select(table, query = '') {
    return this.#request(`/rest/v1/${table}?select=*${query ? '&' + query : ''}`);
  }

  async upload(bucket, path, blob) {
    // Se envían los bytes ya leídos, no el Blob: en Safari, un Blob recuperado de IndexedDB
    // (reintento tras cerrar o recargar la web) a veces no se puede enviar ("Load failed").
    let body = blob;
    try { body = await blob.arrayBuffer(); } catch { /* se intenta con el Blob tal cual */ }
    return this.#request(`/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      body,
      timeout: 120_000, // vídeos con poca cobertura
      // Los nombres son únicos (UUID): el móvil puede guardarlas en caché un año.
      headers: { 'Content-Type': blob.type || 'image/jpeg', 'cache-control': 'max-age=31536000' },
    });
  }

  /** ¿Ya está subido ese archivo (bucket público)? */
  async exists(bucket, path) {
    try {
      const res = await fetch(`${this.publicUrl(bucket, path)}?comprobar=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
      return res.ok;
    } catch { return false; }
  }

  publicUrl(bucket, path) {
    return `${this.url}/storage/v1/object/public/${bucket}/${path}`;
  }
}
