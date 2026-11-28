import { consultar } from "../db/tidb.js";
import { consultaN1QL, KEYSPACE, COLECCION_VALIDAS, COLECCION_CUARENTENA } from "../db/couchbase.js";
import { enCache, invalidarPrefijo } from "../utils/cache.js";

/**
 * Todas las métricas se calculan con consultas agregadas sobre los datos reales.
 * Caché:
 *   "tidb:*" → 10 min (la tabla usuarios solo cambia con un nuevo ETL).
 *   "cb:*"   → 60 s y se invalida de inmediato cuando la API escribe en Couchbase.
 */
const TTL_TIDB = 10 * 60_000;
const TTL_CB = 60_000;

const COL = `${KEYSPACE}.\`${COLECCION_VALIDAS}\``;
const COL_Q = `${KEYSPACE}.\`${COLECCION_CUARENTENA}\``;

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const r2 = (v: unknown) => Math.round(n(v) * 100) / 100;
const r3 = (v: unknown) => Math.round(n(v) * 1000) / 1000;

export function invalidarMetricasCouchbase() {
    invalidarPrefijo("cb:");
}

// ───────────────────────── TiDB: usuarios ─────────────────────────

export function resumenUsuarios() {
    return enCache("tidb:resumen", TTL_TIDB, async () => {
        const [f] = await consultar(`
            SELECT COUNT(*)                                   AS total,
                   SUM(estatus = 'activo')                    AS activos,
                   SUM(estatus = 'en_riesgo')                 AS en_riesgo,
                   SUM(estatus = 'inactivo')                  AS inactivos,
                   SUM(es_artista = 1)                        AS artistas,
                   SUM(mensajes_30d)                          AS mensajes_30d,
                   SUM(reacciones_30d)                        AS reacciones_30d,
                   AVG(mensajes_30d)                          AS promedio_mensajes,
                   AVG(reacciones_30d)                        AS promedio_reacciones,
                   AVG(mensajes_30d + reacciones_30d)         AS participacion_promedio,
                   AVG(eventos_asistidos)                     AS promedio_eventos,
                   AVG(sentimiento_promedio)                  AS sentimiento_promedio,
                   SUM(consentimiento_datos = 'no')           AS sin_consentimiento,
                   MAX(ultima_actividad)                      AS ultima_actividad
              FROM usuarios`);
        const total = n(f.total);
        return {
            total,
            activos: n(f.activos),
            en_riesgo: n(f.en_riesgo),
            inactivos: n(f.inactivos),
            porcentaje_activos: total ? r2((n(f.activos) / total) * 100) : 0,
            artistas: n(f.artistas),
            mensajes_30d: n(f.mensajes_30d),
            reacciones_30d: n(f.reacciones_30d),
            promedio_mensajes: r2(f.promedio_mensajes),
            promedio_reacciones: r2(f.promedio_reacciones),
            participacion_promedio: r2(f.participacion_promedio),
            promedio_eventos: r2(f.promedio_eventos),
            sentimiento_promedio: r3(f.sentimiento_promedio),
            sin_consentimiento: n(f.sin_consentimiento),
            ultima_actividad: f.ultima_actividad
        };
    });
}

export function metricasUsuarios() {
    return enCache("tidb:usuarios", TTL_TIDB, async () => {
        const [estatus, edades, ingresos, actividad, artistas] = await Promise.all([
            consultar("SELECT estatus AS clave, COUNT(*) AS usuarios FROM usuarios GROUP BY estatus ORDER BY usuarios DESC"),
            consultar(`SELECT rango_edad AS clave, COUNT(*) AS usuarios, AVG(mensajes_30d + reacciones_30d) AS participacion
                         FROM usuarios GROUP BY rango_edad ORDER BY rango_edad`),
            consultar(`SELECT DATE_FORMAT(fecha_ingreso, '%Y-%m') AS mes, COUNT(*) AS usuarios
                         FROM usuarios GROUP BY mes ORDER BY mes`),
            consultar(`SELECT DATE_FORMAT(ultima_actividad, '%Y-%m') AS mes, COUNT(*) AS usuarios
                         FROM usuarios GROUP BY mes ORDER BY mes`),
            consultar(`SELECT es_artista, COUNT(*) AS usuarios, AVG(mensajes_30d) AS mensajes,
                              AVG(reacciones_30d) AS reacciones, AVG(comisiones_compradas) AS comisiones
                         FROM usuarios GROUP BY es_artista`)
        ]);
        return {
            por_estatus: estatus.map(e => ({ clave: e.clave, usuarios: n(e.usuarios) })),
            por_edad: edades.map(e => ({ clave: e.clave, usuarios: n(e.usuarios), participacion: r2(e.participacion) })),
            ingresos_por_mes: ingresos.map(e => ({ mes: e.mes, usuarios: n(e.usuarios) })),
            ultima_actividad_por_mes: actividad.map(e => ({ mes: e.mes, usuarios: n(e.usuarios) })),
            artistas_vs_no: artistas.map(e => ({
                artista: Boolean(e.es_artista), usuarios: n(e.usuarios),
                promedio_mensajes: r2(e.mensajes), promedio_reacciones: r2(e.reacciones), promedio_comisiones: r2(e.comisiones)
            }))
        };
    });
}

export function metricasPlataformas() {
    return enCache("tidb:plataformas", TTL_TIDB, async () => {
        const filas = await consultar(`
            SELECT plataforma_principal AS plataforma,
                   COUNT(*) AS usuarios,
                   SUM(estatus = 'activo') AS activos,
                   SUM(mensajes_30d) AS mensajes,
                   SUM(reacciones_30d) AS reacciones,
                   AVG(mensajes_30d + reacciones_30d) AS participacion_promedio,
                   AVG(sentimiento_promedio) AS sentimiento_promedio
              FROM usuarios GROUP BY plataforma_principal ORDER BY usuarios DESC`);
        return filas.map(f => ({
            plataforma: f.plataforma, usuarios: n(f.usuarios), activos: n(f.activos),
            mensajes: n(f.mensajes), reacciones: n(f.reacciones),
            participacion_promedio: r2(f.participacion_promedio), sentimiento_promedio: r3(f.sentimiento_promedio)
        }));
    });
}

export function metricasIntereses() {
    return enCache("tidb:intereses", TTL_TIDB, async () => {
        const filas = await consultar(`
            SELECT interes_principal AS interes,
                   COUNT(*) AS usuarios,
                   SUM(estatus = 'activo') AS activos,
                   AVG(mensajes_30d + reacciones_30d) AS participacion_promedio,
                   AVG(eventos_asistidos) AS promedio_eventos
              FROM usuarios GROUP BY interes_principal ORDER BY usuarios DESC`);
        return filas.map(f => ({
            interes: f.interes, usuarios: n(f.usuarios), activos: n(f.activos),
            participacion_promedio: r2(f.participacion_promedio), promedio_eventos: r2(f.promedio_eventos)
        }));
    });
}

/** Eventos: asistencia declarada (TiDB) + interacciones RSVP y del tema eventos (Couchbase). */
export async function metricasEventos() {
    const usuarios = await enCache("tidb:eventos", TTL_TIDB, async () => {
        const [dist, [tot], porInteres] = await Promise.all([
            consultar("SELECT eventos_asistidos AS eventos, COUNT(*) AS usuarios FROM usuarios GROUP BY eventos_asistidos ORDER BY eventos_asistidos"),
            consultar(`SELECT SUM(eventos_asistidos) AS asistencias, SUM(eventos_asistidos > 0) AS con_asistencia,
                              COUNT(*) AS total, MAX(eventos_asistidos) AS maximo FROM usuarios`),
            consultar(`SELECT interes_principal AS interes, SUM(eventos_asistidos) AS asistencias, AVG(eventos_asistidos) AS promedio
                         FROM usuarios GROUP BY interes_principal ORDER BY asistencias DESC`)
        ]);
        return {
            asistencias_totales: n(tot.asistencias),
            usuarios_con_asistencia: n(tot.con_asistencia),
            porcentaje_con_asistencia: n(tot.total) ? r2((n(tot.con_asistencia) / n(tot.total)) * 100) : 0,
            maximo_por_usuario: n(tot.maximo),
            distribucion: dist.map(d => ({ eventos: n(d.eventos), usuarios: n(d.usuarios) })),
            por_interes: porInteres.map(p => ({ interes: p.interes, asistencias: n(p.asistencias), promedio: r2(p.promedio) }))
        };
    });
    const interacciones = await enCache("cb:eventos", TTL_CB, async () => {
        const [f] = await consultaN1QL<Record<string, unknown>>(`
            SELECT SUM(CASE WHEN d.tipo = 'rsvp_evento' THEN 1 ELSE 0 END) AS rsvp,
                   SUM(CASE WHEN d.tema = 'eventos_convenciones' THEN 1 ELSE 0 END) AS tema_eventos,
                   COUNT(*) AS total
              FROM ${COL} d`);
        return { rsvp: n(f?.rsvp), tema_eventos: n(f?.tema_eventos), total: n(f?.total) };
    }).catch(() => null); // sin Couchbase se devuelve solo la parte de TiDB
    return { usuarios, interacciones };
}

// ───────────────────────── Couchbase: interacciones ─────────────────────────

export function resumenInteracciones() {
    return enCache("cb:resumen", TTL_CB, async () => {
        const [[v], [q]] = await Promise.all([
            consultaN1QL<Record<string, unknown>>(`
                SELECT COUNT(*) AS total,
                       SUM(CASE WHEN d.origen = 'api' THEN 1 ELSE 0 END) AS creadas_api,
                       SUM(d.reacciones_recibidas) AS reacciones,
                       AVG(d.sentimiento) AS sentimiento_promedio,
                       AVG(d.longitud_texto) AS longitud_promedio,
                       COUNT(DISTINCT d.id_usuario) AS usuarios_participantes,
                       MAX(d.\`timestamp\`) AS ultima
                  FROM ${COL} d`),
            consultaN1QL<Record<string, unknown>>(`SELECT COUNT(*) AS total FROM ${COL_Q} d`)
        ]);
        const total = n(v?.total);
        return {
            validas: total,
            creadas_api: n(v?.creadas_api),
            originales_etl: total - n(v?.creadas_api),
            cuarentena: n(q?.total),
            reacciones: n(v?.reacciones),
            promedio_reacciones: total ? r2(n(v?.reacciones) / total) : 0,
            sentimiento_promedio: r3(v?.sentimiento_promedio),
            longitud_promedio: r2(v?.longitud_promedio),
            usuarios_participantes: n(v?.usuarios_participantes),
            ultima_interaccion: v?.ultima ?? null
        };
    });
}

export function metricasCanales() {
    return enCache("cb:canales", TTL_CB, async () => {
        const filas = await consultaN1QL<Record<string, unknown>>(`
            SELECT d.canal, COUNT(*) AS interacciones, SUM(d.reacciones_recibidas) AS reacciones,
                   AVG(d.sentimiento) AS sentimiento_promedio
              FROM ${COL} d GROUP BY d.canal ORDER BY interacciones DESC`);
        return filas.map(f => ({
            canal: f.canal ?? "sin_canal", interacciones: n(f.interacciones),
            reacciones: n(f.reacciones), sentimiento_promedio: r3(f.sentimiento_promedio)
        }));
    });
}

/** Clasificación: negativo < -0.2 ≤ neutral ≤ 0.2 < positivo (escala del dataset: -1 a 1). */
export function metricasSentimiento() {
    return enCache("cb:sentimiento", TTL_CB, async () => {
        const [[g], porTema] = await Promise.all([
            consultaN1QL<Record<string, unknown>>(`
                SELECT SUM(CASE WHEN d.sentimiento < -0.2 THEN 1 ELSE 0 END) AS negativo,
                       SUM(CASE WHEN d.sentimiento BETWEEN -0.2 AND 0.2 THEN 1 ELSE 0 END) AS neutral,
                       SUM(CASE WHEN d.sentimiento > 0.2 THEN 1 ELSE 0 END) AS positivo,
                       AVG(d.sentimiento) AS promedio
                  FROM ${COL} d WHERE d.sentimiento IS NOT NULL`),
            consultaN1QL<Record<string, unknown>>(`
                SELECT d.tema, COUNT(*) AS interacciones, AVG(d.sentimiento) AS promedio
                  FROM ${COL} d WHERE d.sentimiento IS NOT NULL GROUP BY d.tema ORDER BY promedio DESC`)
        ]);
        return {
            umbral: 0.2,
            promedio: r3(g?.promedio),
            distribucion: [
                { clase: "positivo", interacciones: n(g?.positivo) },
                { clase: "neutral", interacciones: n(g?.neutral) },
                { clase: "negativo", interacciones: n(g?.negativo) }
            ],
            por_tema: porTema.map(t => ({ tema: t.tema, interacciones: n(t.interacciones), promedio: r3(t.promedio) }))
        };
    });
}

export function metricasTemasTipos() {
    return enCache("cb:temas", TTL_CB, async () => {
        const [temas, tipos, etiquetas] = await Promise.all([
            consultaN1QL<Record<string, unknown>>(`SELECT d.tema AS clave, COUNT(*) AS interacciones FROM ${COL} d GROUP BY d.tema ORDER BY interacciones DESC`),
            consultaN1QL<Record<string, unknown>>(`SELECT d.tipo AS clave, COUNT(*) AS interacciones FROM ${COL} d GROUP BY d.tipo ORDER BY interacciones DESC`),
            consultaN1QL<Record<string, unknown>>(`SELECT e AS clave, COUNT(*) AS interacciones FROM ${COL} d UNNEST d.etiquetas AS e GROUP BY e ORDER BY interacciones DESC`)
        ]);
        const map = (l: Record<string, unknown>[]) => l.map(x => ({ clave: x.clave ?? "sin_valor", interacciones: n(x.interacciones) }));
        return { temas: map(temas), tipos: map(tipos), etiquetas: map(etiquetas) };
    });
}

/** Tendencia temporal diaria de interacciones válidas. */
export function metricasActividad() {
    return enCache("cb:actividad", TTL_CB, async () => {
        const [porDia, porHora] = await Promise.all([
            consultaN1QL<Record<string, unknown>>(`
                SELECT SUBSTR(d.\`timestamp\`, 0, 10) AS dia, COUNT(*) AS interacciones,
                       SUM(d.reacciones_recibidas) AS reacciones, AVG(d.sentimiento) AS sentimiento
                  FROM ${COL} d WHERE d.\`timestamp\` IS VALUED
                 GROUP BY SUBSTR(d.\`timestamp\`, 0, 10) ORDER BY dia`),
            consultaN1QL<Record<string, unknown>>(`
                SELECT TONUMBER(SUBSTR(d.\`timestamp\`, 11, 2)) AS hora, COUNT(*) AS interacciones
                  FROM ${COL} d WHERE d.\`timestamp\` IS VALUED
                 GROUP BY TONUMBER(SUBSTR(d.\`timestamp\`, 11, 2)) ORDER BY hora`)
        ]);
        return {
            zona_horaria: "UTC",
            por_dia: porDia.map(d => ({ dia: d.dia, interacciones: n(d.interacciones), reacciones: n(d.reacciones), sentimiento: r3(d.sentimiento) })),
            por_hora: porHora.map(h => ({ hora: n(h.hora), interacciones: n(h.interacciones) }))
        };
    });
}

/** Calidad de datos: bitácora del ETL (TiDB) + estado actual de ambas colecciones. */
export async function calidadDatos() {
    const tidb = await enCache("tidb:calidad", TTL_TIDB, async () => {
        const [bitacora, [priv]] = await Promise.all([
            consultar(`SELECT id_carga, archivo_origen, fecha_inicio, fecha_fin, recibidos, aceptados,
                              transformados, rechazados, estado_carga, observaciones
                         FROM bitacora_importacion ORDER BY id_carga`),
            consultar(`SELECT SUM(consentimiento_datos = 'no') AS sin_consentimiento,
                              SUM(consentimiento_datos = 'no' AND (pais IS NOT NULL OR estado IS NOT NULL OR ciudad IS NOT NULL
                                  OR latitud IS NOT NULL OR longitud IS NOT NULL OR zona_horaria IS NOT NULL)) AS violaciones,
                              COUNT(*) AS total
                         FROM usuarios`)
        ]);
        return {
            bitacora,
            usuarios: {
                total: n(priv.total),
                sin_consentimiento: n(priv.sin_consentimiento),
                sin_consentimiento_con_ubicacion: n(priv.violaciones)
            }
        };
    });

    // Si Couchbase no responde, se devuelve igualmente la parte de TiDB (bitácora y privacidad).
    const cb = await enCache("cb:calidad", TTL_CB, async () => {
        const [[v], [q], porCanal] = await Promise.all([
            consultaN1QL<Record<string, unknown>>(`
                SELECT COUNT(*) AS total, SUM(CASE WHEN d.origen = 'api' THEN 1 ELSE 0 END) AS api,
                       COUNT(DISTINCT d.id_interaccion) AS ids_unicos
                  FROM ${COL} d`),
            consultaN1QL<Record<string, unknown>>(`
                SELECT COUNT(*) AS total,
                       SUM(CASE WHEN d.pais IS VALUED OR d.estado IS VALUED OR d.ciudad IS VALUED THEN 1 ELSE 0 END) AS con_geo,
                       COUNT(DISTINCT d.id_usuario) AS usuarios_inexistentes
                  FROM ${COL_Q} d`),
            consultaN1QL<Record<string, unknown>>(`SELECT d.canal, COUNT(*) AS registros FROM ${COL_Q} d GROUP BY d.canal ORDER BY registros DESC`)
        ]);
        return {
            validas_total: n(v?.total),
            validas_api: n(v?.api),
            validas_etl: n(v?.total) - n(v?.api),
            ids_unicos_validas: n(v?.ids_unicos),
            cuarentena: n(q?.total),
            cuarentena_con_ubicacion: n(q?.con_geo),
            usuarios_referenciados_inexistentes: n(q?.usuarios_inexistentes),
            cuarentena_por_canal: porCanal.map(c => ({ canal: c.canal ?? "sin_canal", registros: n(c.registros) }))
        };
    }).catch(() => null);

    const usuarios = {
        ...tidb.usuarios,
        recibidos: n(tidb.bitacora[0]?.recibidos),
        aceptados: n(tidb.bitacora[0]?.aceptados),
        rechazados: n(tidb.bitacora[0]?.rechazados)
    };
    const descripcionPrivacidad = "La ubicación (país, estado, ciudad, coordenadas y zona horaria) solo se conserva para usuarios con consentimiento_datos = 'si'. A los usuarios sin consentimiento y a todos los registros en cuarentena se les retiró durante el ETL. La API nunca expone coordenadas y retira la ubicación de nuevas interacciones de usuarios sin consentimiento.";

    // Los registros originales del CSV = válidos del ETL + cuarentena (los creados por la API no cuentan).
    const originales = cb ? cb.validas_etl + cb.cuarentena : 0;
    return {
        usuarios,
        interacciones: cb ? {
            originales,
            validas_etl: cb.validas_etl,
            huerfanas_cuarentena: cb.cuarentena,
            porcentaje_validez: originales ? r2((cb.validas_etl / originales) * 100) : 0,
            creadas_api: cb.validas_api,
            validas_actuales: cb.validas_total,
            ids_unicos_validas: cb.ids_unicos_validas,
            cuarentena_con_ubicacion: cb.cuarentena_con_ubicacion,
            usuarios_referenciados_inexistentes: cb.usuarios_referenciados_inexistentes,
            cuarentena_por_canal: cb.cuarentena_por_canal
        } : null,
        bitacora: tidb.bitacora,
        politica_privacidad: {
            descripcion: descripcionPrivacidad,
            usuarios_sin_consentimiento: tidb.usuarios.sin_consentimiento,
            violaciones_detectadas: cb ? tidb.usuarios.sin_consentimiento_con_ubicacion + cb.cuarentena_con_ubicacion : null
        },
        fuentes: { tidb: "ok", couchbase: cb ? "ok" : "no_disponible" }
    };
}

/** Resumen general con degradación controlada si una de las bases no responde. */
export async function resumenGeneral() {
    const [u, i] = await Promise.allSettled([resumenUsuarios(), resumenInteracciones()]);
    return {
        usuarios: u.status === "fulfilled" ? u.value : null,
        interacciones: i.status === "fulfilled" ? i.value : null,
        fuentes: {
            tidb: u.status === "fulfilled" ? "ok" : "no_disponible",
            couchbase: i.status === "fulfilled" ? "ok" : "no_disponible"
        },
        generado_en: new Date().toISOString()
    };
}

/** Métricas que dependen de Couchbase: se recalculan y difunden tras cada escritura. */
export async function instantaneaCouchbase() {
    const [resumen, canales, sentimiento, actividad, temas] = await Promise.all([
        resumenInteracciones(), metricasCanales(), metricasSentimiento(), metricasActividad(), metricasTemasTipos()
    ]);
    return { resumen, canales, sentimiento, actividad, temas };
}
