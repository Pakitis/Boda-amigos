// Cliente mínimo de Supabase Realtime (WebSocket): avisa al instante de cambios en una tabla.
// Se reconecta solo si se corta (p. ej. al perder cobertura).
const HEARTBEAT_MS = 25_000;

export class SupabaseRealtime {
  constructor({ url, anonKey }) {
    this.socketUrl = `${url.replace(/^http/, 'ws').replace(/\/$/, '')}/realtime/v1/websocket?apikey=${encodeURIComponent(anonKey)}&vsn=1.0.0`;
    this.token = anonKey.startsWith('eyJ') ? anonKey : undefined; // las claves nuevas no van como token
    this.ref = 0;
    this.channels = new Map(); // topic -> { table, listeners:Set }
    this.retry = 0;
  }

  /** @returns {() => void} función para dejar de escuchar */
  subscribe(table, listener) {
    const topic = `realtime:public:${table}`;
    if (!this.channels.has(topic)) this.channels.set(topic, { table, listeners: new Set() });
    const channel = this.channels.get(topic);
    channel.listeners.add(listener);
    if (this.ws?.readyState === WebSocket.OPEN) this.#join(topic, channel);
    else this.#connect();
    return () => {
      channel.listeners.delete(listener);
      if (channel.listeners.size) return;
      this.channels.delete(topic);
      this.#send({ topic, event: 'phx_leave', payload: {} });
      if (!this.channels.size) this.#close();
    };
  }

  #connect() {
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    const ws = this.ws = new WebSocket(this.socketUrl);
    ws.onopen = () => {
      this.retry = 0;
      for (const [topic, channel] of this.channels) this.#join(topic, channel);
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => this.#send({ topic: 'phoenix', event: 'heartbeat', payload: {} }), HEARTBEAT_MS);
    };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.event !== 'postgres_changes') return;
      const data = msg.payload?.data;
      const channel = this.channels.get(msg.topic);
      if (!data || !channel) return;
      const change = { type: data.type || data.eventType, record: data.record, old: data.old_record };
      channel.listeners.forEach((fn) => fn(change));
    };
    ws.onclose = () => {
      clearInterval(this.heartbeat);
      if (!this.channels.size) return;
      // Reintento con espera creciente (1 s, 2 s, 4 s… hasta 30 s).
      const wait = Math.min(30_000, 1000 * 2 ** this.retry++);
      clearTimeout(this.reconnect);
      this.reconnect = setTimeout(() => this.#connect(), wait);
    };
    ws.onerror = () => ws.close();
  }

  #join(topic, channel) {
    const ref = String(++this.ref);
    this.#send({
      topic, event: 'phx_join', ref, join_ref: ref,
      payload: {
        config: {
          broadcast: { self: false }, presence: { key: '' },
          postgres_changes: [{ event: '*', schema: 'public', table: channel.table }],
        },
        ...(this.token ? { access_token: this.token } : {}),
      },
    });
  }

  #send(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ ref: String(++this.ref), ...msg }));
  }

  #close() {
    clearInterval(this.heartbeat);
    clearTimeout(this.reconnect);
    this.ws?.close();
    this.ws = null;
  }
}
