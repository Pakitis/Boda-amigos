// ─────────────────────────────────────────────────────────────
//  Configuración de la boda. Es el único archivo que hace falta tocar.
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  coupleNames: 'Miriam & Alan',

  // Fecha y hora de la ceremonia (hora local).
  weddingDate: '2027-06-12T11:30:00',

  // A partir de este momento los administradores pueden descargar el ZIP con todas las fotos.
  weddingEnd: '2027-06-13T06:00:00',

  // Opcional: si se dejan vacíos, no se muestran.
  venueName: '',
  venueAddress: '',

  // Nombre del perro para el juego (si está vacío se usa "nuestro perrito").
  dogName: '',

  // Fotos. Sustituye estos archivos por las fotos reales (mismo nombre).
  couplePhoto: 'assets/img/pareja.webp',
  dogPhoto: 'assets/img/perro.webp',       // la foto que se toca en el juego
  bubblePhoto: 'assets/img/perro-burbuja.webp', // la burbuja que sale al tocar

  // "Nuestra historia" (al final de Inicio), de lo más antiguo a lo más reciente.
  // Para cada momento: año, título, texto corto y foto (guárdala en assets/img/historia/).
  // Si "photo" está vacío se ve un hueco de "Foto pronto". Al final se añade solo "…y ahora, ¡nos casamos!".
  timeline: [
    { year: '¿Año?', title: 'Nos conocimos', text: 'Así empezó todo…', photo: '' },
    { year: '¿Año?', title: 'Nuestra primera cita', text: '', photo: '' },
    { year: '¿Año?', title: 'Nuestro primer viaje', text: '', photo: '' },
    { year: '¿Año?', title: 'Llegó nuestro perrito', text: '', photo: '' },
    { year: '¿Año?', title: 'Nos fuimos a vivir juntos', text: '', photo: '' },
    { year: '¿Año?', title: '¡La pedida!', text: '', photo: '' },
  ],

  // Base de datos compartida (Supabase). Si se deja vacío, la web funciona en
  // "modo local": todo se guarda solo en el dispositivo (útil para probar).
  supabase: {
    url: 'https://mpxpodphmnrjkjlxrlaz.supabase.co',
    // Clave pública ("publishable"): está pensada para ir en la web, no es secreta.
    anonKey: 'sb_publishable_PmTG1GJJeiER7GlCzviXkA_1S5F8Dw4',
  },
};
