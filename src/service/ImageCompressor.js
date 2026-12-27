// Reduce las fotos del móvil (4–12 MB) antes de subirlas: rápido de subir y de ver.
const FULL = { side: 1600, quality: 0.82 };  // para verla en grande y para el ZIP
const THUMB = { side: 420, quality: 0.72 };  // para el mosaico

async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* p. ej. Safari antiguo */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Formato de imagen no compatible.')); };
    img.src = url;
  });
}

const sizeOf = (img) => ({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height });

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

let webpOk; // ¿el navegador sabe crear WebP? (Safari antiguo devuelve PNG en su lugar)
async function encode(img, { side, quality }) {
  const { w, h } = sizeOf(img);
  const scale = Math.min(1, side / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (webpOk !== false) {
    const webp = await toBlob(canvas, 'image/webp', quality);
    webpOk = webp?.type === 'image/webp';
    if (webpOk) return { blob: webp, width: canvas.width, height: canvas.height };
  }
  return { blob: await toBlob(canvas, 'image/jpeg', quality), width: canvas.width, height: canvas.height };
}

export async function compressImage(file) {
  const img = await decode(file);
  try {
    const full = await encode(img, FULL);
    const thumb = await encode(img, THUMB);
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    img.close?.(); // libera la memoria de la foto original enseguida
  }
}
