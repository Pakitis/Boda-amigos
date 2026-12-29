/** Opciones que se ofrecen (los 14 alérgenos de declaración obligatoria más dietas habituales). */
export const ALLERGENS = [
  { id: 'Gluten', icon: '🌾' },
  { id: 'Lactosa', icon: '🥛' },
  { id: 'Frutos secos', icon: '🌰' },
  { id: 'Cacahuete', icon: '🥜' },
  { id: 'Huevo', icon: '🥚' },
  { id: 'Pescado', icon: '🐟' },
  { id: 'Marisco', icon: '🦐' },
  { id: 'Moluscos', icon: '🦑' },
  { id: 'Soja', icon: '🫘' },
  { id: 'Apio', icon: '🥬' },
  { id: 'Mostaza', icon: '🌭' },
  { id: 'Sésamo', icon: '🥯' },
  { id: 'Sulfitos', icon: '🍷' },
  { id: 'Altramuces', icon: '🌼' },
];
export const DIETS = [
  { id: 'Vegetariano', icon: '🥗' },
  { id: 'Vegano', icon: '🌱' },
  { id: 'Sin cerdo', icon: '🐖' },
  { id: 'Embarazada', icon: '🤰' },
  { id: 'Menú infantil', icon: '🧒' },
];

export const iconFor = (id) => [...ALLERGENS, ...DIETS].find((o) => o.id === id)?.icon ?? '⚠️';

/** Lo que ha indicado un invitado sobre la comida. */
export class Diet {
  constructor({ username = '', name = '', answered = true, items = [], notes = '', updatedAt = null } = {}) {
    Object.assign(this, { username, name, answered, items: [...items], notes, updatedAt });
  }

  /** Ha contestado y no tiene ninguna restricción. */
  get isNone() { return this.answered && !this.items.length && !this.notes; }
}
