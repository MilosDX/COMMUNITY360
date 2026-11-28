import crypto from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { consultar, ejecutar } from "../db/tidb.js";
import { requiereAuth, soloAdministrador } from "../middleware/auth.js";
import { NoAutenticado } from "../utils/errores.js";
import { log } from "../utils/logger.js";
import { firmarToken, revocarToken } from "./auth.service.js";
import { desconectarSesion } from "../realtime/socket.js";

const router = Router();

// Hash ficticio para igualar el tiempo de respuesta cuando el usuario no existe.
const HASH_FICTICIO = bcrypt.hashSync(crypto.randomUUID(), 10);

// Mitiga ataques de fuerza bruta: 10 intentos por IP cada 15 minutos.
const limiteLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { ok: false, error: { codigo: "DEMASIADOS_INTENTOS", mensaje: "Demasiados intentos. Espere unos minutos." } }
});

const esquemaLogin = z.object({
    usuario: z.string().trim().min(1, "Usuario o correo obligatorio").max(150),
    password: z.string().min(1, "Contraseña obligatoria").max(200)
});

/** POST /api/auth/login — acepta usuario o correo. */
router.post("/login", limiteLogin, async (req, res) => {
    const { usuario, password } = esquemaLogin.parse(req.body ?? {});

    const filas = await consultar(
        `SELECT id_cuenta, usuario, correo, password_hash, rol, activo
           FROM cuentas_acceso
          WHERE usuario = ? OR correo = ?
          LIMIT 1`,
        [usuario, usuario]
    );
    const cuenta = filas[0];

    const valida = await bcrypt.compare(password, cuenta?.password_hash ?? HASH_FICTICIO);
    if (!cuenta || !cuenta.activo || !valida) {
        log.warn("Inicio de sesión fallido", { ip: req.ip });
        throw new NoAutenticado("Credenciales incorrectas", "CREDENCIALES_INCORRECTAS");
    }

    const { token, expira } = firmarToken(cuenta as { id_cuenta: number; usuario: string; rol: string });
    await ejecutar("UPDATE cuentas_acceso SET ultimo_acceso = NOW() WHERE id_cuenta = ?", [cuenta.id_cuenta]);
    log.info("Inicio de sesión", { cuenta: cuenta.id_cuenta, rol: cuenta.rol });

    // Se conservan los campos de la versión anterior (mensaje, token, tipo, usuario).
    res.json({
        ok: true,
        mensaje: "Inicio de sesión exitoso",
        token,
        tipo: "Bearer",
        expira_en: new Date(expira * 1000).toISOString(),
        usuario: {
            id: Number(cuenta.id_cuenta),
            nombre: cuenta.usuario,
            correo: cuenta.correo,
            rol: cuenta.rol
        }
    });
});

/** GET /api/auth/me — datos actuales de la cuenta (rol leído de TiDB). */
router.get("/me", requiereAuth, async (req, res) => {
    const c = req.cuenta!;
    const filas = await consultar(
        "SELECT fecha_creacion, ultimo_acceso FROM cuentas_acceso WHERE id_cuenta = ?",
        [c.id]
    );
    res.json({
        ok: true,
        usuario: {
            id: c.id,
            nombre: c.usuario,
            correo: c.correo,
            rol: c.rol,
            fecha_creacion: filas[0]?.fecha_creacion ?? null,
            ultimo_acceso: filas[0]?.ultimo_acceso ?? null
        },
        sesion: { expira_en: new Date(c.expira * 1000).toISOString() }
    });
});

/**
 * POST /api/auth/logout — revoca el JWT en el servidor (lista de jti revocados en TiDB)
 * y cierra los WebSockets abiertos con ese mismo token.
 */
router.post("/logout", requiereAuth, async (req, res) => {
    const c = req.cuenta!;
    await revocarToken(c);
    desconectarSesion(c.jti);
    log.info("Cierre de sesión", { cuenta: c.id });
    res.json({ ok: true, mensaje: "Sesión cerrada y token revocado" });
});

/** GET /api/auth/admin/verificacion — ruta de prueba exclusiva de administradores. */
router.get("/admin/verificacion", requiereAuth, soloAdministrador, (req, res) => {
    res.json({
        ok: true,
        mensaje: "Acceso administrativo concedido",
        usuario: { nombre: req.cuenta!.usuario, rol: req.cuenta!.rol }
    });
});

export default router;
