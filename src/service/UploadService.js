import { PendingPhoto } from '../domain/model/PendingPhoto.js';
import { compressImage } from './ImageCompressor.js';

const RETRY_MS = 30_000;

/**
 * Subidas "sin esperar": la foto se comprime, se guarda en el móvil y aparece al instante;
 * la subida real va en segundo plano. Sin conexión, espera y se sube sola cuando vuelve
 * (aunque se haya cerrado la web entretanto).
 *
 * Eventos: 'queued' {pending}, 'uploaded' {id}, 'change' {count, online}, 'error' {message}
 */
export class UploadService extends EventTarget {
  /**
   * @param {import('../domain/repository/UploadQueueRepository.js').UploadQueueRepository} queue
   * @param {import('../domain/repository/PhotoRepository.js').PhotoRepository} photos
   * @param {import('./AuthService.js').AuthService} auth
   */
  constructor(queue, photos, auth, { prepare = compressImage, Model = PendingPhoto } = {}) {
    super();
    Object.assign(this, { queue, photos, auth, prepare, Model });
    this.items = [];
  }

  /** Carga la cola guardada. Devuelve enseguida; la subida empieza después. */
  async start() {
    if (this.started) return;
    this.started = true;
    try { this.items = await this.queue.list(); }
    catch (e) { console.error(e); }
    addEventListener('online', () => { this.#emit('change'); this.process(); });
    addEventListener('offline', () => this.#emit('change'));
    setInterval(() => this.process(), RETRY_MS);
    this.#emit('change');
    this.process();
  }

  get count() { return this.items.length; }
  /** Hay una subida en marcha ahora mismo. */
  get busy() { return this.items.some((p) => p.busy); }
  get online() { return navigator.onLine; }

  /** Fotos pendientes del usuario actual (para mostrarlas en el álbum mientras se suben). */
  pendingFor(username) { return this.items.filter((p) => p.uploadedBy === username); }

  /** Comprime y pone en cola; `onProgress(hechas, total)` mientras se preparan. */
  async enqueue(files, onProgress = () => {}) {
    const user = this.auth.user;
    let done = 0, failed = 0;
    for (const file of files) {
      try {
        await this.add(await this.prepare(file), user);
      } catch (e) {
        console.error(e);
        failed++;
        this.lastError = e.message;
      }
      onProgress(++done, files.length);
    }
    this.#emit('change');
    return { queued: done - failed, failed };
  }

  /** Pone en cola algo ya preparado (p. ej. un vídeo grabado) y empieza a subirlo. */
  async add(data, user = this.auth.user) {
    const pending = new this.Model({
      id: crypto.randomUUID(), ...data, uploadedBy: user.username, uploadedByName: user.name,
    });
    await this.queue.add(pending);
    this.items.push(pending);
    this.#emit('queued', { pending });
    this.#emit('change');
    this.process(); // empieza a subir ya, sin esperar a preparar el resto
    return pending;
  }

  /** Sube lo pendiente (2 a la vez). Si falla la red, lo deja para el siguiente intento. */
  async process() {
    if (this.running || !this.auth.token || !navigator.onLine) return;
    this.running = true;
    try {
      const run = async () => {
        while (navigator.onLine) {
          const item = this.items.find((p) => !p.busy && p.uploadedBy === this.auth.user?.username);
          if (!item) return;
          item.busy = true;
          try {
            await this.photos.add(this.auth.token, item);
            item.lastError = null;
            await this.queue.remove(item.id);
            this.items = this.items.filter((p) => p !== item);
            this.#emit('uploaded', { id: item.id });
            this.#emit('change');
          } catch (e) {
            item.busy = false;
            item.lastError = e.message;
            console.error('Subida fallida', e);
            // TypeError = fallo de red (sin cobertura, conexión cortada o colgada): se reintenta sin avisar.
            if (!(e instanceof TypeError)) this.#emit('error', { message: e.message });
            this.#emit('change');
            return; // se reintenta al volver la conexión o en 30 s
          }
        }
      };
      await Promise.all([run(), run()]);
    } finally {
      this.running = false;
    }
  }

  #emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail: { ...detail, count: this.count, online: this.online } }));
  }
}
