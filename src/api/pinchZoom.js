/**
 * Zoom con los dedos solo para la foto en grande (el resto de la web no se amplía).
 * - Pellizco con dos dedos: amplía hasta 4×, centrado entre los dedos.
 * - Con la foto ampliada, un dedo la mueve.
 * - Doble toque: amplía a 2,5× donde tocas, o vuelve al tamaño normal.
 * Mientras está ampliada, img.dataset.zoom === '1' (los visores no pasan de foto).
 */
export function attachZoom(img) {
  let scale = 1, x = 0, y = 0;
  let start = null;
  let lastTap = 0;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

  const clamp = () => {
    const maxX = (img.clientWidth * (scale - 1)) / 2;
    const maxY = (img.clientHeight * (scale - 1)) / 2;
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
  };
  const apply = (animate) => {
    img.style.transition = animate ? 'transform .25s ease' : 'none';
    img.style.transform = scale > 1 ? `translate(${x}px, ${y}px) scale(${scale})` : '';
    img.style.touchAction = scale > 1 ? 'none' : '';
    if (scale > 1) img.dataset.zoom = '1';
    else setTimeout(() => { if (scale === 1) delete img.dataset.zoom; }, 250);
  };
  // Centro de la foto sin transformar (en pantalla).
  const center = () => {
    const r = img.getBoundingClientRect();
    return { x: r.left + r.width / 2 - x, y: r.top + r.height / 2 - y };
  };
  // Amplía manteniendo fijo el punto (px, py) de la pantalla.
  const zoomAt = (next, px, py, c) => {
    const k = next / scale;
    x += (1 - k) * (px - (c.x + x));
    y += (1 - k) * (py - (c.y + y));
    scale = next;
  };

  const onStart = (e) => {
    if (e.touches.length === 2) {
      img.dataset.zoom = '1';
      start = { d: dist(e.touches), s: scale, m: mid(e.touches), x, y, c: center() };
    } else if (e.touches.length === 1 && scale > 1) {
      start = { pan: true, px: e.touches[0].clientX, py: e.touches[0].clientY, x, y };
    }
  };
  const onMove = (e) => {
    if (!start) return;
    start.moved = true;
    if (e.touches.length === 2 && start.d) {
      e.preventDefault();
      const m = mid(e.touches);
      const next = Math.max(1, Math.min(4, start.s * (dist(e.touches) / start.d)));
      scale = start.s; x = start.x; y = start.y;
      zoomAt(next, start.m.x, start.m.y, start.c);
      x += m.x - start.m.x; y += m.y - start.m.y;
      clamp(); apply(false);
    } else if (e.touches.length === 1 && start.pan) {
      e.preventDefault();
      e.stopPropagation();
      x = start.x + e.touches[0].clientX - start.px;
      y = start.y + e.touches[0].clientY - start.py;
      clamp(); apply(false);
    }
  };
  const onEnd = (e) => {
    if (e.touches.length) {
      // Queda un dedo tras el pellizco: sigue moviendo desde ahí.
      if (scale > 1) start = { pan: true, px: e.touches[0].clientX, py: e.touches[0].clientY, x, y };
      return;
    }
    // Solo cuenta como toque si no se movió ni hubo pellizco.
    const wasGesture = !!start && (start.moved || !!start.d);
    start = null;
    if (scale < 1.05) { scale = 1; x = 0; y = 0; apply(true); }
    // Doble toque
    const now = Date.now();
    const t = e.changedTouches[0];
    if (!wasGesture) {
      if (now - lastTap < 300) {
        e.preventDefault();
        if (scale > 1) { scale = 1; x = 0; y = 0; } else { zoomAt(2.5, t.clientX, t.clientY, center()); clamp(); }
        apply(true);
        lastTap = 0;
        return;
      }
      lastTap = now;
    }
  };

  img.addEventListener('touchstart', onStart, { passive: true });
  img.addEventListener('touchmove', onMove, { passive: false });
  img.addEventListener('touchend', onEnd, { passive: false });
  img.addEventListener('click', (e) => e.stopPropagation()); // tocar la foto no cierra el visor
  img.draggable = false;
  return () => { scale = 1; x = 0; y = 0; apply(false); };
}
