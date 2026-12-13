// Utilidades de interfaz compartidas por los controladores.

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** <img> que, si la foto real aún no existe, muestra la ilustración de reserva (.svg). */
export function img(src, attrs = '') {
  const fallback = src.replace(/\.(jpe?g|png|webp)$/i, '.svg');
  return `<img src="${esc(src)}" ${attrs} onerror="this.onerror=null;this.src='${esc(fallback)}'">`;
}

export const $ = (sel, root = document) => root.querySelector(sel);

let toastTimer;
export function toast(message, type = '') {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.className = `toast show ${type}`;
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/** Diálogo de confirmación con estilo propio (el confirm() nativo se ve feo en móvil). */
export function confirmDialog(message, { ok = 'Aceptar', danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `
      <div class="modal-card">
        <p>${esc(message)}</p>
        <div class="modal-actions">
          <button class="btn btn-soft" data-r="0">Cancelar</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-r="1">${esc(ok)}</button>
        </div>
      </div>`;
    wrap.addEventListener('click', (e) => {
      const r = e.target.closest('[data-r]')?.dataset.r ?? (e.target === wrap ? '0' : null);
      if (r === null) return;
      wrap.remove();
      resolve(r === '1');
    });
    document.body.appendChild(wrap);
  });
}

export function timeAgo(date) {
  const s = Math.round((Date.now() - date) / 1000);
  if (s < 60) return 'ahora mismo';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export const formatNumber = (n) => n.toLocaleString('es-ES');
