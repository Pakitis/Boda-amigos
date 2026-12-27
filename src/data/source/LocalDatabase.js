// Pequeño almacén clave-valor sobre IndexedDB (admite Blobs, a diferencia de localStorage).
const DB_NAME = 'boda-amigos';
const STORE = 'kv';

let dbPromise = null;
function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
  });
}

// Las escrituras van en fila para que dos cambios seguidos de la misma lista no se pisen.
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

export const LocalDatabase = {
  get: (key) => tx('readonly', (s) => s.get(key)),
  set: (key, value) => serial(() => tx('readwrite', (s) => s.put(value, key))),
  delete: (key) => serial(() => tx('readwrite', (s) => s.delete(key))),
};
