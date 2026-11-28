import { emitir } from "./socket.js";
import { instantaneaCouchbase, invalidarMetricasCouchbase } from "../metricas/metricas.service.js";
import { log } from "../utils/logger.js";

/**
 * Se invoca SOLO después de que Couchbase confirmó la escritura.
 * 1. Emite el evento de la interacción (creada/actualizada/eliminada).
 * 2. Invalida únicamente la caché de métricas de Couchbase (las de TiDB no cambian).
 * 3. Recalcula esas métricas una sola vez aunque lleguen varias escrituras seguidas
 *    (agrupación de 300 ms) y difunde `metricas:actualizadas`.
 */
let temporizador: NodeJS.Timeout | null = null;
const motivos = new Set<string>();

export function notificarCambio(motivo: string) {
    invalidarMetricasCouchbase();
    motivos.add(motivo);
    if (temporizador) return;
    temporizador = setTimeout(async () => {
        temporizador = null;
        const lista = [...motivos].join(",");
        motivos.clear();
        try {
            const metricas = await instantaneaCouchbase();
            emitir("metricas:actualizadas", { motivo: lista, metricas, en: new Date().toISOString() });
        } catch (e) {
            log.error("No se pudieron recalcular las métricas tras un cambio", { tipo: e instanceof Error ? e.name : "Error" });
        }
    }, 300);
}

export { emitir };
