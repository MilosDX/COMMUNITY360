import { Router } from "express";
import { requiereAuth } from "../middleware/auth.js";
import {
    calidadDatos, metricasActividad, metricasCanales, metricasEventos, metricasIntereses,
    metricasPlataformas, metricasSentimiento, metricasTemasTipos, metricasUsuarios, resumenGeneral
} from "./metricas.service.js";

const router = Router();
router.use(requiereAuth);

const responder = (producir: () => Promise<unknown>) =>
    async (_req: unknown, res: { json: (b: unknown) => void }) => res.json({ ok: true, datos: await producir() });

router.get("/resumen", responder(resumenGeneral));          // TiDB + Couchbase
router.get("/usuarios", responder(metricasUsuarios));       // TiDB
router.get("/plataformas", responder(metricasPlataformas)); // TiDB
router.get("/intereses", responder(metricasIntereses));     // TiDB
router.get("/eventos", responder(metricasEventos));         // TiDB + Couchbase
router.get("/sentimiento", responder(metricasSentimiento)); // Couchbase
router.get("/canales", responder(metricasCanales));         // Couchbase
router.get("/actividad", responder(metricasActividad));     // Couchbase
router.get("/temas", responder(metricasTemasTipos));        // Couchbase
router.get("/calidad-datos", responder(calidadDatos));      // TiDB + Couchbase

export default router;
