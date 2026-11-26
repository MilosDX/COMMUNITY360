import { env } from "./config/env.js";
import http from "node:http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./auth/auth.routes.js";
import usuariosRoutes from "./usuarios/usuarios.routes.js";
import interaccionesRoutes from "./interacciones/interacciones.routes.js";
import metricasRoutes from "./metricas/metricas.routes.js";
import { asegurarEsquemaAuxiliar, pingTiDB, pool } from "./db/tidb.js";
import { cerrarCouchbase, estadoCouchbase, obtenerCluster, pingCouchbase } from "./db/couchbase.js";
import { manejadorErrores, noEncontrado } from "./middleware/errores.js";
import { clientesConectados, iniciarSocket } from "./realtime/socket.js";
import { instantaneaCouchbase } from "./metricas/metricas.service.js";
import { log } from "./utils/logger.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1); // detrás del proxy de Railway / Render
app.use(helmet());
app.use(cors({
    origin: (origen, cb) => {
        // Sin Origin = Postman, curl o health checks; el JWT sigue siendo obligatorio en /api.
        if (!origen || env.origenesPermitidos.includes(origen)) return cb(null, true);
        cb(null, false);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600
}));
app.use(express.json({ limit: "50kb" }));

// Registro de peticiones: método, ruta, estado y duración (sin cuerpo ni cabeceras).
app.use((req, res, next) => {
    const inicio = Date.now();
    const ruta = req.originalUrl.split("?")[0];
    res.on("finish", () => {
        if (ruta === "/api/health") return;
        log.info("http", { metodo: req.method, ruta, estado: res.statusCode, ms: Date.now() - inicio });
    });
    next();
});

app.get("/", (_req, res) => {
    res.json({ ok: true, servicio: "COMMUNITY 360 API", documentacion: "/api/health" });
});

/** Health check público: estado de ambos servicios sin exponer configuración. */
app.get("/api/health", async (_req, res) => {
    // Cada comprobación tiene un límite de 3 s para que el health check responda rápido.
    const conLimite = <T,>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error("timeout")), 3000).unref())]);
    const [tidb, couch] = await Promise.allSettled([conLimite(pingTiDB()), conLimite(pingCouchbase())]);
    const estado = {
        tidb: tidb.status === "fulfilled" ? { estado: "ok", latencia_ms: tidb.value } : { estado: "error" },
        couchbase: couch.status === "fulfilled" ? { estado: "ok", latencia_ms: couch.value } : { estado: "error", ...estadoCouchbase() }
    };
    const sano = tidb.status === "fulfilled" && couch.status === "fulfilled";
    res.status(tidb.status === "fulfilled" ? 200 : 503).json({
        ok: sano,
        status: sano ? "ok" : "degradado",
        servicio: "COMMUNITY 360 API",
        entorno: env.NODE_ENV,
        bases: estado,
        websocket: { clientes: clientesConectados() },
        timestamp: new Date().toISOString()
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/interacciones", interaccionesRoutes);
app.use("/api/metricas", metricasRoutes);

app.use(noEncontrado);
app.use(manejadorErrores);

const servidor = http.createServer(app);
iniciarSocket(servidor, instantaneaCouchbase);

async function arrancar() {
    await asegurarEsquemaAuxiliar();
    servidor.listen(env.PORT, () => {
        log.info("Servidor iniciado", { puerto: env.PORT, entorno: env.NODE_ENV, origenes: env.origenesPermitidos.length });
    });
    // Conexión anticipada a Couchbase; si falla se reintenta en la siguiente petición.
    obtenerCluster().catch(() => undefined);
}

arrancar().catch(e => {
    log.error("No se pudo iniciar el servidor", { tipo: e instanceof Error ? e.name : "Error", mensaje: e instanceof Error ? e.message.slice(0, 200) : undefined });
    process.exit(1);
});

async function apagar(senal: string) {
    log.info("Apagando", { senal });
    servidor.close();
    await Promise.allSettled([pool.end(), cerrarCouchbase()]);
    process.exit(0);
}
process.on("SIGTERM", () => void apagar("SIGTERM"));
process.on("SIGINT", () => void apagar("SIGINT"));

export { app, servidor };
