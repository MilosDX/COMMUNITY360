import { Router } from "express";
import { requiereAuth, soloAdministrador } from "../middleware/auth.js";
import { NoEncontrado } from "../utils/errores.js";
import { log } from "../utils/logger.js";
import { esquemaPaginacion } from "../utils/validacion.js";
import { emitir, notificarCambio } from "../realtime/notificador.js";
import {
    CANALES, DISPOSITIVOS, TEMAS, TIPOS,
    esquemaActualizar, esquemaCrear, esquemaId, esquemaListar
} from "./interacciones.schema.js";
import {
    actualizarInteraccion, crearInteraccion, eliminarInteraccion,
    listarCuarentena, listarInteracciones, obtenerInteraccion
} from "./interacciones.service.js";

const router = Router();
router.use(requiereAuth);

/** GET /api/interacciones?pagina=&limite=&q=&canal=&tipo=&tema=&id_usuario=&origen=&desde=&hasta=&orden= */
router.get("/", async (req, res) => {
    const r = await listarInteracciones(esquemaListar.parse(req.query));
    res.json({ ok: true, ...r });
});

/** GET /api/interacciones/catalogos — valores permitidos (para filtros y para Postman). */
router.get("/catalogos", (_req, res) => {
    res.json({ ok: true, datos: { canales: CANALES, tipos: TIPOS, temas: TEMAS, dispositivos: DISPOSITIVOS } });
});

/** GET /api/interacciones/cuarentena — SOLO administrador, campos mínimos (sin texto ni ubicación). */
router.get("/cuarentena", soloAdministrador, async (req, res) => {
    const { pagina, limite } = esquemaPaginacion.parse(req.query);
    res.json({ ok: true, ...(await listarCuarentena(pagina, limite)) });
});

/** GET /api/interacciones/:id */
router.get("/:id", async (req, res) => {
    const id = esquemaId.parse(req.params.id);
    const r = await obtenerInteraccion(id);
    if (!r) throw new NoEncontrado(`No existe la interacción ${id}`);
    res.json({ ok: true, datos: r.doc });
});

/** POST /api/interacciones — SOLO administrador (desde Postman). */
router.post("/", soloAdministrador, async (req, res) => {
    const datos = esquemaCrear.parse(req.body ?? {});
    const { doc, ubicacionRetirada } = await crearInteraccion(datos, req.cuenta!);

    // La escritura ya fue confirmada por Couchbase: ahora sí se notifica.
    emitir("interaccion:creada", { interaccion: doc, por: req.cuenta!.usuario, en: new Date().toISOString() });
    notificarCambio("interaccion:creada");
    log.info("Interacción creada", { id: doc.id_interaccion, cuenta: req.cuenta!.id });

    res.status(201)
        .location(`/api/interacciones/${encodeURIComponent(doc.id_interaccion)}`)
        .json({
            ok: true,
            mensaje: "Interacción creada",
            datos: doc,
            ...(ubicacionRetirada ? { aviso: "El usuario no otorgó consentimiento geográfico: se retiró la ubicación" } : {})
        });
});

/** PUT /api/interacciones/:id — SOLO administrador; actualización parcial validada. */
router.put("/:id", soloAdministrador, async (req, res) => {
    const id = esquemaId.parse(req.params.id);
    const cambios = esquemaActualizar.parse(req.body ?? {});
    const { doc, ubicacionRetirada } = await actualizarInteraccion(id, cambios, req.cuenta!);

    emitir("interaccion:actualizada", {
        interaccion: doc, campos: Object.keys(cambios), por: req.cuenta!.usuario, en: new Date().toISOString()
    });
    notificarCambio("interaccion:actualizada");
    log.info("Interacción actualizada", { id, cuenta: req.cuenta!.id, campos: Object.keys(cambios).join(",") });

    res.json({
        ok: true,
        mensaje: "Interacción actualizada",
        datos: doc,
        ...(ubicacionRetirada ? { aviso: "El usuario no otorgó consentimiento geográfico: se retiró la ubicación" } : {})
    });
});

/** DELETE /api/interacciones/:id — SOLO administrador; solo documentos creados por la API. */
router.delete("/:id", soloAdministrador, async (req, res) => {
    const id = esquemaId.parse(req.params.id);
    const eliminado = await eliminarInteraccion(id);

    emitir("interaccion:eliminada", {
        id_interaccion: id, interaccion: eliminado, por: req.cuenta!.usuario, en: new Date().toISOString()
    });
    notificarCambio("interaccion:eliminada");
    log.info("Interacción eliminada", { id, cuenta: req.cuenta!.id });

    res.json({ ok: true, mensaje: "Interacción eliminada", datos: { id_interaccion: id } });
});

export default router;
