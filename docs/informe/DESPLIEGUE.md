# Guía de despliegue

Backend en **Railway**, frontend en **Vercel**. Las bases permanecen en TiDB Cloud y Couchbase Capella (no se migran).
Estas acciones requieren las cuentas del alumno y no se han ejecutado todavía.

## 0. Antes de desplegar

1. Encienda el clúster de Couchbase Capella (los clústeres gratuitos se pausan por inactividad).
2. Confirme que el repositorio **no** contiene `.env`:
   ```bash
   git ls-files | grep -E "\.env($|\.)" | grep -v example   # no debe mostrar nada
   ```
3. Genere un `JWT_SECRET` nuevo para producción (no reutilice el de desarrollo):
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

## 1. Backend en Railway

1. Suba el repositorio a GitHub (privado recomendado).
2. Railway → *New Project* → *Deploy from GitHub repo* → seleccione el repositorio.
3. En el servicio: *Settings → Root Directory* = `backend`. Railway usará `backend/railway.json`
   (build `npm ci && npm run build`, start `npm start`, health check `/api/health`).
4. *Variables*: cargue las mismas claves de `backend/.env.example`:
   - `NODE_ENV=production`
   - `CORS_ORIGINS=https://<su-proyecto>.vercel.app` (se completa tras el paso 2; sin `/` final)
   - `TIDB_*`, `COUCHBASE_*`, `JWT_SECRET` (nuevo), `JWT_EXPIRES_IN=8h`
   - **No** defina `PORT`: Railway lo asigna y el servidor usa `process.env.PORT`.
   - No es necesario cargar `TEACHER_*` ni `ADMIN_*` en producción.
5. *Settings → Networking → Generate Domain*. Anote la URL `https://<backend>.up.railway.app`.
6. Verifique: `https://<backend>.up.railway.app/api/health` → `status: "ok"`.

### Acceso de red a las bases
- **TiDB Cloud Serverless** acepta conexiones públicas con TLS (configurado en el código).
- **Couchbase Capella**: *Settings → Allowed IP Addresses*. Railway no ofrece IP de salida fija en el plan gratuito, por lo que para la demostración puede ser necesario permitir `0.0.0.0/0` temporalmente (las credenciales de base de datos siguen siendo obligatorias). Documente esta decisión en el informe y retírela al terminar la evaluación.

## 2. Frontend en Vercel

1. Vercel → *Add New Project* → importe el repositorio.
2. *Root Directory* = `frontend`. Framework: Vite (build `npm run build`, salida `dist`).
3. *Environment Variables*:
   - `VITE_API_URL=https://<backend>.up.railway.app`
   - (opcional) `VITE_WS_URL` si el WebSocket usa otra URL.
4. Despliegue. `frontend/vercel.json` reescribe todas las rutas a `index.html` (rutas SPA como `/usuarios/U000001` funcionan al recargar).
5. Copie la URL final y actualice `CORS_ORIGINS` en Railway con ese dominio exacto; Railway redesplegará.

## 3. Verificación posterior

```bash
cd backend
API_URL=https://<backend>.up.railway.app npm run test:api
API_URL=https://<backend>.up.railway.app npm run test:ws
```

Abra el frontend, inicie sesión con la cuenta docente y confirme que el indicador muestra **En vivo**.

## Alternativas
- Render (Web Service, root `backend`, build `npm ci && npm run build`, start `npm start`) y Netlify para el frontend (`public/_redirects` ya incluido). En Render gratuito el servicio se suspende tras inactividad: la primera petición puede tardar ~1 min.
