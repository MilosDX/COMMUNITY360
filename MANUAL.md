# Manual de pasos pendientes — COMMUNITY 360

Este manual indica, **en orden**, lo que debes hacer a partir de ahora para terminar, probar, desplegar y entregar el proyecto.
Marca cada casilla al completarla. No te saltes pasos: varios dependen del anterior.

> Reglas que no debes romper en ningún paso
> - Nunca subas `backend/.env` a Git ni lo muestres en capturas.
> - No vuelvas a ejecutar los scripts de carga del ETL (`05-cargar-tidb.ts`, `06-cargar-couchbase.ts`).
> - No modifiques la cuenta `lizandro.reyes` (contraseña ni rol).
> - No muestres el JWT, contraseñas ni cadenas de conexión en capturas.

---

## Paso 1 — Encender Couchbase Capella (obligatorio, ~5 min)

El clúster está **pausado** (los clústeres gratuitos se pausan por inactividad). Sin esto, las interacciones, gráficas de canal/sentimiento/actividad y las pruebas WebSocket de escritura no funcionan.

- [ ] Entra a https://cloud.couchbase.com → selecciona el clúster `COMMUNITY360`.
- [ ] Si aparece *Paused / Turned off*, pulsa **Turn On / Resume** y espera a que el estado sea *Healthy* (puede tardar varios minutos).
- [ ] Ve a *Settings → Allowed IP Addresses* y verifica que tu IP actual esté permitida (botón *Add Current IP*). Tu IP de casa puede cambiar de un día a otro.
- [ ] Comprueba la conexión:
  ```bash
  cd backend
  npx tsx src/test-couchbase.ts
  ```
  Debe mostrar `✅ Consulta exitosa` y `Documentos: 207`.

**Si falla:** `unambiguous timeout` = clúster aún apagado o IP no permitida. Espera unos minutos y repite.

---

## Paso 2 — Crear la cuenta administradora (obligatorio, una sola vez)

Las operaciones POST/PUT/DELETE de la demostración solo las puede hacer el rol `administrador` (la cuenta del profesor es `visualizador`).

- [ ] Abre `backend/.env` y agrega al final (elige tú una contraseña robusta de 12+ caracteres y guárdala en un lugar seguro):
  ```
  # CUENTA ADMINISTRADORA
  ADMIN_USERNAME=admin.community360
  ADMIN_EMAIL=admin@community360.local
  ADMIN_PASSWORD=<tu-contraseña-segura>
  ```
- [ ] Ejecuta:
  ```bash
  cd backend
  npm run crear:admin
  ```
  Debe decir `✅ Cuenta administradora creada`. Si dice que ya existe, no pasa nada.

---

## Paso 3 — Levantar el sistema en local (~2 min)

Abre **dos terminales**:

- [ ] Terminal 1 (backend):
  ```bash
  cd backend
  npm run dev
  ```
  Espera la línea `"mensaje":"Servidor iniciado"` y, unos segundos después, `"Conectado a Couchbase Capella"`.
- [ ] Terminal 2 (frontend):
  ```bash
  cd frontend
  npm run dev
  ```
- [ ] Abre http://localhost:5173 e inicia sesión con `lizandro.reyes`.
- [ ] Verifica que el indicador superior derecho diga **En vivo** y que el dashboard **no** muestre el aviso amarillo "Couchbase no está disponible".

> Si cierras la computadora o las terminales, repite este paso.

**Si aparece `Error: listen EADDRINUSE: address already in use :::3000`** (o `Port 5173 is already in use`): ya hay otro proceso usando ese puerto, normalmente un backend/Vite anterior que quedó abierto. Ciérralo desde PowerShell y vuelve a arrancar:
```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
# para el frontend, cambia 3000 por 5173
```
Para detener el servidor correctamente usa `Ctrl + C` en su terminal (no solo cerrar la ventana).

---

## Paso 4 — Ejecutar las pruebas automáticas (~2 min)

Con el backend corriendo (Paso 3), en una tercera terminal:

- [ ] ```bash
  cd backend
  npm run test:api
  npm run test:ws
  ```
- [ ] Ambas deben terminar con `Resultado: N/N verificaciones correctas` y **ningún ❌**.
  Ahora que Couchbase y la cuenta administradora existen, se ejecutarán también las pruebas de escritura (crean un documento de prueba y lo eliminan al final).
- [ ] Toma captura de ambos resultados (evidencia #14).
- [ ] Actualiza la tabla "Estado de verificación" al final de `docs/evidencias-finales/README.md` (cambia ⏳ por ✅ en lo que pase).

**Si algo falla**, copia la salida (no contiene contraseñas ni tokens) y pídeme ayuda.

---

## Paso 5 — Configurar Postman (~5 min)

- [ ] Postman → *Import* → `docs/postman/COMMUNITY360.postman_collection.json`.
- [ ] Abre la colección → pestaña *Variables* → llena la columna **Current value** (no *Initial value*):
  - `baseUrl` = `http://localhost:3000` (luego la URL de Railway)
  - `passwordDocente` = contraseña del profesor
  - `passwordAdmin` = la que pusiste en el Paso 2
- [ ] Ejecuta *1 → Login visualizador* y *1 → Login administrador* (ambos 200). Los tokens se guardan solos en variables; no los copies.
- [ ] **Nunca exportes ni compartas la colección con las contraseñas llenas.**

> Nota: la petición *Logout* revoca el token del visualizador; después vuelve a ejecutar *Login visualizador*.

---

## Paso 6 — Ensayar las tres demostraciones WebSocket (~10 min)

Pon Postman a la izquierda y el navegador a la derecha (`Win + ←` / `Win + →`). Instrucciones detalladas en `docs/evidencias-finales/README.md`.

- [ ] **Prueba 1 — POST:** dashboard abierto → ejecuta *5 → Prueba 1 — POST*. El KPI *Interacciones válidas* sube de 207 a 208 con "+1" y aparece la notificación. 📸 Captura.
- [ ] **Prueba 2 — PUT:** página *Interacciones* con filtro *Creadas vía API* → ejecuta *Prueba 2 — PUT*. La fila se resalta con el texto y sentimiento nuevos. 📸 Captura.
- [ ] **Prueba 3 — DELETE:** vuelve al dashboard → ejecuta *Prueba 3 — DELETE*. El KPI regresa a 207 con "−1". 📸 Captura.

Siempre ejecuta las tres en orden (el PUT y DELETE usan el id creado por el POST). Al final el conteo debe volver a **207**: así no quedan datos de prueba.

---

## Paso 7 — Subir el código a GitHub (~10 min)

Aún **no hay commits** de este trabajo. Antes de subir:

- [ ] Verifica que `.env` no se incluirá (no debe mostrar nada):
  ```bash
  git status --short | grep -E "\.env$"
  ```
- [ ] Crea una rama y el commit:
  ```bash
  git checkout -b fase-3-a-8
  git add .
  git status          # revisa la lista: NO debe aparecer backend/.env ni backend/data/
  git commit -m "Fases 3-8: autenticación, API REST, WebSockets, dashboard y documentación"
  ```
- [ ] Crea un repositorio en GitHub (privado recomendado) y súbelo:
  ```bash
  git remote add origin https://github.com/<tu-usuario>/<repo>.git
  git push -u origin fase-3-a-8
  ```
  (Si ya tienes remoto, solo el `push`.) Puedes fusionar a `main` desde GitHub.

---

## Paso 8 — Desplegar el backend en Railway (~20 min)

Guía completa: `docs/informe/DESPLIEGUE.md`.

- [ ] Genera un secreto nuevo para producción y guárdalo:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```
- [ ] Railway → *New Project* → *Deploy from GitHub repo* → tu repositorio.
- [ ] *Settings → Root Directory* = `backend`.
- [ ] *Variables* (copia los valores de tu `.env`, excepto los indicados):
  | Variable | Valor |
  |---|---|
  | `NODE_ENV` | `production` |
  | `CORS_ORIGINS` | por ahora `http://localhost:5173` (lo cambias en el Paso 9) |
  | `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, `TIDB_DATABASE` | de tu `.env` |
  | `COUCHBASE_CONNECTION_STRING`, `COUCHBASE_USERNAME`, `COUCHBASE_PASSWORD`, `COUCHBASE_BUCKET`, `COUCHBASE_SCOPE` | de tu `.env` |
  | `JWT_SECRET` | **el nuevo** generado arriba |
  | `JWT_EXPIRES_IN` | `8h` |
  - **No** pongas `PORT` (Railway lo asigna). No hace falta `TEACHER_*` ni `ADMIN_*`.
- [ ] *Settings → Networking → Generate Domain*. Anota la URL `https://xxxx.up.railway.app`.
- [ ] En Couchbase Capella → *Allowed IP Addresses*: Railway no tiene IP fija, así que para la evaluación agrega `0.0.0.0/0` (las credenciales siguen siendo obligatorias). Menciónalo en el informe y quítalo al terminar la evaluación.
- [ ] Abre `https://xxxx.up.railway.app/api/health` → debe mostrar `"status":"ok"`. 📸 Captura (evidencia #12).

---

## Paso 9 — Desplegar el frontend en Vercel (~10 min)

- [ ] Vercel → *Add New Project* → importa el repositorio.
- [ ] *Root Directory* = `frontend` (Vercel detecta Vite).
- [ ] *Environment Variables*: `VITE_API_URL` = `https://xxxx.up.railway.app` (sin `/` al final).
- [ ] *Deploy*. Anota la URL `https://yyyy.vercel.app`.
- [ ] Regresa a Railway → `CORS_ORIGINS` = `https://yyyy.vercel.app` (exacta, sin `/` final). Railway se redespliega solo.
- [ ] Abre la URL de Vercel, inicia sesión como `lizandro.reyes` y confirma **En vivo**. 📸 Captura (evidencia #01).
- [ ] Recarga la página estando en `/usuarios`: debe seguir funcionando (rutas SPA).

**Problemas comunes**
- Login dice "No se pudo conectar con el servidor" → `VITE_API_URL` mal escrita (requiere redesplegar Vercel tras cambiarla) o `CORS_ORIGINS` no coincide exactamente.
- Indicador "Reconectando…" permanente → mismo problema de `CORS_ORIGINS`.
- Health con `couchbase: error` → clúster pausado o IP no permitida (Paso 1 / Paso 8).

---

## Paso 10 — Probar en producción (~10 min)

- [ ] En Postman cambia `baseUrl` a la URL de Railway y repite los logins.
- [ ] Repite las **tres demostraciones WebSocket** (Paso 6) con el dashboard de Vercel. 📸 Estas son las capturas finales recomendadas (evidencias #09–11).
- [ ] Opcional: pruebas automáticas contra producción:
  ```bash
  cd backend
  API_URL=https://xxxx.up.railway.app npm run test:api
  API_URL=https://xxxx.up.railway.app npm run test:ws
  ```
  (En PowerShell: `$env:API_URL="https://xxxx.up.railway.app"; npm run test:api`)

---

## Paso 11 — Tomar todas las capturas de evidencia (~30 min)

Sigue la tabla de `docs/evidencias-finales/README.md` (14 evidencias) y guarda las imágenes en esa carpeta como `NN-descripcion.png`.

- [ ] 01 App pública · 02 Login (correcto y error) · 03 Dashboard · 04 Usuarios y perfil · 05 Interacciones · 06 Calidad de datos
- [ ] 07 API REST en Postman · 08 Seguridad (401 y 403)
- [ ] 09–11 Pruebas POST / PUT / DELETE (pantalla dividida)
- [ ] 12 Backend desplegado (health) · 13 Cuenta docente · 14 Pruebas automáticas
- [ ] Revisa cada captura: sin tokens, sin contraseñas, sin `.env`.

---

## Paso 12 — Redactar el informe final (~2–3 h)

Base: `docs/informe/INFORME-TECNICO.md` (ya contiene los 16 apartados con lo implementado realmente).

- [ ] Completa todos los puntos marcados **[COMPLETAR]**:
  - Apartado 6: lo que planificaste en la Fase 1 y qué cambió.
  - Apartado 13: resultados de las pruebas de escritura (Paso 4 y 10).
  - Apartado 14: URLs de Vercel, Railway y GitHub.
  - Apartado 16: conclusiones con tu redacción.
- [ ] Inserta las capturas en el apartado de evidencias.
- [ ] Apartado 15 (credenciales): escribe solo el usuario `lizandro.reyes`; entrega la contraseña por el canal que indique el profesor, **no** en el repositorio.
- [ ] Revisa las referencias APA 7 y agrega las que hayas usado en Fases 1–2.
- [ ] Título: **COMMUNITY 360: Arquitectura de datos en la nube y dashboard analítico en tiempo real**.

---

## Paso 13 — Antes de entregar (checklist final)

- [ ] La URL pública abre y permite iniciar sesión con `lizandro.reyes`.
- [ ] `GET /api/health` en producción → `status: ok`.
- [ ] El dashboard muestra 1,068 usuarios, 390 activos, 207 interacciones válidas y 793 en cuarentena.
- [ ] Las tres pruebas WebSocket funcionan en producción y el conteo volvió a 207.
- [ ] El repositorio no contiene `.env` ni los CSV de `backend/data/`.
- [ ] Informe completo, con capturas y enlaces reales.
- [ ] El clúster de Couchbase está **encendido** el día de la revisión (se pausa por inactividad: revísalo ese mismo día o el anterior).

---

## Después de la evaluación

- [ ] Quita `0.0.0.0/0` de las IP permitidas de Couchbase.
- [ ] Si lo deseas, desactiva la cuenta administradora o rota su contraseña.

## Referencia rápida

| Necesito… | Comando / archivo |
|---|---|
| Arrancar backend | `cd backend && npm run dev` |
| Arrancar frontend | `cd frontend && npm run dev` |
| Probar API / WebSocket | `npm run test:api` / `npm run test:ws` (en `backend`) |
| Diagnosticar Couchbase | `npx tsx src/test-couchbase.ts` (en `backend`) |
| Lista de endpoints | `README.md` |
| Guía de evidencias | `docs/evidencias-finales/README.md` |
| Guía de despliegue | `docs/informe/DESPLIEGUE.md` |
| Material del informe | `docs/informe/INFORME-TECNICO.md` |
| Colección de Postman | `docs/postman/COMMUNITY360.postman_collection.json` |
