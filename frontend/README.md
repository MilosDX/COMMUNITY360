# COMMUNITY 360 — Frontend

Dashboard React 19 + TypeScript + Vite. Consulta la API REST y recibe cambios en vivo por Socket.IO.

```bash
cp .env.example .env.local   # VITE_API_URL=http://localhost:3000
npm install
npm run dev                  # http://localhost:5173
npm run build                # compilación de producción en dist/
```

Variables (tiempo de build): `VITE_API_URL` (obligatoria en producción) y `VITE_WS_URL` (opcional).
`vercel.json` y `public/_redirects` configuran las rutas SPA. No contiene credenciales: la sesión se obtiene con `POST /api/auth/login`.

Pantallas: login, dashboard, usuarios (+ perfil), interacciones (solo consulta), calidad de datos, cuenta y sesión.
Ver el [README principal](../README.md).
