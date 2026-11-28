import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { consultar, ejecutar } from "../db/tidb.js";
import { NoAutenticado } from "../utils/errores.js";

export type Rol = "administrador" | "visualizador";
export const ROLES: readonly Rol[] = ["administrador", "visualizador"];

export interface CuentaAutenticada {
    id: number;
    usuario: string;
    correo: string;
    rol: Rol;
    jti: string;
    expira: number; // epoch en segundos
}

interface CargaJWT extends jwt.JwtPayload {
    sub: string;
    jti: string;
    rol: string;
    usuario: string;
}

export function firmarToken(cuenta: { id_cuenta: number; usuario: string; rol: string }) {
    const jti = crypto.randomUUID();
    const token = jwt.sign(
        { rol: cuenta.rol, usuario: cuenta.usuario },
        env.JWT_SECRET,
        {
            subject: String(cuenta.id_cuenta),
            jwtid: jti,
            expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
            algorithm: "HS256"
        }
    );
    const { exp } = jwt.decode(token) as jwt.JwtPayload;
    return { token, jti, expira: exp! };
}

/**
 * Verifica firma, algoritmo y expiración del JWT y después consulta TiDB:
 *  - la cuenta debe existir y seguir activa,
 *  - el rol se toma de la base (no del token), así un cambio de rol aplica de inmediato,
 *  - el identificador del token (jti) no debe estar revocado (logout).
 */
export async function verificarToken(token: string): Promise<CuentaAutenticada> {
    let carga: CargaJWT;
    try {
        carga = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }) as CargaJWT;
    } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            throw new NoAutenticado("La sesión expiró, inicie sesión nuevamente", "TOKEN_EXPIRADO");
        }
        throw new NoAutenticado("Token inválido", "TOKEN_INVALIDO");
    }

    if (!carga.sub || !/^\d+$/.test(carga.sub) || !carga.jti || !carga.exp) {
        throw new NoAutenticado("Token inválido", "TOKEN_INVALIDO");
    }

    const filas = await consultar(
        `SELECT c.id_cuenta, c.usuario, c.correo, c.rol, c.activo,
                EXISTS(SELECT 1 FROM tokens_revocados t WHERE t.jti = ?) AS revocado
           FROM cuentas_acceso c
          WHERE c.id_cuenta = ?
          LIMIT 1`,
        [carga.jti, Number(carga.sub)]
    );
    const cuenta = filas[0];

    if (!cuenta || !cuenta.activo) {
        throw new NoAutenticado("La cuenta no existe o está desactivada", "CUENTA_INACTIVA");
    }
    if (Number(cuenta.revocado) === 1) {
        throw new NoAutenticado("La sesión fue cerrada", "TOKEN_REVOCADO");
    }
    if (!ROLES.includes(cuenta.rol)) {
        throw new NoAutenticado("Rol de cuenta no reconocido", "ROL_INVALIDO");
    }

    return {
        id: Number(cuenta.id_cuenta),
        usuario: cuenta.usuario,
        correo: cuenta.correo,
        rol: cuenta.rol,
        jti: carga.jti,
        expira: carga.exp
    };
}

/** Revoca el token en el servidor: queda inválido para REST y WebSocket. */
export async function revocarToken(cuenta: CuentaAutenticada) {
    await ejecutar(
        `INSERT IGNORE INTO tokens_revocados (jti, id_cuenta, expira)
         VALUES (?, ?, FROM_UNIXTIME(?))`,
        [cuenta.jti, cuenta.id, cuenta.expira]
    );
    // Limpieza: los tokens ya expirados no necesitan permanecer en la lista.
    await ejecutar("DELETE FROM tokens_revocados WHERE expira < UTC_TIMESTAMP() - INTERVAL 1 DAY");
}
