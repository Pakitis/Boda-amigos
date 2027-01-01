# Boda Miriam & Alan · 12.06.2027

Web 100 % para móvil para la boda: bienvenida con cuenta atrás, álbum de fotos compartido,
juego de clicks con el perro y panel de administración.

## Estructura

```
index.html
styles/main.css
assets/img/historia/   fotos de "Nuestra historia" (ver timeline en config.js)
assets/img/            pareja.webp, perro.webp (juego) y perro-burbuja.webp (burbujas)
lib/                   jszip (ZIP del álbum) y qrcode (QR del WiFi), se cargan solo al usarse
sw.js                  service worker: caché de la web y de las fotos en el móvil
supabase/schema.sql    ← base de datos compartida
src/
├── config.js                    ← fecha, hora, nombres, claves de Supabase
├── main.js                      ← une todas las capas y arranca la app
├── domain/
│   ├── model/                   User, Photo, Score, Session
│   └── repository/              UserRepository, PhotoRepository, ScoreRepository (contratos)
├── data/
│   ├── source/                  SupabaseApi (REST), LocalDatabase (IndexedDB)
│   └── repository/              Supabase*Repository  /  Local*Repository
├── service/                     AuthService, PhotoService, GameService, GuestService,
│                                WeddingService, ImageCompressor
└── api/                         AppController (pestañas), Login, Welcome, Photos, Game, Admin
```

`domain` no sabe dónde se guardan los datos; `data` implementa los repositorios;
`service` tiene la lógica (comprimir fotos, agrupar clicks, permisos, ZIP);
`api` son los controladores de cada pantalla.

## Administradores

| Usuario  | Contraseña |
|----------|------------|
| alan     | boda2027   |
| miriam   | boda2027   |
| admin    | boda2027   |

Desde la pestaña **Admin** se añaden invitados (nombre + usuario + contraseña), se borran
invitados o fotos y, cuando pasa `weddingEnd` (config.js), se descarga el ZIP con todas las fotos
organizadas en carpetas por invitado.

## Puesta en marcha

1. **Fotos**: ya están en `assets/img/`. Para cambiarlas, sustituye el archivo manteniendo el nombre.
2. **Base de datos compartida** (gratis): crea un proyecto en [supabase.com](https://supabase.com),
   abre *SQL Editor*, pega `supabase/schema.sql` y pulsa *Run*. Después, en
   *Project Settings → API Keys*, copia la *Project URL* y la clave *publishable* (o la antigua *anon*) en `src/config.js`.
   Si el SQL muestra el aviso "CREA LA REGLA A MANO": *Storage → Policies → fotos → New policy →
   For full customization*, operación **INSERT**, rol **anon**, y en la condición `bucket_id = 'fotos'`.
   Sin este paso la web funciona en **modo prueba** (los datos solo se guardan en ese móvil).
3. **Publicar**: GitHub → *Settings → Pages* → rama `main`, carpeta `/ (root)`.
   La web necesita servirse por http(s) (no funciona abriendo `index.html` como archivo).
   Para probar en local: `python3 -m http.server` y abrir `http://localhost:8000`.

## Notas

- Las fotos se reducen en el móvil antes de subirse: WebP (o JPEG si el navegador no sabe crear WebP),
  1600 px para verla en grande y miniatura de 420 px para el mosaico. Una foto de 3-5 MB queda en ~200 KB.
- Los clicks del juego se envían agrupados cada ~2,5 s; el servidor limita 500 por envío para evitar trampas.
- Al borrar una foto desde Admin desaparece de la web y del ZIP; el archivo queda en
  *Storage → fotos* de Supabase por si hiciera falta recuperarlo.

## Reinicio automático el día de la boda

`supabase/reinicio-boda.sql` (ya instalado en el proyecto) programa con pg_cron un reinicio el
**12/06/2027 a las 00:00 (Madrid)**: borra todas las fotos (también los archivos) y pone el ranking a 0.
Los invitados no se tocan. Se desprograma solo después de ejecutarse.

- Ver la tarea: `select * from cron.job;`
- Cancelarla: `select cron.unschedule('reiniciar-boda');`
- Reiniciar a mano en cualquier momento: `select private.reiniciar_boda();`

## WiFi de la boda

En **Admin → WiFi de la boda** se guarda el nombre y la contraseña de la red (en la base de datos,
no en el código). En **Inicio** los invitados con sesión ven una tarjeta con:
- iPhone: botón **Conectar automáticamente** (instala un perfil de WiFi).
- Android y resto: botón para copiar la contraseña.
- Código QR para conectar otro móvil escaneándolo con la cámara.

## Rendimiento (pensado para miles de fotos)

- El álbum se carga por páginas de 24 al hacer scroll; al refrescar solo se piden las fotos nuevas
  (índice `photos_created_at_idx`). Las consultas se pausan si la web está en segundo plano.
- Cada foto guarda sus medidas, así el mosaico reserva su hueco y nada salta al cargar.
- Se suben 3 fotos a la vez; el ZIP se descarga en partes de 200 fotos para no agotar la memoria del móvil.
- `sw.js` guarda en el móvil la web y hasta 1.500 miniaturas: las visitas siguientes son casi instantáneas,
  funciona con mala cobertura y se gasta menos del límite de descarga del plan gratuito de Supabase (5 GB/mes).
- Plan gratuito de Supabase: 1 GB de almacenamiento ≈ 4.000-5.000 fotos.

## Sin conexión y en tiempo real

- Al elegir fotos aparecen al momento en el álbum y se suben en segundo plano (2 a la vez).
- Sin cobertura se guardan en el móvil y se suben solas al volver la conexión, aunque se cierre la web.
  Los clicks del juego hechos sin conexión tampoco se pierden.
- Con la sesión ya iniciada, la web abre sin conexión (la primera entrada sí necesita internet).
- El álbum se actualiza solo y al instante cuando cualquiera sube o borra una foto
  (Supabase Realtime sobre la tabla `photos`, ver el final de `supabase/schema.sql`).

## Enlace de invitación

En **Admin → Enlace de invitación** se crea un enlace (y su código QR) para compartir por WhatsApp
o imprimir. Quien lo abre se registra solo con su nombre, usuario y contraseña, y entra directamente
(siempre como invitado, nunca como administrador). "Cambiar" o "Desactivar" invalida el enlace anterior;
los ya registrados siguen entrando. Funciones: `new_invite`, `get_invite`, `disable_invite`,
`check_invite`, `register_guest` (al final de `supabase/schema.sql`).

## Comida (alergias)

Pestaña **🍽️ Comida**: cada invitado marca sus alergias, intolerancias o dieta (o "No tengo ninguna").
Solo él ve lo suyo; los administradores ven en la misma pestaña el resumen con totales, quién falta por
contestar y un botón para copiar el texto y mandárselo al catering. Tabla `diets` (no se borra en el
reinicio del día de la boda). Funciones: `get_my_diet`, `set_my_diet`, `list_diets`.

## Nuestra historia

Al final de Inicio. Se edita en `src/config.js` → `timeline`: año, título, texto y foto
(`assets/img/historia/...`). Al final se añade solo "…y ahora, ¡nos casamos!".

## Pantalla de espera

Los invitados que no son administradores, al entrar o registrarse, solo ven una cuenta atrás hasta
la hora de la boda (`weddingDate` en `src/config.js`). Desde ahí pueden indicar sus alergias y guardar
la boda en el calendario. Cuando el contador llega a 0, la web se abre sola para todos. Los
administradores ven la web normal y pueden ver la pantalla de espera entrando en `#espera`.

La base de datos también lo impone: `add_photo` rechaza a quien no es admin antes de
`private.wedding_start()` (12/06/2027 11:30, hora de Madrid). Si se cambia la hora de la boda,
hay que cambiarla en `src/config.js` y en esa función.

## Juego «Esta es mi primera copa»

En la pestaña Juego hay un selector entre «Achucha al perro» y «Mi primera copa». En el segundo,
cada invitado graba desde la web (cámara frontal o trasera, se para sola a los 30 s) o sube un vídeo
de la galería (si dura más de 30 s se avisa y no se sube). Los vídeos pesados se reducen en el propio
móvil a calidad tipo WhatsApp (~1,5 Mbps) antes de subirlos. Sin conexión quedan en cola y se suben
solos. El muro se actualiza en directo. Cada invitado puede borrar sus vídeos y los administradores
cualquiera; al borrar se elimina también el archivo de Supabase (igual que al borrar una foto).

- Base de datos: tabla `videos`, funciones `add_video` y `delete_video`, bucket `videos` (15 MB).
- Igual que las fotos: los invitados solo pueden subir desde la hora de la boda y el reinicio de las
  00:00 del 12/06/2027 borra también los vídeos.
