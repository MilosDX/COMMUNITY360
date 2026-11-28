import type { NextFunction, Request, Response } from "express";
import { verificarToken, type CuentaAutenticada, type Rol } from "../auth/auth.service.js";
import { NoAutenticado, SinPermiso } from "../utils/errores.js";

declare module "express-serve-static-core" {
    interface Request {
        cuenta?: CuentaAutenticada;
    }
}

export function extraerBearer(cabecera: string | undefined) {
    if (!cabecera) return null;
    const [esquema, token] = cabecera.split(" ");
    if (esquema !== "Bearer" || !token) return null;
    return token.trim();
}

/** 401 si falta el token, es inválido, expiró, fue revocado o la cuenta está inactiva. */
export async function requiereAuth(req: Request, _res: Response, next: NextFunction) {
    const token = extraerBearer(req.headers.authorization);
    if (!token) throw new NoAutenticado("Se requiere el encabezado Authorization: Bearer <token>", "TOKEN_AUSENTE");
    req.cuenta = await verificarToken(token);
    next();
}

/** 403 si la cuenta autenticada no tiene alguno de los roles indicados. */
export function requiereRol(...roles: Rol[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
        if (!req.cuenta) throw new NoAutenticado();
        if (!roles.includes(req.cuenta.rol)) {
            throw new SinPermiso(`Operación permitida solo para: ${roles.join(", ")}`);
        }
        next();
    };
}

export const soloAdministrador = requiereRol("administrador");
