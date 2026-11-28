import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ErrorApp } from "../utils/errores.js";
import { log } from "../utils/logger.js";

/** Formato único de error: { ok:false, error:{ codigo, mensaje, detalles? } } */
export function noEncontrado(req: Request, res: Response) {
    res.status(404).json({
        ok: false,
        error: { codigo: "RUTA_NO_ENCONTRADA", mensaje: `No existe ${req.method} ${req.path}` }
    });
}

export function manejadorErrores(error: unknown, req: Request, res: Response, _next: NextFunction) {
    if (error instanceof ZodError) {
        res.status(400).json({
            ok: false,
            error: {
                codigo: "DATOS_INVALIDOS",
                mensaje: "La petición contiene datos inválidos",
                detalles: error.issues.map(i => ({ campo: i.path.join("."), mensaje: i.message }))
            }
        });
        return;
    }

    if (error instanceof ErrorApp) {
        if (error.estado >= 500) log.warn("Error controlado", { codigo: error.codigo, ruta: req.originalUrl.split("?")[0] });
        res.status(error.estado).json({
            ok: false,
            error: { codigo: error.codigo, mensaje: error.message, ...(error.detalles ? { detalles: error.detalles } : {}) }
        });
        return;
    }

    // JSON mal formado enviado por el cliente.
    if (error instanceof SyntaxError && "body" in error) {
        res.status(400).json({ ok: false, error: { codigo: "JSON_INVALIDO", mensaje: "El cuerpo no es JSON válido" } });
        return;
    }
    const conTipo = error as { type?: string; status?: number };
    if (conTipo?.type === "entity.too.large") {
        res.status(413).json({ ok: false, error: { codigo: "CUERPO_DEMASIADO_GRANDE", mensaje: "El cuerpo excede el límite" } });
        return;
    }

    // Error inesperado: se registra el tipo, nunca detalles internos al cliente.
    log.error("Error no controlado", {
        ruta: req.originalUrl.split("?")[0],
        metodo: req.method,
        tipo: error instanceof Error ? error.name : typeof error,
        mensaje: error instanceof Error ? error.message.slice(0, 200) : undefined
    });
    res.status(500).json({ ok: false, error: { codigo: "ERROR_INTERNO", mensaje: "Ocurrió un error interno" } });
}
