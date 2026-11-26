/**
 * Verificación automática de WebSockets (Socket.IO) contra un backend en ejecución.
 * No imprime contraseñas ni tokens.
 *
 *  1. Conexión sin token → rechazada.
 *  2. Conexión con token inválido → rechazada.
 *  3. Conexión con JWT válido → recibe `conexion:establecida`.
 *  4. Comunicación bidireccional: `latencia:ping` con acuse.
 *  5. (Con ADMIN_PASSWORD y Couchbase disponible) POST/PUT/DELETE desde HTTP y
 *     recepción de `interaccion:*` y `metricas:actualizadas`.
 *  6. Logout → el servidor cierra el socket (`sesion:finalizada`).
 */
import "dotenv/config";
import { io, type Socket } from "socket.io-client";

const API = (process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, "");
let fallos = 0;
let total = 0;

function ok(nombre: string, condicion: boolean, extra = "") {
    total++;
    if (!condicion) fallos++;
    console.log(`${condicion ? "✅" : "❌"} ${nombre}${extra ? `  ${extra}` : ""}`);
}

async function login(usuario: string, password: string) {
    const r = await fetch(`${API}/api/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuario, password })
    });
    const j = await r.json() as { token?: string };
    if (!j.token) throw new Error(`Login fallido para ${usuario} (HTTP ${r.status})`);
    return j.token;
}

function conectar(token?: string) {
    return io(API, { auth: token ? { token } : {}, transports: ["websocket"], reconnection: false, timeout: 10_000 });
}

function esperar<T = unknown>(s: Socket, evento: string, ms = 15_000): Promise<T> {
    return new Promise((resolver, rechazar) => {
        const t = setTimeout(() => rechazar(new Error(`Tiempo agotado esperando ${evento}`)), ms);
        s.once(evento, (d: T) => { clearTimeout(t); resolver(d); });
    });
}

async function api(metodo: string, ruta: string, token: string, cuerpo?: unknown) {
    const r = await fetch(`${API}${ruta}`, {
        method: metodo,
        headers: { Authorization: `Bearer ${token}`, ...(cuerpo ? { "Content-Type": "application/json" } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    return { estado: r.status, json: await r.json() as Record<string, any> };
}

async function main() {
    console.log(`WebSocket: ${API}\n`);

    const sinToken = conectar();
    const e1 = await esperar<Error & { data?: { codigo?: string } }>(sinToken, "connect_error");
    ok("1. Conexión sin token rechazada", true, `codigo=${e1.data?.codigo}`);
    sinToken.close();

    const malo = conectar("token.invalido.x");
    const e2 = await esperar<Error & { data?: { codigo?: string } }>(malo, "connect_error");
    ok("2. Conexión con token inválido rechazada", e2.data?.codigo === "TOKEN_INVALIDO", `codigo=${e2.data?.codigo}`);
    malo.close();

    const token = await login(process.env.TEACHER_USERNAME!, process.env.TEACHER_PASSWORD!);
    const s = conectar(token);
    const bienvenida = await esperar<{ usuario: string; rol: string }>(s, "conexion:establecida");
    ok("3. Conexión con JWT válido (visualizador)", s.connected, `usuario=${bienvenida.usuario} rol=${bienvenida.rol}`);

    const enviado = Date.now();
    const eco = await s.timeout(5000).emitWithAck("latencia:ping", enviado) as { enviado: number; servidor: number };
    ok("4. Mensaje cliente→servidor con acuse (bidireccional)", eco.enviado === enviado, `latencia=${Date.now() - enviado} ms`);

    const health = await (await fetch(`${API}/api/health`)).json() as { bases?: { couchbase?: { estado?: string } } };
    const cbOk = health.bases?.couchbase?.estado === "ok";

    if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD && cbOk) {
        const tAdmin = await login(process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD);
        const cuerpo = {
            id_usuario: "U000001", canal: "Discord", tipo: "comentario", tema: "videojuegos",
            texto: "PRUEBA AUTOMÁTICA test:ws", sentimiento: 0.4, dispositivo: "Web", etiquetas: ["prueba"]
        };

        const pCreada = esperar<{ interaccion: { id_interaccion: string } }>(s, "interaccion:creada");
        const pMetricas = esperar<{ metricas: { resumen: { validas: number } } }>(s, "metricas:actualizadas");
        const c = await api("POST", "/api/interacciones", tAdmin, cuerpo);
        const creada = await pCreada;
        const m1 = await pMetricas;
        const id = c.json.datos?.id_interaccion as string;
        ok("5a. POST → evento interaccion:creada", creada.interaccion.id_interaccion === id, `id=${id}`);
        ok("    POST → metricas:actualizadas", typeof m1.metricas.resumen.validas === "number", `validas=${m1.metricas.resumen.validas}`);

        const pAct = esperar<{ campos: string[]; interaccion: { sentimiento: number } }>(s, "interaccion:actualizada");
        const pM2 = esperar(s, "metricas:actualizadas");
        await api("PUT", `/api/interacciones/${id}`, tAdmin, { sentimiento: -0.7 });
        const act = await pAct; await pM2;
        ok("5b. PUT → evento interaccion:actualizada", act.interaccion.sentimiento === -0.7, `campos=${act.campos.join(",")}`);

        const pEl = esperar<{ id_interaccion: string }>(s, "interaccion:eliminada");
        const pM3 = esperar<{ metricas: { resumen: { validas: number } } }>(s, "metricas:actualizadas");
        await api("DELETE", `/api/interacciones/${id}`, tAdmin);
        const el = await pEl; const m3 = await pM3;
        ok("5c. DELETE → evento interaccion:eliminada", el.id_interaccion === id, `validas=${m3.metricas.resumen.validas}`);

        // Una operación fallida NO debe emitir eventos.
        let emitido = false;
        const marcar = () => { emitido = true; };
        s.on("interaccion:creada", marcar);
        await api("POST", "/api/interacciones", tAdmin, { ...cuerpo, id_usuario: "U999999" });
        await new Promise(r => setTimeout(r, 1500));
        s.off("interaccion:creada", marcar);
        ok("5d. Operación fallida (422) no emite eventos", !emitido);
        await api("POST", "/api/auth/logout", tAdmin);
    } else {
        console.log("ℹ️  Se omiten las pruebas de escritura (requieren ADMIN_PASSWORD en .env y Couchbase disponible).");
    }

    const pFin = esperar<{ motivo: string }>(s, "sesion:finalizada");
    const pDesc = esperar(s, "disconnect");
    await api("POST", "/api/auth/logout", token);
    const fin = await pFin; await pDesc;
    ok("6. Logout cierra el WebSocket desde el servidor", !s.connected, `motivo=${fin.motivo}`);

    const reintento = conectar(token);
    const e3 = await esperar<Error & { data?: { codigo?: string } }>(reintento, "connect_error");
    ok("7. Token revocado no puede reconectar", e3.data?.codigo === "TOKEN_REVOCADO", `codigo=${e3.data?.codigo}`);
    reintento.close();

    console.log(`\nResultado: ${total - fallos}/${total} verificaciones correctas`);
    if (fallos) process.exitCode = 1;
    process.exit();
}

main().catch(e => {
    console.error("Error en las pruebas:", e instanceof Error ? e.message : e);
    process.exit(1);
});
