import { esc, $, toast } from './ui.js';
import { iconFor } from '../domain/model/Diet.js';

/** Pestaña Comida: cada invitado indica sus alergias; los administradores ven el resumen. */
export class FoodController {
  constructor({ auth, dietService }) {
    Object.assign(this, { auth, dietService });
  }

  async render(root) {
    this.root = root;
    const { allergens, diets } = this.dietService.options;
    const chip = (o) => `<button type="button" class="diet-chip" data-item="${esc(o.id)}" aria-pressed="false"><span>${o.icon}</span>${esc(o.id)}</button>`;
    root.innerHTML = `
      <section class="page food">
        <header class="page-head">
          <p class="eyebrow">El banquete</p>
          <h1 class="title">¿Algo que no puedas comer?</h1>
          <p class="muted">Cuéntanoslo y avisamos al catering para que disfrutes sin preocuparte 💕</p>
        </header>

        <form class="card" id="diet-form" novalidate>
          <p class="diet-status" id="diet-status"></p>
          <h2 class="card-title">Alergias e intolerancias</h2>
          <div class="diet-chips">${allergens.map(chip).join('')}</div>
          <h2 class="card-title">Dieta</h2>
          <div class="diet-chips">${diets.map(chip).join('')}</div>
          <label class="field light"><span>¿Algo más?</span>
            <textarea name="notes" rows="2" maxlength="300" placeholder="p. ej. celiaquía estricta, alergia al kiwi…"></textarea>
          </label>
          <button class="btn btn-primary btn-block" type="submit">Guardar</button>
          <button class="btn btn-soft btn-block" type="button" id="diet-none">✅ No tengo ninguna alergia</button>
        </form>

        ${this.auth.isAdmin ? `
        <div class="card" id="diet-admin">
          <h2 class="card-title">📋 Resumen para el catering <small>(solo admins)</small></h2>
          <div id="diet-summary"><div class="loader"></div></div>
        </div>` : ''}
      </section>`;

    const form = $('#diet-form', root);
    form.addEventListener('click', (e) => {
      const c = e.target.closest('.diet-chip');
      if (c) c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
    });
    form.addEventListener('submit', (e) => { e.preventDefault(); this.save(); });
    $('#diet-none', root).addEventListener('click', () => {
      form.querySelectorAll('.diet-chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      form.notes.value = '';
      this.save();
    });

    try {
      this.fill(await this.dietService.mine());
    } catch (e) {
      console.error(e);
      $('#diet-status', root).textContent = navigator.onLine ? 'No se pudo cargar lo que guardaste.' : '📴 Sin conexión.';
    }
    if (this.auth.isAdmin) this.loadSummary();
  }

  fill(diet) {
    const form = $('#diet-form', this.root);
    if (!form) return;
    const status = $('#diet-status', this.root);
    if (!diet) {
      status.textContent = 'Aún no nos lo has dicho. Marca lo que corresponda (o pulsa "No tengo ninguna").';
      status.className = 'diet-status pending';
      return;
    }
    form.querySelectorAll('.diet-chip').forEach((c) => c.setAttribute('aria-pressed', String(diet.items.includes(c.dataset.item))));
    form.notes.value = diet.notes;
    status.textContent = diet.isNone ? '✓ Guardado: no tienes alergias.' : '✓ Guardado. Puedes cambiarlo cuando quieras.';
    status.className = 'diet-status ok';
  }

  async save() {
    const form = $('#diet-form', this.root);
    const items = [...form.querySelectorAll('.diet-chip[aria-pressed="true"]')].map((c) => c.dataset.item);
    const btns = form.querySelectorAll('button:not(.diet-chip)');
    btns.forEach((b) => { b.disabled = true; });
    try {
      await this.dietService.save({ items, notes: form.notes.value });
      this.fill({ items, notes: form.notes.value.trim(), isNone: !items.length && !form.notes.value.trim() });
      toast('¡Gracias! Lo tendremos en cuenta 🍽️', 'ok');
      if (this.auth.isAdmin) this.loadSummary();
    } catch (e) {
      toast(navigator.onLine ? e.message : 'Sin conexión: inténtalo cuando vuelva.', 'error');
    } finally {
      btns.forEach((b) => { b.disabled = false; });
    }
  }

  async loadSummary() {
    const box = $('#diet-summary', this.root);
    try {
      const s = this.summary = await this.dietService.summary();
      if (!box.isConnected) return;
      box.innerHTML = `
        <p class="muted">Han contestado <b>${s.answered}</b> de <b>${s.list.length}</b> invitados.</p>
        ${s.totals.length ? `<div class="diet-totals">${s.totals.map((t) =>
          `<span class="diet-total">${iconFor(t.item)} ${esc(t.item)} <b>${t.count}</b></span>`).join('')}</div>` : ''}
        <ul class="diet-list">${s.withSomething.length ? s.withSomething.map((d) => `
          <li><b>${esc(d.name)}</b><span>${d.items.map((i) => `${iconFor(i)} ${esc(i)}`).join(' · ')}</span>
            ${d.notes ? `<em>“${esc(d.notes)}”</em>` : ''}</li>`).join('')
          : '<li class="muted">Nadie ha indicado alergias todavía.</li>'}</ul>
        ${s.pending.length ? `<details class="wifi-qr"><summary>Sin contestar (${s.pending.length})</summary>
          <p class="diet-pending">${s.pending.map((d) => esc(d.name)).join(', ')}</p></details>` : ''}
        <button class="btn btn-soft btn-block" id="diet-copy">📋 Copiar resumen para el catering</button>`;
      $('#diet-copy', box).addEventListener('click', async () => {
        await navigator.clipboard.writeText(this.dietService.summaryText(this.summary));
        toast('Resumen copiado 📋', 'ok');
      });
    } catch (e) {
      box.innerHTML = `<p class="muted">No se pudo cargar el resumen.</p>`;
      console.error(e);
    }
  }
}
