import { ALLERGENS, DIETS } from '../domain/model/Diet.js';

/** Alergias e intolerancias: cada invitado indica las suyas; los novios ven el resumen. */
export class DietService {
  /**
   * @param {import('../domain/repository/DietRepository.js').DietRepository} diets
   * @param {import('./AuthService.js').AuthService} auth
   */
  constructor(diets, auth) {
    this.diets = diets;
    this.auth = auth;
  }

  get options() { return { allergens: ALLERGENS, diets: DIETS }; }

  mine() { return this.diets.getMine(this.auth.token); }

  save({ items = [], notes = '' }) {
    return this.diets.saveMine(this.auth.token, { items, notes: notes.trim().slice(0, 300) });
  }

  /** Resumen para el catering: total por alergia/dieta y lista de invitados. */
  async summary() {
    const list = await this.diets.list(this.auth.token);
    const counts = new Map();
    list.forEach((d) => d.items.forEach((i) => counts.set(i, (counts.get(i) || 0) + 1)));
    const withSomething = list.filter((d) => d.items.length || d.notes);
    return {
      list,
      totals: [...counts].map(([item, count]) => ({ item, count })).sort((a, b) => b.count - a.count || a.item.localeCompare(b.item)),
      withSomething,
      answered: list.filter((d) => d.answered).length,
      pending: list.filter((d) => !d.answered),
    };
  }

  /** Texto listo para pegar en un mensaje al catering. */
  summaryText({ totals, withSomething, answered, list }) {
    const lines = ['🍽️ Alergias y dietas · Boda Miriam & Alan', `Han contestado ${answered} de ${list.length} invitados.`, ''];
    if (totals.length) {
      lines.push('Totales:', ...totals.map((t) => `• ${t.item}: ${t.count}`), '');
    }
    lines.push('Por invitado:', ...withSomething.map((d) =>
      `• ${d.name}: ${[d.items.join(', '), d.notes].filter(Boolean).join(' · ')}`));
    if (!withSomething.length) lines.push('• Nadie ha indicado alergias.');
    return lines.join('\n');
  }
}
