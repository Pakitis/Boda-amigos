/**
 * Impide hacer zoom en la web (pellizco y doble toque).
 * Safari en iPhone ignora user-scalable=no, así que se cortan también sus gestos.
 */
export function disableZoom() {
  const stop = (e) => e.preventDefault();
  // Pellizco en iPhone/iPad (eventos propios de Safari).
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => document.addEventListener(ev, stop, { passive: false }));
  // Pellizco con dos dedos en cualquier navegador.
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // El doble toque se quita con CSS (touch-action: manipulation) para no frenar los toques rápidos del juego.
}
