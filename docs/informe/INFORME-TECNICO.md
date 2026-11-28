# COMMUNITY 360: Arquitectura de datos en la nube y dashboard analítico en tiempo real

> Material base para el informe final. Refleja el código del repositorio. Los puntos marcados **[COMPLETAR]** dependen de acciones aún no realizadas (despliegue, pruebas con Couchbase activo) o de información de la Fase 1 que no está en el repositorio.

## 1. Descripción general del sistema

COMMUNITY 360 es una aplicación web que analiza la participación de usuarios en comunidades virtuales temáticas (videojuegos, arte digital, música, cómics, eventos). Integra dos fuentes CSV depuradas mediante un ETL (Fase 2):

- `comunidad_virtual_usuarios.csv` → 1,068 perfiles analíticos en **TiDB Cloud** (0 rechazados, 0 duplicados; a 171 usuarios sin consentimiento se les retiró la ubicación).
- `comunidad_virtual_1000_interacciones.csv` → 1,000 interacciones en **Couchbase Capella**: 207 válidas (`interacciones`) y 793 con referencias huérfanas (`interacciones_cuarentena`, sin datos geográficos).

El sistema ofrece un dashboard con métricas históricas (REST) que se actualiza en tiempo real (WebSockets) cuando un administrador crea, modifica o elimina interacciones desde Postman.

## 2. Solución planteada

1. **ETL** (Fase 2, `backend/src/etl/`): inspección, diagnóstico, limpieza, validación y carga transaccional/por lotes.
2. **API REST segura** (Express 5 + TypeScript): autenticación JWT, roles, validación con zod, consultas parametrizadas sobre ambas bases.
3. **Canal de tiempo real** (Socket.IO): notifica cambios confirmados y difunde métricas recalculadas selectivamente.
4. **Dashboard React**: consulta (sin formularios CRUD), filtros, gráficas, estados de carga/error y reconexión.

## 3. Arquitectura del frontend y backend

```
 Navegador (React SPA, Vercel)                    Postman (administrador)
   │  REST (fetch + Bearer JWT)   ▲ WebSocket          │ POST/PUT/DELETE + Bearer JWT
   ▼                              │ (Socket.IO, JWT)    ▼
 ┌───────────────────────────── Backend Node.js (Railway) ─────────────────────────────┐
 │ Express: helmet · CORS restringido · json(50kb) · logger sin datos sensibles         │
 │  /api/auth ─ requiereAuth (firma+exp+cuenta activa+rol en TiDB+jti no revocado)      │
 │  /api/usuarios ─────────────► usuarios.service ──► Pool mysql2 (TLS) ──► TiDB Cloud  │
 │  /api/interacciones ─ soloAdministrador (escritura) ► interacciones.service ─┐       │
 │  /api/metricas ─► metricas.service (caché tidb:* 10 min / cb:* 60 s)         │       │
 │                                                                               ▼       │
 │  realtime/notificador ◄── tras escritura confirmada      Couchbase SDK (wanDevelopment,
 │     ├ emitir interaccion:*                                circuit breaker) ──► Capella│
 │     └ invalidar cb:* → recalcular (300 ms) → metricas:actualizadas                    │
 │  Socket.IO (mismo servidor HTTP): io.use(JWT) · salas dashboard / jti:<id>            │
 └───────────────────────────────────────────────────────────────────────────────────────┘
```

**Backend** (`backend/src`): `config/env.ts` (validación de variables), `db/tidb.ts` (pool), `db/couchbase.ts` (conexión única perezosa con *circuit breaker*: máx. 12 s de espera por intento y 30 s de enfriamiento tras un fallo, para responder 503 rápido si el clúster está pausado), `middleware/` (JWT, roles, errores), módulos `auth`, `usuarios`, `interacciones`, `metricas`, `realtime`.

**Frontend** (`frontend/src`): `context/AuthContext` (sesión en memoria + `sessionStorage`, validación con `/me`, cierre ante cualquier 401), `context/SocketContext` (una sola conexión por sesión, reconexión exponencial, suscriptores que se eliminan al desmontar), `lib/api.ts` (cliente HTTP con errores tipados), páginas con carga diferida (`React.lazy`).

## 4. Arquitectura híbrida TiDB + Couchbase

| Criterio | TiDB Cloud (SQL distribuido, compatible MySQL) | Couchbase Capella (documental JSON) |
|---|---|---|
| Datos | Perfiles de usuario, bitácora ETL, cuentas, tokens revocados | Interacciones y cuarentena |
| Forma | Esquema fijo, tipos estrictos, claves únicas (`alias`, `usuario`, `correo`) | Documentos heterogéneos con arreglos (`etiquetas`) |
| Operaciones | Agregaciones relacionales (GROUP BY, percentiles), transacciones ACID en el ETL | Escrituras por clave (insert/replace/remove con CAS), consultas SQL++ |
| Integridad | Fuente de verdad de usuarios y consentimiento | Referencia `id_usuario` validada contra TiDB antes de escribir |

**Integración entre bases** (implementada en la API): cada POST/PUT consulta `usuarios.consentimiento_datos` en TiDB; si el usuario no existe → 422 (evita nuevas huérfanas); si no hay consentimiento → se retira la ubicación. El perfil de usuario combina TiDB (perfil, percentiles) con Couchbase (resumen y últimas 10 interacciones).

## 5. Tecnologías finales

| Ámbito | Tecnología (versión instalada) |
|---|---|
| Runtime / lenguaje | Node.js 24 (requisito ≥ 20), TypeScript 7 |
| Backend | Express 5.3, Socket.IO 4.8, mysql2 3.24, Couchbase SDK 4.7, jsonwebtoken 9, bcryptjs 3, zod 4, helmet 8, express-rate-limit 8, dotenv |
| Frontend | React 19.3, Vite 8, React Router 7, Recharts 3, lucide-react, socket.io-client 4.8 |
| Bases | TiDB Cloud (base `COMMUNITY360`), Couchbase Capella (bucket `COMMUNITY360`, scope `analytics`) |
| Despliegue previsto | Railway (backend), Vercel (frontend) — **[COMPLETAR] tras desplegar** |
| Pruebas | Scripts propios `test:api` y `test:ws`, colección Postman |

## 6. Modificaciones respecto a la Fase 1

**[COMPLETAR con lo planificado en la Fase 1.]** Cambios incorporados durante la implementación:
- Se añadió la tabla `tokens_revocados` (TiDB) para revocar JWT en el logout; no se alteraron las tablas existentes.
- Se añadió la colección de cuarentena como destino explícito de registros huérfanos (793) en lugar de descartarlos.
- La conexión a Couchbase requiere `configProfile: "wanDevelopment"` (latencias WAN).
- Los documentos del ETL se declararon de solo lectura en la API; las escrituras de demostración usan documentos `origen: "api"`.
- Se añadió una cuenta con rol `administrador` para las operaciones de escritura; la cuenta docente es `visualizador`.

## 7. Endpoints REST implementados

**26 rutas bajo `/api`** (más `GET /` informativa): 1 health, 4 de autenticación, 4 de usuarios, 7 de interacciones (4 de consulta + 3 de escritura) y 10 de métricas. Tabla completa en el [README](../../README.md#api-rest-26-rutas-bajo-api--get-).

| Grupo | Propósito |
|---|---|
| `/api/auth/*` | Login (usuario o correo), datos de sesión, logout con revocación, ruta de prueba administrativa |
| `/api/usuarios/*` | Listado paginado con búsqueda/filtros/orden, estadísticas, valores de filtro, perfil analítico |
| `/api/interacciones/*` | Consulta filtrada y paginada, catálogos, cuarentena (admin), CRUD (admin) con validación y privacidad |
| `/api/metricas/*` | Indicadores agregados para el dashboard |

## 8. Integración de WebSockets

- **Mismo servidor HTTP** que Express (`http.createServer(app)` + `new Server(servidor)`), un solo puerto.
- **Autenticación**: middleware `io.use` reutiliza `verificarToken` (firma, expiración, cuenta activa, `jti` no revocado). Errores devuelven `data.codigo` (`TOKEN_AUSENTE`, `TOKEN_INVALIDO`, `TOKEN_REVOCADO`...).
- **Ciclo de vida**: el servidor desconecta el socket al expirar el JWT, al hacer logout (sala `jti:<id>`) y en una revalidación cada 2 min (cuenta desactivada). `allowRequest` restringe el `Origin` también para el transporte websocket.
- **Orden garantizado**: la ruta REST valida → escribe en Couchbase → solo si la escritura se confirma emite `interaccion:*` y llama a `notificarCambio`. Si la operación falla (400/403/404/409/422) se lanza la excepción antes y no se emite nada (verificado en `test:ws`, caso 5d).
- **Invalidación selectiva**: `notificarCambio` invalida solo la caché `cb:*` (las métricas de TiDB no dependen de interacciones) y recalcula una vez por ráfaga (300 ms) resumen, canales, sentimiento, actividad y temas; difunde `metricas:actualizadas` con esos datos, que el dashboard aplica sin nuevas peticiones REST.
- **Cliente**: una conexión por sesión; reconexión automática (1 s → 10 s con aleatorización); `connectionStateRecovery` en el servidor recupera eventos perdidos en cortes < 2 min; tras reconectar, el dashboard recarga las métricas de Couchbase.

**REST vs. WebSocket**: REST para datos históricos, listados, filtros, perfiles y carga inicial (cacheables, paginables, sin estado). WebSocket para notificaciones *push* de cambios y sincronización de varias sesiones sin *polling*.

## 9. Justificación de las métricas

Solo se calculan métricas derivables de atributos existentes:

| Métrica | Cálculo | Fuente |
|---|---|---|
| Usuarios totales / activos / en riesgo / inactivos | `COUNT(*)`, `SUM(estatus = ...)` | TiDB `usuarios.estatus` |
| Participación promedio | `AVG(mensajes_30d + reacciones_30d)` | TiDB |
| Mensajes y reacciones (30 d) | `SUM` y `AVG` | TiDB |
| Plataformas e intereses | `GROUP BY plataforma_principal / interes_principal` | TiDB |
| Eventos | distribución de `eventos_asistidos`; RSVP = interacciones `tipo = 'rsvp_evento'` | TiDB + Couchbase |
| Interacciones válidas, reacciones, sentimiento medio | `COUNT`, `SUM(reacciones_recibidas)`, `AVG(sentimiento)` | Couchbase |
| Interacciones por canal | `GROUP BY canal` | Couchbase |
| Distribución de sentimiento | negativo < −0.2 ≤ neutral ≤ 0.2 < positivo (escala del dataset −1 a 1) | Couchbase |
| Tendencia temporal | `GROUP BY SUBSTR(timestamp, 0, 10)` (día UTC) | Couchbase |
| Calidad: % de validez | válidas ETL / (válidas ETL + cuarentena) = 207 / 1,000 = 20.7 % | Couchbase |
| Privacidad | usuarios sin consentimiento con algún campo geográfico (debe ser 0) | TiDB + Couchbase |

No se calculan, por falta de atributos: retención por cohortes con fechas de baja, tiempo de respuesta entre mensajes, ingresos monetarios, ni geolocalización de usuarios sin consentimiento.

## 10. Análisis de escalabilidad (de 1,000 a cientos de miles / millones de interacciones)

### Implementado actualmente
- Pool de conexiones TiDB (10 conexiones, cola de 100, keep-alive).
- Una sola conexión Couchbase reutilizada; *circuit breaker* ante indisponibilidad.
- Paginación con `LIMIT/OFFSET` en ambas bases (límite máximo 100 por página).
- Caché en memoria con TTL y deduplicación de cálculos concurrentes; invalidación selectiva solo de métricas de Couchbase.
- Agrupación de eventos (300 ms) para no recalcular métricas por cada escritura en ráfagas.
- Consultas agregadas en la base (no en Node.js); SQL y SQL++ parametrizados.
- Carga diferida del frontend por pantalla.

### Cuellos de botella identificados
1. **Agregaciones completas en Couchbase**: cada `metricas:actualizadas` recorre toda la colección (COUNT, GROUP BY). Con 1,000 documentos es trivial; con millones, cada escritura dispararía *scans* completos. Además, `scanConsistency: RequestPlus` espera a que los índices incorporen la última escritura, lo que añade latencia bajo carga.
2. **Índices Couchbase**: el repositorio incluye `src/tools/crear-indices-couchbase.ts` (timestamp, canal, tema, tipo, id_usuario, origen) **sin ejecutar**; sin índices secundarios, los filtros dependen del índice primario.
3. **OFFSET profundo**: `OFFSET 100000` obliga a recorrer y descartar filas.
4. **Búsqueda de texto con `LIKE '%q%'`**: no aprovecha índices (en TiDB ni en SQL++).
5. **Consulta a TiDB en cada petición autenticada** (cuenta activa + revocación): una ida y vuelta adicional (~200–300 ms observados por WAN desde desarrollo).
6. **Caché y Socket.IO en memoria del proceso**: con varias instancias, cada una tendría su caché y sus sockets aislados.
7. **Percentiles del perfil** con subconsultas `COUNT(*)` sobre toda la tabla.
8. **Límites de planes gratuitos**: Capella gratuito se pausa por inactividad (observado durante el desarrollo) y tiene cuotas de RAM/índices; TiDB Serverless limita *Request Units* y almacenamiento; Railway/Render gratuitos limitan horas y memoria.

### Propuestas de mejora
| Problema | Propuesta |
|---|---|
| Agregados por evento | **Agregados precalculados**: contadores por canal/día/tema actualizados de forma incremental en cada escritura (documento `metricas::resumen` con `mutateIn` atómico) o vistas materializadas en un job periódico; el evento enviaría solo el *delta* (+1 canal X). |
| Filtros | Ejecutar `crear-indices-couchbase.ts`; índices cubiertos (*covering*) para las consultas del listado; en TiDB, índices sobre `estatus`, `plataforma_principal`, `interes_principal`, `ultima_actividad`. |
| Paginación | Paginación por cursor (*keyset*: `WHERE timestamp < $ultimo ORDER BY timestamp DESC LIMIT n`). |
| Búsqueda | Couchbase Full Text Search (FTS) y `FULLTEXT`/TiFlash en TiDB. |
| Caché distribuida | **Redis** para métricas compartidas entre instancias, lista de tokens revocados (con TTL = expiración) y límites de peticiones. |
| WebSockets multi-instancia | `@socket.io/redis-adapter` para difundir eventos entre instancias; balanceador con *sticky sessions* (o transporte solo websocket). |
| Escalado horizontal | Backend sin estado (JWT) + adaptador Redis → réplicas detrás de un balanceador; TiDB escala TiKV/TiDB de forma independiente; Couchbase añade nodos/servicios (Data, Index, Query). |
| Verificación por petición | Caché corta (p. ej. 30 s) del estado de cuenta en Redis, invalidada al desactivar/revocar. |
| Ingesta masiva | Cola (p. ej. Kafka/Redis Streams) para escrituras en lote y emisión agregada de eventos (≤ 1 por segundo por sala). |
| Analítica pesada | TiFlash (columnar) o Couchbase Analytics para agregaciones sin afectar la carga operacional. |

## 11. Cuellos de botella

Ver sección 10 (lista numerada). Resumen: agregados completos por evento, índices secundarios ausentes, OFFSET profundo, búsqueda `LIKE`, verificación de cuenta por petición, estado en memoria del proceso y límites de planes gratuitos.

## 12. Propuestas técnicas de mejora

Ver tabla de la sección 10. Prioridad sugerida: (1) índices Couchbase, (2) agregados precalculados con deltas por WebSocket, (3) Redis (caché + adaptador Socket.IO + revocación), (4) paginación por cursor, (5) FTS.

## 13. Evidencias de funcionamiento

Ver `docs/evidencias-finales/README.md`. Resultados registrados durante el desarrollo:
- Compilación sin errores de backend (`tsc`) y frontend (`tsc -b && vite build`).
- `npm run test:api`: 37/37 verificaciones, incluidas las 5 obligatorias (login 200, login incorrecto 401, sin token 401, token válido 200, visualizador en operación administrativa 403) y la revocación tras logout.
- `npm run test:ws`: 6/6 (rechazo sin token y con token inválido, conexión con JWT, ping/ack bidireccional, cierre por logout, token revocado no reconecta).
- **[COMPLETAR]** Pruebas de escritura (POST/PUT/DELETE + eventos) con Couchbase activo y cuenta administradora.

## 14. Enlaces de despliegue

- Frontend: **[COMPLETAR] https://…vercel.app**
- Backend: **[COMPLETAR] https://…up.railway.app** (health: `/api/health`)
- Repositorio: **[COMPLETAR]**

## 15. Credenciales de evaluación

- Usuario: `lizandro.reyes` (también acepta su correo institucional) · Rol: visualizador.
- La contraseña **no se almacena en el repositorio**; entréguela por el canal indicado por el docente (plataforma institucional / documento entregado), según los lineamientos.

## 16. Conclusiones

**[COMPLETAR con la redacción del alumno.]** Puntos sugeridos: la separación SQL/NoSQL según la forma y el uso de los datos; la validación cruzada entre bases como mecanismo de integridad en ausencia de claves foráneas entre motores; el valor de la cuarentena frente al descarte; la combinación REST + WebSocket con invalidación selectiva; y las limitaciones observadas de los planes gratuitos (pausa del clúster).

## Referencias (APA 7)

Couchbase, Inc. (s. f.). *Couchbase Node.js SDK documentation*. https://docs.couchbase.com/nodejs-sdk/current/hello-world/overview.html

Couchbase, Inc. (s. f.). *SQL++ for query reference*. https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/index.html

Fette, I., & Melnikov, A. (2011). *The WebSocket protocol* (RFC 6455). Internet Engineering Task Force. https://doi.org/10.17487/RFC6455

Fielding, R. T. (2000). *Architectural styles and the design of network-based software architectures* [Tesis doctoral, University of California, Irvine]. https://ics.uci.edu/~fielding/pubs/dissertation/top.htm

Jones, M., Bradley, J., & Sakimura, N. (2015). *JSON Web Token (JWT)* (RFC 7519). Internet Engineering Task Force. https://doi.org/10.17487/RFC7519

OpenJS Foundation. (s. f.). *Express 5.x API reference*. https://expressjs.com/en/5x/api.html

PingCAP. (s. f.). *TiDB Cloud documentation*. https://docs.pingcap.com/tidbcloud/

Socket.IO. (s. f.). *Socket.IO documentation*. https://socket.io/docs/v4/

Meta Platforms, Inc. (s. f.). *React documentation*. https://react.dev/
