import { z } from "zod";
import { esquemaPaginacion, ID_USUARIO, ID_INTERACCION } from "../utils/validacion.js";

// Dominios observados en los CSV originales (ETL Fase 2).
export const CANALES = ["Facebook", "Instagram", "Twitter/X", "TikTok", "Telegram", "Discord"] as const;
export const TIPOS = ["comentario", "mensaje", "respuesta_encuesta", "reaccion", "rsvp_evento"] as const;
export const TEMAS = [
    "musica", "eventos_convenciones", "videojuegos", "fursuits", "reglas_moderacion",
    "arte_comisiones", "seguridad_privacidad", "memes_humor"
] as const;
export const DISPOSITIVOS = ["Android", "iOS", "Escritorio", "Web"] as const;

const textoGeo = z.string().trim().min(1).max(100).nullable().optional();

const campos = {
    id_usuario: z.string().trim().regex(ID_USUARIO, "Formato esperado: U000123"),
    timestamp: z.iso.datetime({ offset: true, message: "Fecha ISO 8601 inválida" }),
    canal: z.enum(CANALES),
    tipo: z.enum(TIPOS),
    tema: z.enum(TEMAS),
    texto: z.string().trim().min(1, "El texto no puede estar vacío").max(2000),
    sentimiento: z.number().min(-1).max(1),
    idioma: z.string().regex(/^[a-z]{2}$/, "Código ISO 639-1 de dos letras"),
    pais: textoGeo,
    estado: textoGeo,
    ciudad: textoGeo,
    dispositivo: z.enum(DISPOSITIVOS),
    reacciones_recibidas: z.number().int().min(0).max(1_000_000),
    etiquetas: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(10)
};

/**
 * Creación. `.strict()` rechaza campos desconocidos o calculados por el servidor
 * (longitud_texto, origen, creado_por...), evitando que el cliente los falsifique.
 */
export const esquemaCrear = z.object({
    id_interaccion: z.string().trim().regex(ID_INTERACCION, "3-40 caracteres: letras, números, - o _").optional(),
    ...campos,
    timestamp: campos.timestamp.optional(),
    idioma: campos.idioma.default("es"),
    reacciones_recibidas: campos.reacciones_recibidas.default(0),
    etiquetas: campos.etiquetas.default([])
}).strict();

/** Actualización parcial: el id no se puede cambiar. */
export const esquemaActualizar = z.object(campos).partial().strict()
    .refine(d => Object.keys(d).length > 0, { message: "Envíe al menos un campo a modificar" });

export const esquemaListar = esquemaPaginacion.extend({
    q: z.string().trim().min(1).max(100).optional(),
    canal: z.enum(CANALES).optional(),
    tipo: z.enum(TIPOS).optional(),
    tema: z.enum(TEMAS).optional(),
    id_usuario: z.string().regex(ID_USUARIO).optional(),
    origen: z.enum(["etl", "api"]).optional(),
    desde: z.iso.date().optional(),
    hasta: z.iso.date().optional(),
    orden: z.enum(["recientes", "antiguas", "reacciones", "sentimiento"]).default("recientes")
});

export const esquemaId = z.string().regex(ID_INTERACCION, "Identificador de interacción inválido");

export type DatosCrear = z.infer<typeof esquemaCrear>;
export type DatosActualizar = z.infer<typeof esquemaActualizar>;
export type FiltrosInteracciones = z.infer<typeof esquemaListar>;
