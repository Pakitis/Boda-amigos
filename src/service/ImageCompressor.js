// Reduce las fotos del móvil (4–12 MB) a un tamaño razonable antes de subirlas.
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Formato de imagen no compatible.')); };
    img.src = url;
  });
}

function toBlob(img, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

export async function compressImage(file) {
  const img = await loadImage(file);
  const [full, thumb] = await Promise.all([toBlob(img, 1920, 0.85), toBlob(img, 480, 0.75)]);
  return { full, thumb };
}
