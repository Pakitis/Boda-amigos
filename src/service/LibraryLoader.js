// Carga las librerías grandes (ZIP, QR) solo cuando hacen falta, no al abrir la web.
const loading = new Map();

export function loadLibrary(src, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  if (!loading.has(src)) {
    loading.set(src, new Promise((resolve, reject) => {
      const script = Object.assign(document.createElement('script'), { src, async: true });
      script.onload = () => resolve(window[globalName]);
      script.onerror = () => { loading.delete(src); reject(new Error(`No se pudo cargar ${src}`)); };
      document.head.appendChild(script);
    }));
  }
  return loading.get(src);
}
