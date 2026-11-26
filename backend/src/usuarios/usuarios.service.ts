import { consultar } from "../db/tidb.js";
import { enCache } from "../utils/cache.js";
import { metaPaginacion, patronLike } from "../utils/validacion.js";

/**
 * Columnas públicas de un perfil analítico.
 * PRIVACIDAD: latitud, longitud y zona horaria NUNCA se exponen (precisión innecesaria).
 * País/estado/ciudad solo se devuelven si el usuario otorgó consentimiento; además,
 * el ETL ya eliminó esos datos de los 171 usuarios sin consentimiento, así que
 * no existe en la base información que permita reconstruirlos.
 */
const COLUMNAS_PERFIL = `
    id_usuario, alias, fecha_ingreso, rango_edad, especie_fursona,
    interes_principal, plataforma_principal, es_artista,
    mensajes_30d, reacciones_30d, eventos_asistidos, comisiones_compradas,
    sentimiento_promedio, ultima_actividad, estatus, consentimiento_datos,
    CASE WHEN consentimiento_datos = 'si' THEN pais   ELSE NULL END AS pais,
    CASE WHEN consentimiento_datos = 'si' THEN estado ELSE NULL END AS estado,
    CASE WHEN consentimiento_datos = 'si' THEN ciudad ELSE NULL END AS ciudad`;

const COLUMNAS_LISTA = `
    id_usuario, alias, plataforma_principal, interes_principal, estatus, es_artista,
    mensajes_30d, reacciones_30d, eventos_asistidos, sentimiento_promedio, ultima_actividad`;

// Lista blanca de ordenamientos (nunca se concatena texto del cliente al SQL).
export const ORDENES = {
    alias: "alias ASC",
    mensajes: "mensajes_30d DESC, alias ASC",
    reacciones: "reacciones_30d DESC, alias ASC",
    eventos: "eventos_asistidos DESC, alias ASC",
    actividad: "ultima_actividad DESC, alias ASC",
    sentimiento: "sentimiento_promedio DESC, alias ASC"
} as const;

export interface FiltrosUsuarios {
    pagina: number;
    limite: number;
    q?: string;
    plataforma?: string;
    interes?: string;
    estatus?: string;
    artista?: boolean;
    orden: keyof typeof ORDENES;
}

export async function listarUsuarios(f: FiltrosUsuarios) {
    const condiciones: string[] = [];
    const params: unknown[] = [];

    if (f.q) {
        condiciones.push("(LOWER(alias) LIKE ? OR LOWER(id_usuario) LIKE ?)");
        params.push(patronLike(f.q), patronLike(f.q));
    }
    if (f.plataforma) { condiciones.push("plataforma_principal = ?"); params.push(f.plataforma); }
    if (f.interes) { condiciones.push("interes_principal = ?"); params.push(f.interes); }
    if (f.estatus) { condiciones.push("estatus = ?"); params.push(f.estatus); }
    if (f.artista !== undefined) { condiciones.push("es_artista = ?"); params.push(f.artista ? 1 : 0); }

    const where = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";
    const offset = (f.pagina - 1) * f.limite;

    const [datos, total] = await Promise.all([
        consultar(
            `SELECT ${COLUMNAS_LISTA} FROM usuarios ${where}
             ORDER BY ${ORDENES[f.orden]} LIMIT ? OFFSET ?`,
            [...params, f.limite, offset]
        ),
        consultar(`SELECT COUNT(*) AS total FROM usuarios ${where}`, params)
    ]);

    return {
        datos: datos.map(normalizarUsuario),
        paginacion: metaPaginacion(f.pagina, f.limite, Number(total[0].total))
    };
}

export async function obtenerUsuario(id: string) {
    const filas = await consultar(`SELECT ${COLUMNAS_PERFIL} FROM usuarios WHERE id_usuario = ? LIMIT 1`, [id]);
    return filas[0] ? normalizarUsuario(filas[0]) : null;
}

/** Consentimiento geográfico de un usuario (o null si no existe). */
export async function consentimientoUsuario(id: string): Promise<"si" | "no" | null> {
    const filas = await consultar("SELECT consentimiento_datos FROM usuarios WHERE id_usuario = ? LIMIT 1", [id]);
    return filas[0] ? (filas[0].consentimiento_datos as "si" | "no") : null;
}

/** Valores distintos para poblar los filtros del frontend. */
export function valoresFiltro() {
    return enCache("tidb:filtros", 10 * 60_000, async () => {
        const [plataformas, intereses, estatus] = await Promise.all([
            consultar("SELECT DISTINCT plataforma_principal AS v FROM usuarios ORDER BY v"),
            consultar("SELECT DISTINCT interes_principal AS v FROM usuarios ORDER BY v"),
            consultar("SELECT DISTINCT estatus AS v FROM usuarios ORDER BY v")
        ]);
        return {
            plataformas: plataformas.map(r => r.v as string),
            intereses: intereses.map(r => r.v as string),
            estatus: estatus.map(r => r.v as string)
        };
    });
}

/** Percentiles del usuario respecto a la comunidad (para el perfil analítico). */
export async function percentilesUsuario(id: string) {
    const filas = await consultar(
        `SELECT
            (SELECT COUNT(*) FROM usuarios WHERE mensajes_30d   < u.mensajes_30d)   / (SELECT COUNT(*) FROM usuarios) AS p_mensajes,
            (SELECT COUNT(*) FROM usuarios WHERE reacciones_30d < u.reacciones_30d) / (SELECT COUNT(*) FROM usuarios) AS p_reacciones,
            (SELECT COUNT(*) FROM usuarios WHERE eventos_asistidos < u.eventos_asistidos) / (SELECT COUNT(*) FROM usuarios) AS p_eventos
           FROM usuarios u WHERE u.id_usuario = ?`,
        [id]
    );
    const f = filas[0];
    if (!f) return null;
    const pct = (v: unknown) => Math.round(Number(v) * 100);
    return { mensajes: pct(f.p_mensajes), reacciones: pct(f.p_reacciones), eventos: pct(f.p_eventos) };
}

function normalizarUsuario(f: Record<string, unknown>) {
    return {
        ...f,
        es_artista: f.es_artista === undefined ? undefined : Boolean(f.es_artista),
        sentimiento_promedio: f.sentimiento_promedio === undefined ? undefined : Number(f.sentimiento_promedio)
    };
}
