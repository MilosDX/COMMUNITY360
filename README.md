# COMMUNITY 360

**Arquitectura de datos en la nube y dashboard analítico en tiempo real**
Bases de Datos en la Nube · Unidad III · Universidad Tecnológica Metropolitana

COMMUNITY 360 analiza la participación de usuarios en comunidades virtuales (videojuegos, arte digital, música, cómics y eventos) con una arquitectura híbrida:

| Capa | Tecnología | Uso |
|---|---|---|
| SQL | **TiDB Cloud** (`COMMUNITY360`) | `usuarios` (1,068 perfiles), `bitacora_importacion`, `cuentas_acceso`, `tokens_revocados` |
| NoSQL | **Couchbase Capella** (bucket `COMMUNITY360`, scope `analytics`) | `interacciones` (207) y `interacciones_cuarentena` (793) |
| Backend | Node.js + TypeScript + Express 5 + Socket.IO | API REST, JWT, roles, WebSockets |
| Frontend | React 19 + TypeScript + Vite + React Router + Recharts | Dashboard responsive, tema oscuro |

```
Comunight/
├── backend/            API REST + WebSockets (puerto 3000)
│   ├── src/auth/       login, /me, logout con revocación, scripts de cuentas
│   ├── src/config/     variables de entorno validadas (zod)
│   ├── src/db/         pool TiDB y conexión Couchbase (circuit breaker)
│   ├── src/middleware/ JWT, roles, errores centralizados
│   ├── src/usuarios/   endpoints de usuarios (TiDB)
│   ├── src/interacciones/ CRUD de interacciones (Couchbase)
│   ├── src/metricas/   métricas agregadas con caché e invalidación selectiva
│   ├── src/realtime/   Socket.IO y notificador de cambios
│   ├── src/etl/        ETL de la Fase 2 (NO volver a ejecutar las cargas)
│   └── src/tools/      pruebas automáticas y diagnósticos
├── frontend/           Dashboard React (puerto 5173)
└── docs/
    ├── evidencias-finales/  guía de capturas y demostraciones
    ├── informe/             material técnico para el informe final
    └── postman/             colección de Postman
```

## Puesta en marcha local

Requisitos: Node.js ≥ 20, acceso a TiDB Cloud y a Couchbase Capella (el clúster debe estar **encendido** y la IP permitida).

```bash
# Backend
cd backend
cp .env.example .env        # completar valores (ya existe un .env local; NO se sube a Git)
npm install
npm run dev                 # http://localhost:3000

# Frontend (otra terminal)
cd frontend
cp .env.example .env.local  # VITE_API_URL=http://localhost:3000
npm install
npm run dev                 # http://localhost:5173
```

### Cuenta administradora (una sola vez)

Las operaciones POST/PUT/DELETE requieren rol `administrador`. Agregue a `backend/.env`:

```
ADMIN_USERNAME=admin.community360
ADMIN_EMAIL=admin@community360.local
ADMIN_PASSWORD=<contraseña robusta de al menos 12 caracteres>
```

y ejecute `npm run crear:admin`. El script no modifica cuentas existentes ni imprime la contraseña. La cuenta docente `lizandro.reyes` (visualizador) no se modifica.

## Scripts del backend

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con recarga automática (tsx) |
| `npm run build` / `npm start` | Compilación TypeScript a `dist/` y ejecución en producción |
| `npm run typecheck` | Verificación de tipos |
| `npm run test:api` | Pruebas HTTP de extremo a extremo (requiere el servidor activo) |
| `npm run test:ws` | Pruebas de WebSocket (requiere el servidor activo) |
| `npm run crear:admin` | Crea la cuenta administradora desde `.env` |
| `npm run diagnostico:couchbase` | Diagnóstico de solo lectura de Couchbase |

## API REST (26 rutas bajo `/api` + `GET /`)

Todas las respuestas son JSON: éxito `{ ok: true, ... }`, error `{ ok: false, error: { codigo, mensaje, detalles? } }`.

| Método | Ruta | Acceso | Fuente |
|---|---|---|---|
| GET | `/api/health` | público | TiDB + Couchbase |
| POST | `/api/auth/login` | público (límite 10 intentos fallidos / 15 min) | TiDB |
| GET | `/api/auth/me` | autenticado | TiDB |
| POST | `/api/auth/logout` | autenticado | TiDB |
| GET | `/api/auth/admin/verificacion` | **administrador** | — |
| GET | `/api/usuarios` | autenticado | TiDB |
| GET | `/api/usuarios/estadisticas` | autenticado | TiDB |
| GET | `/api/usuarios/filtros` | autenticado | TiDB |
| GET | `/api/usuarios/:id` | autenticado | TiDB + Couchbase |
| GET | `/api/interacciones` | autenticado | Couchbase |
| GET | `/api/interacciones/catalogos` | autenticado | — |
| GET | `/api/interacciones/cuarentena` | **administrador** | Couchbase |
| GET | `/api/interacciones/:id` | autenticado | Couchbase |
| POST | `/api/interacciones` | **administrador** | Couchbase (+ TiDB para validar) |
| PUT | `/api/interacciones/:id` | **administrador** | Couchbase (+ TiDB) |
| DELETE | `/api/interacciones/:id` | **administrador** | Couchbase |
| GET | `/api/metricas/resumen` | autenticado | TiDB + Couchbase |
| GET | `/api/metricas/usuarios` | autenticado | TiDB |
| GET | `/api/metricas/plataformas` | autenticado | TiDB |
| GET | `/api/metricas/intereses` | autenticado | TiDB |
| GET | `/api/metricas/eventos` | autenticado | TiDB + Couchbase |
| GET | `/api/metricas/sentimiento` | autenticado | Couchbase |
| GET | `/api/metricas/canales` | autenticado | Couchbase |
| GET | `/api/metricas/actividad` | autenticado | Couchbase |
| GET | `/api/metricas/temas` | autenticado | Couchbase |
| GET | `/api/metricas/calidad-datos` | autenticado | TiDB + Couchbase |

**Parámetros principales**
- `/api/usuarios`: `pagina`, `limite` (1–100), `q`, `plataforma`, `interes`, `estatus` (`activo|en_riesgo|inactivo`), `artista`, `orden` (`alias|mensajes|reacciones|eventos|actividad|sentimiento`).
- `/api/interacciones`: `pagina`, `limite`, `q` (texto, id o etiqueta), `canal`, `tipo`, `tema`, `id_usuario`, `origen` (`etl|api`), `desde`, `hasta` (AAAA-MM-DD), `orden` (`recientes|antiguas|reacciones|sentimiento`).

**Cuerpo de `POST /api/interacciones`** (campos desconocidos → 400):

```json
{
  "id_usuario": "U000002",
  "canal": "Discord",
  "tipo": "comentario",
  "tema": "videojuegos",
  "texto": "Texto de la interacción",
  "sentimiento": 0.8,
  "dispositivo": "Escritorio",
  "reacciones_recibidas": 3,
  "etiquetas": ["demo"],
  "pais": "México", "estado": "Jalisco", "ciudad": "Guadalajara"
}
```

Opcionales: `id_interaccion` (si se omite se genera `API-AAAAMMDDhhmmss-XXXX`), `timestamp` (ISO 8601; por defecto, ahora), `idioma` (`es`), ubicación. `longitud_texto` lo calcula el servidor.

**Reglas de negocio**
- `id_usuario` debe existir en TiDB (si no → **422**, la interacción sería huérfana).
- Si el usuario no otorgó consentimiento, la ubicación se retira antes de guardar (la respuesta incluye `aviso`).
- Un id que pertenece a la cuarentena no puede reutilizarse (**409** `ID_EN_CUARENTENA`): no es posible "trasladar" documentos huérfanos.
- Los documentos importados por el ETL son de **solo lectura** (PUT/DELETE → **409** `DOCUMENTO_ETL_PROTEGIDO`). Solo se modifican/eliminan documentos con `origen: "api"`.
- PUT usa CAS (control optimista de concurrencia): una modificación simultánea devuelve **409**.

## Seguridad

- JWT HS256 (8 h) con `jti`; el middleware verifica firma y expiración **y consulta TiDB** en cada petición: la cuenta debe seguir activa y el rol se toma de la base, no del token.
- **Logout con revocación real**: el `jti` se guarda en `tokens_revocados` (TiDB). El token deja de funcionar en REST y WebSocket aunque no haya expirado, y los sockets abiertos con ese token se cierran.
- 401 sin token / token inválido / expirado / revocado; 403 rol insuficiente.
- Sin autorregistro público. Contraseñas con bcrypt. Límite de intentos de login.
- Consultas SQL parametrizadas y SQL++ con parámetros con nombre; ordenamientos por lista blanca.
- CORS y Socket.IO restringidos a `CORS_ORIGINS`; `*` se rechaza en producción. Helmet, límite de cuerpo 50 KB.
- Los logs registran método, ruta, estado y duración; nunca cuerpos, cabeceras, contraseñas ni tokens.
- Privacidad: la API nunca expone latitud/longitud/zona horaria; país/estado/ciudad solo con consentimiento.

## WebSockets (Socket.IO, mismo servidor HTTP)

Autenticación del handshake con el mismo JWT (`auth: { token }`). Eventos:

| Evento | Dirección | Cuándo |
|---|---|---|
| `conexion:establecida` | servidor → cliente | al autenticarse |
| `interaccion:creada` / `:actualizada` / `:eliminada` | servidor → clientes | **después** de que Couchbase confirma la escritura |
| `metricas:actualizadas` | servidor → clientes | tras invalidar y recalcular solo las métricas de Couchbase (agrupación de 300 ms) |
| `sesion:finalizada` | servidor → cliente | logout, expiración o cuenta desactivada |
| `metricas:solicitar` | cliente → servidor (ack) | pedir una instantánea de métricas |
| `latencia:ping` | cliente → servidor (ack) | medir latencia |

## Despliegue

Ver [docs/informe/DESPLIEGUE.md](docs/informe/DESPLIEGUE.md) (Railway para el backend, Vercel para el frontend).

## Documentación

- [docs/evidencias-finales/README.md](docs/evidencias-finales/README.md): capturas y las tres demostraciones WebSocket.
- [docs/informe/INFORME-TECNICO.md](docs/informe/INFORME-TECNICO.md): material para el informe final (arquitectura, endpoints, métricas, escalabilidad).
- [docs/postman/COMMUNITY360.postman_collection.json](docs/postman/COMMUNITY360.postman_collection.json): colección de Postman.
