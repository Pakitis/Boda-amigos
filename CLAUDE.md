# Instrucciones del proyecto

## Estructura de carpetas (obligatoria)

Organiza siempre el código por capas con esta estructura, adaptando la extensión al lenguaje
(.kt, .js, .ts, .py...):

```
src/
├── domain/
│   ├── model/              entidades del negocio (User, Photo...)
│   └── repository/         interfaces/contratos de acceso a datos (UserRepository)
├── data/
│   └── repository/         implementaciones concretas (SQLiteUserRepository, SupabaseUserRepository)
├── service/                lógica de negocio (UserService)
└── api/                    entrada: controladores, endpoints o pantallas (UserController)
```

- `domain` no depende de nadie: no importa nada de `data`, `service` ni `api`.
- `data` implementa los contratos de `domain/repository`.
- `service` usa los contratos (no las implementaciones) y contiene la lógica.
- `api` solo recibe la petición o interacción, llama a `service` y devuelve o pinta el resultado.
- Las implementaciones se eligen en un único punto de arranque (p. ej. `main`), para poder cambiar
  la base de datos sin tocar el resto.

## Base de datos (Supabase)

- Proyecto: `boda`, ref `mpxpodphmnrjkjlxrlaz` (https://mpxpodphmnrjkjlxrlaz.supabase.co).
- La web usa la clave pública (`src/config.js`); el esquema completo está en `supabase/schema.sql`.
- Administración total: el entorno en la nube inyecta un token de Supabase para `api.supabase.com`
  (no hay que pasarlo ni guardarlo en ningún archivo). SQL con la Management API:
  `curl -X POST https://api.supabase.com/v1/projects/mpxpodphmnrjkjlxrlaz/database/query -H "Content-Type: application/json" -d '{"query":"select ..."}'`
- Tablas: `guests` (contraseñas con bcrypt), `sessions`, `photos`, `scores`, `diets`, `videos`; fotos en el bucket público
  `fotos` y vídeos del juego «Esta es mi primera copa» en el bucket público `videos` (máx. 15 MB, 30 s).
- Borrar una foto o un vídeo (`delete_photo`, `delete_video`) borra también sus archivos del Storage
  (`private.delete_files`, con la clave de Vault). Vídeos: los borra su dueño o un admin.
- Confirma con el usuario antes de borrar datos o cambiar tablas: es la boda real.
- Reinicio programado (pg_cron, tarea `reiniciar-boda`): 12/06/2027 00:00 Madrid, borra fotos, vídeos y sus archivos y pone
  clicks a 0 (`supabase/reinicio-boda.sql`). La clave secreta para borrar archivos está en Vault (`boda_storage_key`).
