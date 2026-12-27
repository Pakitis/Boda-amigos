# Boda Miriam & Alan · 12.06.2027

Web 100 % para móvil para la boda: bienvenida con cuenta atrás, álbum de fotos compartido,
juego de clicks con el perro y panel de administración.

## Estructura

```
index.html
styles/main.css
assets/img/            pareja.jpg, perro.jpg (juego) y perro-burbuja.jpg (burbujas)
lib/jszip.min.js       ← genera el .zip del álbum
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

- Las fotos se reducen en el móvil antes de subirse (máx. 1920 px + miniatura de 480 px).
- Los clicks del juego se envían agrupados cada ~2,5 s; el servidor limita 500 por envío para evitar trampas.
- Al borrar una foto desde Admin desaparece de la web y del ZIP; el archivo queda en
  *Storage → fotos* de Supabase por si hiciera falta recuperarlo.

## Reinicio automático el día de la boda

`supabase/reinicio-boda.sql` (ya instalado en el proyecto) programa con pg_cron un reinicio el
**12/06/2027 a las 06:00 (Madrid)**: borra todas las fotos (también los archivos) y pone el ranking a 0.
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
