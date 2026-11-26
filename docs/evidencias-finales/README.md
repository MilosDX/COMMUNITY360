# Evidencias finales — guía de capturas y demostraciones

Esta carpeta debe contener las capturas **reales** tomadas por el alumno. Ninguna captura se incluye pregenerada.
Nombre sugerido: `NN-descripcion.png` (ej. `05-websocket-post.png`).

## Reglas para las capturas
- **No mostrar JWT**: en Postman use la colección incluida (el token se guarda en variables y se envía con *Bearer Token* `{{tokenAdmin}}`). No abra la pestaña de variables ni la cabecera `Authorization` en la captura.
- **No mostrar contraseñas** (el campo del login es de tipo contraseña; no use "mostrar contraseña" durante la captura).
- No mostrar `backend/.env`, la consola de Capella con credenciales ni la cadena de conexión de TiDB.
- Recorte la barra de direcciones si contiene datos personales.

## Preparación
1. Encender el clúster de Couchbase Capella y confirmar `GET /api/health` → `"status": "ok"`.
2. Crear la cuenta administradora (ver README raíz, `npm run crear:admin`).
3. Importar `docs/postman/COMMUNITY360.postman_collection.json` en Postman y completar en *Variables → Current value*: `baseUrl`, `passwordDocente`, `passwordAdmin`.
4. Ejecutar *Login administrador* y *Login visualizador*.

## Lista de capturas

| # | Evidencia | Cómo obtenerla |
|---|---|---|
| 01 | Aplicación web funcionando (URL pública) | Navegador con la URL de Vercel en la pantalla de login |
| 02 | Login | Formulario con usuario `lizandro.reyes`; luego mensaje de error con contraseña incorrecta |
| 03 | Dashboard con métricas reales | Dashboard completo con KPIs, gráficas e indicador **En vivo** |
| 04 | Usuarios | Tabla con filtros aplicados + perfil analítico de un usuario |
| 05 | Interacciones | Tabla con filtros (canal/tema/tipo) |
| 06 | Calidad de datos | 1,000 originales, 207 válidas, 793 en cuarentena, 20.7 % de validez, bitácora y política de privacidad |
| 07 | API REST | Postman: `GET /api/metricas/resumen` (200) y `GET /api/usuarios?...` (200) |
| 08 | Seguridad | Postman: sin token → 401, visualizador en ruta admin → 403 |
| 09–11 | Tres pruebas WebSocket | Ver abajo (captura dividida Postman + dashboard) |
| 12 | Backend desplegado | `https://<backend>/api/health` con `status: ok` |
| 13 | Cuenta docente funcionando | Sesión iniciada como `lizandro.reyes` en *Cuenta y sesión* (rol Visualizador) |
| 14 | Pruebas automáticas | Terminal con `npm run test:api` y `npm run test:ws` (resultado final) |

## Tres demostraciones WebSocket (captura dividida)

Disposición: Postman a la izquierda, dashboard a la derecha (Windows: `Win + ←` / `Win + →`).
Antes de cada prueba confirme que el indicador superior del dashboard dice **En vivo**.

### Prueba 1 — POST (creación)
1. Dashboard en la página **Dashboard**. Observe el KPI *Interacciones válidas* (207 si no hay documentos de prueba).
2. En Postman ejecute *5 → Prueba 1 — POST crear interacción*. Respuesta **201**; el id se guarda en `idPrueba`.
3. Resultado esperado sin recargar: el KPI pasa a **208** con destello y etiqueta **+1**, la gráfica de canal *Discord* aumenta 1, la actividad temporal del día actual sube y aparece la notificación *Interacción creada* con el id.
4. Captura: respuesta 201 en Postman + dashboard actualizado.

### Prueba 2 — PUT (modificación)
1. Abra la página **Interacciones**, filtre por *Origen: Creadas vía API* (la fila de prueba aparece con la insignia API).
2. Ejecute *Prueba 2 — PUT modificar interacción* (sentimiento 0.8 → −0.6, reacciones 3 → 12, texto nuevo). Respuesta **200**.
3. Resultado esperado: la fila se resalta y muestra el texto nuevo, *Negativo −0.60* y 12 reacciones; notificación *Interacción actualizada · campos: sentimiento, reacciones_recibidas, texto*. En el Dashboard cambian la distribución de sentimiento y el sentimiento por tema.

### Prueba 3 — DELETE (eliminación)
1. Vuelva al **Dashboard** (KPI en 208).
2. Ejecute *Prueba 3 — DELETE eliminar interacción*. Respuesta **200**.
3. Resultado esperado: KPI vuelve a **207** con etiqueta **−1**, la barra de *Discord* disminuye y aparece *Interacción eliminada*.

Solo se eliminan documentos de prueba: la API rechaza con **409** cualquier PUT/DELETE sobre documentos originales del ETL.

### Comprobaciones adicionales (opcionales)
- Con dos navegadores abiertos, ambos dashboards se actualizan a la vez (sesiones sincronizadas).
- Detenga el backend: el indicador cambia a *Reconectando…*; al reiniciarlo vuelve a *En vivo* y los datos se recargan.
- *Cuenta y sesión → Medir latencia* muestra un mensaje cliente → servidor con acuse (bidireccional).

## Estado de verificación (registrado por el desarrollo)

| Verificación | Estado |
|---|---|
| Compilación backend (`tsc`) y frontend (`tsc -b && vite build`) | ✅ sin errores |
| `npm run test:api` — autenticación, roles, usuarios, métricas TiDB, logout con revocación | ✅ 37/37 (con Couchbase pausado: rutas de Couchbase → 503 controlado; eventos y calidad-datos degradan a la parte de TiDB) |
| `npm run test:ws` — handshake JWT, rechazo sin token/token inválido, ping bidireccional, cierre por logout, token revocado | ✅ 6/6 |
| Dashboard renderizado en navegador (escritorio y móvil 390 px) con datos reales de TiDB | ✅ |
| Escrituras POST/PUT/DELETE y eventos `interaccion:*` / `metricas:actualizadas` | ⏳ pendiente: requiere Couchbase encendido y la cuenta administradora |
| Despliegue público | ⏳ pendiente (acción manual, ver `docs/informe/DESPLIEGUE.md`) |

Actualice esta tabla cuando ejecute las pruebas pendientes.
