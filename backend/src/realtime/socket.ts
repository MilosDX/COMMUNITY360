import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { env } from "../config/env.js";
import { verificarToken, type CuentaAutenticada } from "../auth/auth.service.js";
import { ErrorApp } from "../utils/errores.js";
import { log } from "../utils/logger.js";

/** Eventos servidor → cliente. */
export interface EventosServidor {
    "conexion:establecida": (d: { socket_id: string; usuario: string; rol: string; servidor: string; sesion_expira: string }) => void;
    "interaccion:creada": (d: { interaccion: unknown; por: string; en: string }) => void;
    "interaccion:actualizada": (d: { interaccion: unknown; campos: string[]; por: string; en: string }) => void;
    "interaccion:eliminada": (d: { id_interaccion: string; interaccion: unknown; por: string; en: string }) => void;
    "metricas:actualizadas": (d: { motivo: string; metricas: unknown; en: string }) => void;
    "sesion:finalizada": (d: { motivo: string }) => void;
}

/** Eventos cliente → servidor (comunicación bidireccional). */
export interface EventosCliente {
    "metricas:solicitar": (ack: (r: { ok: boolean; metricas?: unknown; error?: string }) => void) => void;
    "latencia:ping": (enviado: number, ack: (r: { enviado: number; servidor: number }) => void) => void;
}

interface DatosSocket { cuenta: CuentaAutenticada; token: string }

type SocketApp = Socket<EventosCliente, EventosServidor, Record<string, never>, DatosSocket>;

let io: Server<EventosCliente, EventosServidor, Record<string, never>, DatosSocket> | null = null;
const SALA_DASHBOARD = "dashboard";

export function iniciarSocket(servidor: HttpServer, solicitarMetricas: () => Promise<unknown>) {
    io = new Server(servidor, {
        cors: { origin: env.origenesPermitidos, methods: ["GET", "POST"] },
        // También se valida el origen para el transporte websocket (que no aplica CORS).
        // Clientes sin Origin (Postman, scripts de prueba) siguen necesitando un JWT válido.
        allowRequest: (req, cb) => {
            const origen = req.headers.origin;
            cb(null, !origen || env.origenesPermitidos.includes(origen));
        },
        pingInterval: 25_000,
        pingTimeout: 20_000,
        connectionStateRecovery: { maxDisconnectionDuration: 2 * 60_000, skipMiddlewares: false }
    });

    // Autenticación del handshake con el mismo JWT de la API REST.
    io.use(async (socket, next) => {
        const token = typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : null;
        if (!token) return next(conDatos(new Error("Token requerido"), "TOKEN_AUSENTE"));
        try {
            socket.data.cuenta = await verificarToken(token);
            socket.data.token = token;
            next();
        } catch (e) {
            const codigo = e instanceof ErrorApp ? e.codigo : "ERROR_AUTENTICACION";
            next(conDatos(new Error(e instanceof Error ? e.message : "No autorizado"), codigo));
        }
    });

    io.on("connection", (socket: SocketApp) => {
        const { cuenta } = socket.data;
        socket.join(SALA_DASHBOARD);
        socket.join(`jti:${cuenta.jti}`);

        // Desconectar exactamente cuando expira el JWT.
        const msRestantes = cuenta.expira * 1000 - Date.now();
        const temporizador = setTimeout(() => {
            socket.emit("sesion:finalizada", { motivo: "TOKEN_EXPIRADO" });
            socket.disconnect(true);
        }, Math.max(0, Math.min(msRestantes, 2 ** 31 - 1)));

        socket.emit("conexion:establecida", {
            socket_id: socket.id,
            usuario: cuenta.usuario,
            rol: cuenta.rol,
            servidor: new Date().toISOString(),
            sesion_expira: new Date(cuenta.expira * 1000).toISOString()
        });
        log.info("WebSocket conectado", { cuenta: cuenta.id, clientes: io?.engine.clientsCount });

        socket.on("metricas:solicitar", async ack => {
            if (typeof ack !== "function") return;
            try { ack({ ok: true, metricas: await solicitarMetricas() }); }
            catch { ack({ ok: false, error: "No fue posible obtener las métricas" }); }
        });

        socket.on("latencia:ping", (enviado, ack) => {
            if (typeof ack === "function") ack({ enviado: Number(enviado) || 0, servidor: Date.now() });
        });

        socket.on("disconnect", motivo => {
            clearTimeout(temporizador);
            log.info("WebSocket desconectado", { cuenta: cuenta.id, motivo });
        });
    });

    // Revalidación periódica: si la cuenta se desactiva o el token se revoca, se cierra el socket.
    const revalidar = setInterval(async () => {
        if (!io) return;
        for (const [, s] of io.of("/").sockets) {
            try { await verificarToken(s.data.token); }
            catch (e) {
                if (e instanceof ErrorApp && e.estado === 401) {
                    s.emit("sesion:finalizada", { motivo: e.codigo });
                    s.disconnect(true);
                }
            }
        }
    }, 2 * 60_000);
    revalidar.unref();

    return io;
}

function conDatos(error: Error, codigo: string) {
    return Object.assign(error, { data: { codigo } });
}

/** Emite a todos los dashboards conectados. */
export function emitir<E extends keyof EventosServidor>(evento: E, ...datos: Parameters<EventosServidor[E]>) {
    io?.to(SALA_DASHBOARD).emit(evento, ...datos);
}

/** Cierra los sockets asociados a un token revocado (logout). */
export function desconectarSesion(jti: string) {
    if (!io) return;
    io.to(`jti:${jti}`).emit("sesion:finalizada", { motivo: "LOGOUT" });
    io.in(`jti:${jti}`).disconnectSockets(true);
}

export function clientesConectados() {
    return io?.engine.clientsCount ?? 0;
}
