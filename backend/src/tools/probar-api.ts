/**
 * Pruebas HTTP de extremo a extremo contra un backend en ejecución.
 * Lee las credenciales de .env y NUNCA imprime contraseñas ni tokens.
 *
 * Uso:  npm run dev   (en otra terminal)
 *       npm run test:api            → http://localhost:3000
 *       API_URL=https://... npm run test:api
 *
 * Las pruebas de escritura (POST/PUT/DELETE) solo corren si existe ADMIN_PASSWORD
 * y trabajan exclusivamente con un documento de prueba que se elimina al final.
 */
import "dotenv/config";

const API = (process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, "");
let fallos = 0;
let total = 0;

async function http(metodo: string, ruta: string, opciones: { token?: string; cuerpo?: unknown } = {}) {
    const r = await fetch(`${API}${ruta}`, {
        method: metodo,
        headers: {
            ...(opciones.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {})
        },
        body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined
    });
    const json = await r.json().catch(() => ({}));
    return { estado: r.status, json: json as Record<string, any> };
}

function verificar(nombre: string, esperado: number | number[], obtenido: number, extra = "") {
    total++;
    const ok = Array.isArray(esperado) ? esperado.includes(obtenido) : obtenido === esperado;
    if (!ok) fallos++;
    console.log(`${ok ? "✅" : "❌"} ${nombre} → HTTP ${obtenido}${ok ? "" : ` (esperado ${esperado})`}${extra ? `  ${extra}` : ""}`);
    return ok;
}

async function login(usuario?: string, password?: string) {
    return http("POST", "/api/auth/login", { cuerpo: { usuario, password } });
}

async function main() {
    console.log(`API: ${API}\n`);
    const docente = process.env.TEACHER_USERNAME;
    const passDocente = process.env.TEACHER_PASSWORD;
    if (!docente || !passDocente) throw new Error("Faltan TEACHER_USERNAME/TEACHER_PASSWORD en .env");

    console.log("── Fase 3: autenticación y roles");
    const health = await http("GET", "/api/health");
    verificar("Health check", [200, 503], health.estado, `tidb=${health.json.bases?.tidb?.estado} couchbase=${health.json.bases?.couchbase?.estado}`);

    const ok = await login(docente, passDocente);
    verificar("1. Login correcto (visualizador)", 200, ok.estado, `rol=${ok.json.usuario?.rol}`);
    const tokenVis = ok.json.token as string;

    const okCorreo = process.env.TEACHER_EMAIL ? await login(process.env.TEACHER_EMAIL, passDocente) : null;
    if (okCorreo) verificar("   Login con correo", 200, okCorreo.estado);

    verificar("2. Login incorrecto", 401, (await login(docente, "contraseña-incorrecta")).estado);
    verificar("   Login sin campos", 400, (await login()).estado);
    verificar("3. Ruta protegida sin token", 401, (await http("GET", "/api/auth/me")).estado);
    verificar("   Ruta protegida con token inválido", 401, (await http("GET", "/api/auth/me", { token: "abc.def.ghi" })).estado);
    const me = await http("GET", "/api/auth/me", { token: tokenVis });
    verificar("4. Ruta protegida con token válido", 200, me.estado, `usuario=${me.json.usuario?.nombre}`);
    verificar("5. Ruta administrativa con visualizador", 403, (await http("GET", "/api/auth/admin/verificacion", { token: tokenVis })).estado);
    verificar("   POST interacción con visualizador", 403, (await http("POST", "/api/interacciones", { token: tokenVis, cuerpo: {} })).estado);
    verificar("   DELETE interacción con visualizador", 403, (await http("DELETE", "/api/interacciones/I0001825", { token: tokenVis })).estado);

    console.log("\n── Fase 4: API REST (TiDB)");
    const lista = await http("GET", "/api/usuarios?limite=5&pagina=2&orden=mensajes", { token: tokenVis });
    verificar("GET /api/usuarios (paginado)", 200, lista.estado, `total=${lista.json.paginacion?.total} filas=${lista.json.datos?.length}`);
    const sinGeo = lista.json.datos?.every((u: Record<string, unknown>) => !("latitud" in u) && !("longitud" in u));
    verificar("   La lista no expone coordenadas", 200, sinGeo ? 200 : 500);
    const filtro = await http("GET", "/api/usuarios?plataforma=Telegram&estatus=activo&limite=1", { token: tokenVis });
    verificar("GET /api/usuarios con filtros", 200, filtro.estado, `total=${filtro.json.paginacion?.total}`);
    verificar("GET /api/usuarios parámetro inválido", 400, (await http("GET", "/api/usuarios?limite=5000", { token: tokenVis })).estado);
    const perfil = await http("GET", "/api/usuarios/U000001", { token: tokenVis });
    verificar("GET /api/usuarios/:id", 200, perfil.estado, `alias=${perfil.json.datos?.alias} interacciones=${perfil.json.datos?.interacciones ? "sí" : "no disponible"}`);
    verificar("GET /api/usuarios/:id inexistente", 404, (await http("GET", "/api/usuarios/U999999", { token: tokenVis })).estado);
    verificar("GET /api/usuarios/:id formato inválido", 400, (await http("GET", "/api/usuarios/xyz", { token: tokenVis })).estado);
    const est = await http("GET", "/api/usuarios/estadisticas", { token: tokenVis });
    verificar("GET /api/usuarios/estadisticas", 200, est.estado, `total=${est.json.datos?.resumen?.total} activos=${est.json.datos?.resumen?.activos}`);
    for (const r of ["usuarios", "plataformas", "intereses"]) {
        verificar(`GET /api/metricas/${r}`, 200, (await http("GET", `/api/metricas/${r}`, { token: tokenVis })).estado);
    }

    console.log("\n── Fase 4: API REST (Couchbase)");
    const resumen = await http("GET", "/api/metricas/resumen", { token: tokenVis });
    verificar("GET /api/metricas/resumen", 200, resumen.estado, `fuentes=${JSON.stringify(resumen.json.datos?.fuentes)}`);
    const cbOk = resumen.json.datos?.fuentes?.couchbase === "ok";
    if (!cbOk) console.log("⚠️  Couchbase no disponible: se esperan HTTP 503 en las rutas que dependen de él.");
    const esperadoCB = cbOk ? 200 : 503;
    for (const r of ["sentimiento", "canales", "actividad", "temas"]) {
        verificar(`GET /api/metricas/${r}`, esperadoCB, (await http("GET", `/api/metricas/${r}`, { token: tokenVis })).estado);
    }
    // Estas dos rutas degradan: sin Couchbase devuelven 200 con la parte de TiDB y la parte de Couchbase en null.
    const ev = await http("GET", "/api/metricas/eventos", { token: tokenVis });
    verificar("GET /api/metricas/eventos", 200, ev.estado,
        `asistencias=${ev.json.datos?.usuarios?.asistencias_totales} rsvp=${ev.json.datos?.interacciones?.rsvp ?? "no disponible"}`);
    const cal = await http("GET", "/api/metricas/calidad-datos", { token: tokenVis });
    verificar("GET /api/metricas/calidad-datos", 200, cal.estado, cal.json.datos?.interacciones
        ? `validez=${cal.json.datos.interacciones.porcentaje_validez}% cuarentena=${cal.json.datos.interacciones.huerfanas_cuarentena}`
        : `usuarios=${cal.json.datos?.usuarios?.aceptados} couchbase=${cal.json.datos?.fuentes?.couchbase}`);
    verificar("   Privacidad: sin consentimiento con ubicación = 0", 200,
        cal.json.datos?.usuarios?.sin_consentimiento_con_ubicacion === 0 ? 200 : 500, `sin_consentimiento=${cal.json.datos?.usuarios?.sin_consentimiento}`);
    const inter = await http("GET", "/api/interacciones?limite=3&canal=Telegram", { token: tokenVis });
    verificar("GET /api/interacciones (filtro canal)", esperadoCB, inter.estado, `total=${inter.json.paginacion?.total}`);
    verificar("GET /api/interacciones filtro inválido", 400, (await http("GET", "/api/interacciones?canal=MySpace", { token: tokenVis })).estado);
    verificar("GET /api/interacciones/:id", esperadoCB, (await http("GET", "/api/interacciones/I0001825", { token: tokenVis })).estado);
    verificar("GET /api/interacciones/cuarentena (visualizador)", 403, (await http("GET", "/api/interacciones/cuarentena", { token: tokenVis })).estado);

    const passAdmin = process.env.ADMIN_PASSWORD;
    if (passAdmin && process.env.ADMIN_USERNAME) {
        console.log("\n── Operaciones administrativas");
        const adm = await login(process.env.ADMIN_USERNAME, passAdmin);
        if (verificar("Login administrador", 200, adm.estado, `rol=${adm.json.usuario?.rol}`)) {
            const t = adm.json.token as string;
            verificar("Ruta administrativa con administrador", 200, (await http("GET", "/api/auth/admin/verificacion", { token: t })).estado);
            verificar("POST cuerpo inválido", 400, (await http("POST", "/api/interacciones", { token: t, cuerpo: { canal: "MySpace" } })).estado);
            verificar("POST campo no permitido (longitud_texto)", 400, (await http("POST", "/api/interacciones", {
                token: t, cuerpo: { id_usuario: "U000001", canal: "Discord", tipo: "comentario", tema: "musica", texto: "x", sentimiento: 0, dispositivo: "Web", longitud_texto: 99 }
            })).estado);
            if (cbOk) {
                const base = { canal: "Discord", tipo: "comentario", tema: "musica", texto: "PRUEBA AUTOMÁTICA test:api", sentimiento: 0.5, dispositivo: "Web", etiquetas: ["prueba"] };
                verificar("POST usuario inexistente (huérfana)", 422, (await http("POST", "/api/interacciones", { token: t, cuerpo: { ...base, id_usuario: "U999999" } })).estado);
                verificar("POST id de cuarentena", [409, 422], (await http("POST", "/api/interacciones", { token: t, cuerpo: { ...base, id_usuario: "U000001", id_interaccion: (await primeraCuarentena(t)) ?? "I0000007" } })).estado);
                verificar("PUT documento original del ETL", 409, (await http("PUT", "/api/interacciones/I0001825", { token: t, cuerpo: { sentimiento: 0 } })).estado);
                verificar("DELETE documento original del ETL", 409, (await http("DELETE", "/api/interacciones/I0001825", { token: t })).estado);

                const creada = await http("POST", "/api/interacciones", { token: t, cuerpo: { ...base, id_usuario: "U000001", pais: "México", estado: "Yucatán", ciudad: "Mérida" } });
                verificar("POST crear interacción de prueba", 201, creada.estado, `id=${creada.json.datos?.id_interaccion}`);
                const id = creada.json.datos?.id_interaccion as string | undefined;
                if (id) {
                    verificar("GET interacción creada", 200, (await http("GET", `/api/interacciones/${id}`, { token: t })).estado);
                    const put = await http("PUT", `/api/interacciones/${id}`, { token: t, cuerpo: { sentimiento: -0.6, reacciones_recibidas: 7 } });
                    verificar("PUT actualizar interacción de prueba", 200, put.estado, `sentimiento=${put.json.datos?.sentimiento}`);
                    verificar("PUT sin campos", 400, (await http("PUT", `/api/interacciones/${id}`, { token: t, cuerpo: {} })).estado);
                    verificar("DELETE interacción de prueba", 200, (await http("DELETE", `/api/interacciones/${id}`, { token: t })).estado);
                    verificar("GET interacción eliminada", 404, (await http("GET", `/api/interacciones/${id}`, { token: t })).estado);
                }
                // Privacidad: buscar un usuario sin consentimiento.
                const sinCons = await usuarioSinConsentimiento(t);
                if (sinCons) {
                    const p = await http("POST", "/api/interacciones", { token: t, cuerpo: { ...base, id_usuario: sinCons, pais: "México", ciudad: "Mérida" } });
                    const retirada = p.json.datos && p.json.datos.pais === null && p.json.datos.ciudad === null;
                    verificar("POST usuario sin consentimiento retira ubicación", 201, retirada ? p.estado : -1);
                    if (p.json.datos?.id_interaccion) await http("DELETE", `/api/interacciones/${p.json.datos.id_interaccion}`, { token: t });
                }
            }
            await http("POST", "/api/auth/logout", { token: t });
        }
    } else {
        console.log("\nℹ️  Sin ADMIN_USERNAME/ADMIN_PASSWORD en .env: se omiten las pruebas de escritura.");
    }

    console.log("\n── Cierre de sesión con revocación");
    const s = await login(docente, passDocente);
    const t2 = s.json.token as string;
    verificar("Logout", 200, (await http("POST", "/api/auth/logout", { token: t2 })).estado);
    verificar("Token revocado tras logout", 401, (await http("GET", "/api/auth/me", { token: t2 })).estado);
    verificar("Ruta inexistente", 404, (await http("GET", "/api/no-existe")).estado);

    console.log(`\nResultado: ${total - fallos}/${total} verificaciones correctas`);
    if (fallos) process.exitCode = 1;
}

async function primeraCuarentena(token: string) {
    const r = await http("GET", "/api/interacciones/cuarentena?limite=1", { token });
    return r.json.datos?.[0]?.id_interaccion as string | undefined;
}

async function usuarioSinConsentimiento(token: string) {
    // La lista no expone consentimiento; se revisa el perfil de los primeros usuarios.
    const l = await http("GET", "/api/usuarios?limite=40", { token });
    for (const u of l.json.datos ?? []) {
        const p = await http("GET", `/api/usuarios/${u.id_usuario}`, { token });
        if (p.json.datos?.consentimiento_datos === "no") return u.id_usuario as string;
    }
    return undefined;
}

main().catch(e => {
    console.error("Error en las pruebas:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
});
