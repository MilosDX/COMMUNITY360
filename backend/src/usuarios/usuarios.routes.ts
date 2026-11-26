import { Router } from "express";
import { z } from "zod";
import { requiereAuth } from "../middleware/auth.js";
import { esquemaPaginacion, ID_USUARIO } from "../utils/validacion.js";
import { NoEncontrado } from "../utils/errores.js";
import { log } from "../utils/logger.js";
import { listarUsuarios, obtenerUsuario, ORDENES, percentilesUsuario, valoresFiltro } from "./usuarios.service.js";
import { metricasUsuarios, resumenUsuarios } from "../metricas/metricas.service.js";
import { resumenPorUsuario } from "../interacciones/interacciones.service.js";

const router = Router();
router.use(requiereAuth); // visualizador y administrador pueden consultar

const esquemaListar = esquemaPaginacion.extend({
    q: z.string().trim().min(1).max(100).optional(),
    plataforma: z.string().trim().max(50).optional(),
    interes: z.string().trim().max(150).optional(),
    estatus: z.enum(["activo", "en_riesgo", "inactivo"]).optional(),
    artista: z.enum(["true", "false"]).transform(v => v === "true").optional(),
    orden: z.enum(Object.keys(ORDENES) as [keyof typeof ORDENES]).default("alias")
});

/** GET /api/usuarios?pagina=&limite=&q=&plataforma=&interes=&estatus=&artista=&orden= */
router.get("/", async (req, res) => {
    const filtros = esquemaListar.parse(req.query);
    const r = await listarUsuarios(filtros);
    res.json({ ok: true, ...r });
});

/** GET /api/usuarios/estadisticas — resumen y distribuciones de la tabla usuarios. */
router.get("/estadisticas", async (_req, res) => {
    const [resumen, distribuciones] = await Promise.all([resumenUsuarios(), metricasUsuarios()]);
    res.json({ ok: true, datos: { resumen, ...distribuciones } });
});

/** GET /api/usuarios/filtros — valores válidos para los filtros. */
router.get("/filtros", async (_req, res) => {
    res.json({ ok: true, datos: await valoresFiltro() });
});

/** GET /api/usuarios/:id — perfil analítico (+ resumen de sus interacciones en Couchbase). */
router.get("/:id", async (req, res) => {
    const id = z.string().regex(ID_USUARIO, "Formato esperado: U000123").parse(req.params.id);
    const usuario = await obtenerUsuario(id);
    if (!usuario) throw new NoEncontrado(`No existe el usuario ${id}`);

    const [percentiles, interacciones] = await Promise.all([
        percentilesUsuario(id),
        resumenPorUsuario(id).catch(e => {
            log.warn("Perfil sin datos de Couchbase", { tipo: e instanceof Error ? e.name : "Error" });
            return null; // el perfil sigue disponible aunque Couchbase no responda
        })
    ]);
    res.json({ ok: true, datos: { ...usuario, percentiles, interacciones } });
});

export default router;
