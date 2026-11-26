import couchbase from "couchbase";
import { env } from "../config/env.js";
import { log } from "../utils/logger.js";
import { ServicioNoDisponible } from "../utils/errores.js";

/**
 * Conexión única y perezosa a Couchbase Capella.
 * Si el clúster no está disponible al arrancar, el backend sigue en pie
 * (TiDB y autenticación funcionan) y se reintenta en la siguiente petición.
 */
let cluster: couchbase.Cluster | null = null;
let conectando: Promise<couchbase.Cluster> | null = null;
let ultimoError: string | null = null;

export const KEYSPACE = `\`${env.COUCHBASE_BUCKET}\`.\`${env.COUCHBASE_SCOPE}\``;
export const COLECCION_VALIDAS = "interacciones";
export const COLECCION_CUARENTENA = "interacciones_cuarentena";

async function conectar() {
    const c = await couchbase.connect(env.COUCHBASE_CONNECTION_STRING, {
        username: env.COUCHBASE_USERNAME,
        password: env.COUCHBASE_PASSWORD,
        configProfile: "wanDevelopment",
        timeouts: { connectTimeout: 20_000, kvTimeout: 10_000, queryTimeout: 30_000 }
    });
    await c.bucket(env.COUCHBASE_BUCKET).waitUntilReady(25_000);
    return c;
}

/**
 * Circuit breaker: el SDK puede tardar ~2 min en rendirse si el clúster está pausado.
 * - Una petición espera como máximo ESPERA_MAX_MS; el intento de conexión continúa en segundo plano.
 * - Tras un fallo, durante ENFRIAMIENTO_MS las peticiones fallan de inmediato con 503.
 */
const ESPERA_MAX_MS = 12_000;
const ENFRIAMIENTO_MS = 30_000;
let ultimoFallo = 0;
let inicioIntento = 0;

export async function obtenerCluster() {
    if (cluster) return cluster;
    if (!conectando && Date.now() - ultimoFallo < ENFRIAMIENTO_MS) {
        throw new ServicioNoDisponible("Couchbase no está disponible en este momento");
    }
    if (!conectando) {
        inicioIntento = Date.now();
        conectando = conectar()
            .then(c => {
                cluster = c;
                ultimoError = null;
                log.info("Conectado a Couchbase Capella");
                return c;
            })
            .catch(error => {
                ultimoError = error instanceof Error ? error.name : "Error";
                ultimoFallo = Date.now();
                log.error("No se pudo conectar a Couchbase", { tipo: ultimoError });
                throw new ServicioNoDisponible("Couchbase no está disponible en este momento");
            })
            .finally(() => { conectando = null; });
        conectando.catch(() => undefined); // evita rechazos no manejados si nadie espera
    }
    let espera: NodeJS.Timeout | undefined;
    const limite = new Promise<never>((_, rechazar) => {
        // La ventana de espera es una sola por intento: pasado ese tiempo, las demás peticiones fallan de inmediato.
        const restante = Math.max(0, inicioIntento + ESPERA_MAX_MS - Date.now());
        espera = setTimeout(() => rechazar(new ServicioNoDisponible("Couchbase no respondió a tiempo")), restante);
    });
    try {
        return await Promise.race([conectando, limite]);
    } finally {
        clearTimeout(espera);
    }
}

export async function coleccion(nombre: typeof COLECCION_VALIDAS | typeof COLECCION_CUARENTENA) {
    const c = await obtenerCluster();
    return c.bucket(env.COUCHBASE_BUCKET).scope(env.COUCHBASE_SCOPE).collection(nombre);
}

/** Consulta SQL++ SIEMPRE parametrizada (parámetros con nombre `$x`). */
export async function consultaN1QL<T = Record<string, unknown>>(
    sentencia: string,
    parametros: Record<string, unknown> = {}
) {
    const c = await obtenerCluster();
    try {
        const r = await c.query<T>(sentencia, {
            parameters: parametros,
            // Lecturas consistentes tras escrituras (para que el dashboard refleje el cambio).
            scanConsistency: couchbase.QueryScanConsistency.RequestPlus,
            readOnly: /^\s*SELECT/i.test(sentencia)
        });
        return r.rows;
    } catch (error) {
        if (error instanceof couchbase.TimeoutError || error instanceof couchbase.ServiceNotAvailableError) {
            throw new ServicioNoDisponible("Couchbase no respondió a tiempo");
        }
        throw error;
    }
}

export function estadoCouchbase() {
    return { conectado: cluster !== null, ultimoError };
}

export async function pingCouchbase() {
    const c = await obtenerCluster();
    const inicio = Date.now();
    await c.query("SELECT 1", { readOnly: true });
    return Date.now() - inicio;
}

export async function cerrarCouchbase() {
    if (cluster) await cluster.close();
    cluster = null;
}

export { couchbase };
