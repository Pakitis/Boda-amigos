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

  async #request(path, { method = 'GET', body, headers = {}, keepalive = false } = {}) {
    const res = await fetch(this.url + path, {
      method,
      keepalive,
      headers: { ...this.headers, ...headers },
      body,
    });
    if (!res.ok) {
      let message = res.statusText;
      try { const j = await res.json(); message = j.message || j.error || message; } catch {}
      throw new Error(message);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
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

  /** SELECT sobre una tabla/vista con los filtros de PostgREST, p. ej. 'order=clicks.desc'. */
  select(table, query = '') {
    return this.#request(`/rest/v1/${table}?select=*${query ? '&' + query : ''}`);
  }

  upload(bucket, path, blob) {
    return this.#request(`/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      body: blob,
      headers: { 'Content-Type': blob.type || 'image/jpeg', 'cache-control': '31536000' },
    });
  }

  publicUrl(bucket, path) {
    return `${this.url}/storage/v1/object/public/${bucket}/${path}`;
  }
}
