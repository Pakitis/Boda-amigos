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
