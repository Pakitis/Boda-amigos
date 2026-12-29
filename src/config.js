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
  // Cada año: título y texto (opcionales) y sus fotos en assets/img/historia/ (varias = carrusel).
  // Al final se añade solo "…y ahora, ¡nos casamos!".
  timeline: [
    {
      year: 2019,
      title: 'Así empezó todo',
      text: '',
      photos: ['assets/img/historia/2019-1.webp', 'assets/img/historia/2019-2.webp'],
    },
    {
      year: 2020,
      title: '',
      text: '',
      photos: ['assets/img/historia/2020-1.webp', 'assets/img/historia/2020-2.webp', 'assets/img/historia/2020-3.webp'],
    },
    {
      year: 2021,
      title: '',
      text: '',
      photos: [1, 2, 3, 4].map((n) => `assets/img/historia/2021-${n}.webp`),
    },
    {
      year: 2022,
      title: '',
      text: '',
      photos: ['assets/img/historia/2022-1.webp', 'assets/img/historia/2022-2.webp'],
    },
    {
      year: 2023,
      title: '',
      text: '',
      photos: [1, 2, 3, 4, 5, 6].map((n) => `assets/img/historia/2023-${n}.webp`),
    },
    {
      year: 2024,
      title: '',
      text: '',
      photos: [1, 2, 3].map((n) => `assets/img/historia/2024-${n}.webp`),
    },
    {
      year: 2025,
      title: '',
      text: '',
      photos: [1, 2].map((n) => `assets/img/historia/2025-${n}.webp`),
    },
    {
      year: 2026,
      title: '',
      text: '',
      photos: [1, 2].map((n) => `assets/img/historia/2026-${n}.webp`),
    },
  ],

  // Base de datos compartida (Supabase). Si se deja vacío, la web funciona en
  // "modo local": todo se guarda solo en el dispositivo (útil para probar).
  supabase: {
    url: 'https://mpxpodphmnrjkjlxrlaz.supabase.co',
    // Clave pública ("publishable"): está pensada para ir en la web, no es secreta.
    anonKey: 'sb_publishable_PmTG1GJJeiER7GlCzviXkA_1S5F8Dw4',
  },
};
