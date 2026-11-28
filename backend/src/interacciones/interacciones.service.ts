import crypto from "node:crypto";
import {
    coleccion, consultaN1QL, couchbase, KEYSPACE, COLECCION_VALIDAS, COLECCION_CUARENTENA
} from "../db/couchbase.js";
import { consentimientoUsuario } from "../usuarios/usuarios.service.js";
import { Conflicto, NoEncontrado, ReferenciaInvalida } from "../utils/errores.js";
import { metaPaginacion, patronLike } from "../utils/validacion.js";
import type { CuentaAutenticada } from "../auth/auth.service.js";
import type { DatosActualizar, DatosCrear, FiltrosInteracciones } from "./interacciones.schema.js";

export interface Interaccion {
    id_interaccion: string;
    id_usuario: string;
    timestamp: string;
    canal: string | null;
    tipo: string | null;
    texto: string | null;
    tema: string | null;
    sentimiento: number | null;
    idioma: string | null;
    pais: string | null;
    estado: string | null;
    ciudad: string | null;
    dispositivo: string | null;
    longitud_texto: number | null;
    reacciones_recibidas: number | null;
    etiquetas: string[];
    // Metadatos de auditoría (solo documentos creados por la API).
    origen?: "api";
    creado_por?: string;
    creado_en?: string;
    actualizado_por?: string;
    actualizado_en?: string;
    ubicacion_retirada?: boolean;
}

const COL = `${KEYSPACE}.\`${COLECCION_VALIDAS}\``;
const COL_CUARENTENA = `${KEYSPACE}.\`${COLECCION_CUARENTENA}\``;

const ORDEN_SQLPP = {
    recientes: "d.`timestamp` DESC, META(d).id",
    antiguas: "d.`timestamp` ASC, META(d).id",
    reacciones: "d.reacciones_recibidas DESC, d.`timestamp` DESC",
    sentimiento: "d.sentimiento DESC, d.`timestamp` DESC"
} as const;

export async function listarInteracciones(f: FiltrosInteracciones) {
    const cond: string[] = [];
    const p: Record<string, unknown> = {};

    if (f.canal) { cond.push("d.canal = $canal"); p.canal = f.canal; }
    if (f.tipo) { cond.push("d.tipo = $tipo"); p.tipo = f.tipo; }
    if (f.tema) { cond.push("d.tema = $tema"); p.tema = f.tema; }
    if (f.id_usuario) { cond.push("d.id_usuario = $id_usuario"); p.id_usuario = f.id_usuario; }
    if (f.origen === "api") cond.push("d.origen = 'api'");
    if (f.origen === "etl") cond.push("d.origen IS MISSING");
    if (f.desde) { cond.push("d.`timestamp` >= $desde"); p.desde = f.desde; }
    if (f.hasta) { cond.push("d.`timestamp` < $hasta"); p.hasta = siguienteDia(f.hasta); }
    if (f.q) {
        cond.push("(LOWER(d.texto) LIKE $q OR LOWER(d.id_interaccion) LIKE $q OR ANY e IN d.etiquetas SATISFIES LOWER(e) LIKE $q END)");
        p.q = patronLike(f.q);
    }

    const where = cond.length ? `WHERE ${cond.join(" AND ")}` : "";
    p.limite = f.limite;
    p.offset = (f.pagina - 1) * f.limite;

    const [datos, total] = await Promise.all([
        consultaN1QL<Interaccion>(
            `SELECT d.* FROM ${COL} d ${where} ORDER BY ${ORDEN_SQLPP[f.orden]} LIMIT $limite OFFSET $offset`, p
        ),
        consultaN1QL<{ total: number }>(`SELECT COUNT(*) AS total FROM ${COL} d ${where}`, p)
    ]);

    return { datos, paginacion: metaPaginacion(f.pagina, f.limite, total[0]?.total ?? 0) };
}

export async function obtenerInteraccion(id: string) {
    const col = await coleccion(COLECCION_VALIDAS);
    try {
        const r = await col.get(id);
        return { doc: r.content as Interaccion, cas: r.cas };
    } catch (e) {
        if (e instanceof couchbase.DocumentNotFoundError) return null;
        throw e;
    }
}

async function existeEnCuarentena(id: string) {
    const col = await coleccion(COLECCION_CUARENTENA);
    const r = await col.exists(id);
    return r.exists;
}

/**
 * Valida la relación con TiDB y aplica la política de privacidad:
 * si el usuario no otorgó consentimiento, se retira toda la información geográfica.
 */
async function aplicarReferenciaYPrivacidad<T extends { pais?: string | null; estado?: string | null; ciudad?: string | null }>(
    idUsuario: string, datos: T
) {
    const consentimiento = await consentimientoUsuario(idUsuario);
    if (consentimiento === null) {
        throw new ReferenciaInvalida(`El usuario ${idUsuario} no existe en TiDB; la interacción sería huérfana`);
    }
    const teniaGeo = Boolean(datos.pais || datos.estado || datos.ciudad);
    if (consentimiento === "no") {
        return { ...datos, pais: null, estado: null, ciudad: null, retirada: teniaGeo };
    }
    return { ...datos, retirada: false };
}

function generarId() {
    const t = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
    return `API-${t}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

export async function crearInteraccion(datos: DatosCrear, cuenta: CuentaAutenticada) {
    const id = datos.id_interaccion ?? generarId();

    // Un id de cuarentena no puede "rescatarse" creando un documento nuevo con el mismo id.
    if (await existeEnCuarentena(id)) {
        throw new Conflicto(`El id ${id} pertenece a un registro en cuarentena`, "ID_EN_CUARENTENA");
    }

    const conPrivacidad = await aplicarReferenciaYPrivacidad(datos.id_usuario, datos);
    const ahora = new Date().toISOString();

    const doc: Interaccion = {
        id_interaccion: id,
        id_usuario: datos.id_usuario,
        timestamp: datos.timestamp ? new Date(datos.timestamp).toISOString() : ahora,
        canal: datos.canal,
        tipo: datos.tipo,
        texto: datos.texto,
        tema: datos.tema,
        sentimiento: datos.sentimiento,
        idioma: datos.idioma,
        pais: conPrivacidad.pais ?? null,
        estado: conPrivacidad.estado ?? null,
        ciudad: conPrivacidad.ciudad ?? null,
        dispositivo: datos.dispositivo,
        longitud_texto: [...datos.texto].length,
        reacciones_recibidas: datos.reacciones_recibidas,
        etiquetas: [...new Set(datos.etiquetas)],
        origen: "api",
        creado_por: cuenta.usuario,
        creado_en: ahora,
        ...(conPrivacidad.retirada ? { ubicacion_retirada: true } : {})
    };

    const col = await coleccion(COLECCION_VALIDAS);
    try {
        await col.insert(id, doc); // insert: falla si el id ya existe (no sobrescribe)
    } catch (e) {
        if (e instanceof couchbase.DocumentExistsError) {
            throw new Conflicto(`Ya existe una interacción con id ${id}`, "ID_DUPLICADO");
        }
        throw e;
    }
    return { doc, ubicacionRetirada: conPrivacidad.retirada };
}

/** Los documentos originales del ETL son de solo lectura para preservar los resultados de la Fase 2. */
function protegerOriginal(doc: Interaccion) {
    if (doc.origen !== "api") {
        throw new Conflicto(
            "Los documentos importados por el ETL son de solo lectura. Solo pueden modificarse o eliminarse interacciones creadas mediante la API.",
            "DOCUMENTO_ETL_PROTEGIDO"
        );
    }
}

export async function actualizarInteraccion(id: string, cambios: DatosActualizar, cuenta: CuentaAutenticada) {
    const actual = await obtenerInteraccion(id);
    if (!actual) throw new NoEncontrado(`No existe la interacción ${id}`);
    protegerOriginal(actual.doc);

    const combinado = { ...actual.doc, ...cambios };
    const conPrivacidad = await aplicarReferenciaYPrivacidad(combinado.id_usuario, combinado);
    const { retirada, ...resto } = conPrivacidad;

    const doc: Interaccion = {
        ...resto,
        timestamp: cambios.timestamp ? new Date(cambios.timestamp).toISOString() : actual.doc.timestamp,
        longitud_texto: combinado.texto ? [...combinado.texto].length : null,
        etiquetas: [...new Set(combinado.etiquetas ?? [])],
        actualizado_por: cuenta.usuario,
        actualizado_en: new Date().toISOString()
    };
    if (retirada) doc.ubicacion_retirada = true;

    const col = await coleccion(COLECCION_VALIDAS);
    try {
        // CAS: si otro cliente modificó el documento entre la lectura y la escritura, se rechaza.
        await col.replace(id, doc, { cas: actual.cas });
    } catch (e) {
        if (e instanceof couchbase.CasMismatchError) {
            throw new Conflicto("El documento cambió durante la operación; intente de nuevo", "CONFLICTO_CONCURRENCIA");
        }
        if (e instanceof couchbase.DocumentNotFoundError) throw new NoEncontrado(`No existe la interacción ${id}`);
        throw e;
    }
    return { doc, anterior: actual.doc, ubicacionRetirada: retirada };
}

export async function eliminarInteraccion(id: string) {
    const actual = await obtenerInteraccion(id);
    if (!actual) throw new NoEncontrado(`No existe la interacción ${id}`);
    protegerOriginal(actual.doc);

    const col = await coleccion(COLECCION_VALIDAS);
    try {
        await col.remove(id, { cas: actual.cas });
    } catch (e) {
        if (e instanceof couchbase.CasMismatchError) {
            throw new Conflicto("El documento cambió durante la operación; intente de nuevo", "CONFLICTO_CONCURRENCIA");
        }
        if (e instanceof couchbase.DocumentNotFoundError) throw new NoEncontrado(`No existe la interacción ${id}`);
        throw e;
    }
    return actual.doc;
}

/** Resumen de interacciones de un usuario, para su perfil analítico. */
export async function resumenPorUsuario(idUsuario: string) {
    const [agregado, recientes] = await Promise.all([
        consultaN1QL<Record<string, unknown>>(
            `SELECT COUNT(*) AS total, AVG(d.sentimiento) AS sentimiento,
                    SUM(d.reacciones_recibidas) AS reacciones
               FROM ${COL} d WHERE d.id_usuario = $u`, { u: idUsuario }
        ),
        consultaN1QL<Interaccion>(
            `SELECT d.* FROM ${COL} d WHERE d.id_usuario = $u ORDER BY d.\`timestamp\` DESC LIMIT 10`, { u: idUsuario }
        )
    ]);
    return { ...agregado[0], recientes };
}

/**
 * Listado reducido de cuarentena (solo administradores): no incluye texto,
 * ni ubicación (el ETL ya la retiró), ni campos innecesarios para auditar.
 */
export async function listarCuarentena(pagina: number, limite: number) {
    const [datos, total] = await Promise.all([
        consultaN1QL(
            `SELECT d.id_interaccion, d.id_usuario, d.\`timestamp\`, d.canal, d.tipo, d.tema
               FROM ${COL_CUARENTENA} d ORDER BY d.id_interaccion LIMIT $l OFFSET $o`,
            { l: limite, o: (pagina - 1) * limite }
        ),
        consultaN1QL<{ total: number }>(`SELECT COUNT(*) AS total FROM ${COL_CUARENTENA} d`)
    ]);
    return {
        datos: datos.map(d => ({ ...d, motivo: "Referencia huérfana: id_usuario no existe en TiDB" })),
        paginacion: metaPaginacion(pagina, limite, total[0]?.total ?? 0)
    };
}

function siguienteDia(fecha: string) {
    const d = new Date(`${fecha}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString();
}
