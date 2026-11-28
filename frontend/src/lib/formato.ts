const numero = new Intl.NumberFormat("es-MX");
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const fechaHora = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });
const fecha = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" });
const diaCorto = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });

export const fmt = {
    n: (v: number | null | undefined) => (v === null || v === undefined ? "—" : numero.format(v)),
    d: (v: number | null | undefined) => (v === null || v === undefined ? "—" : decimal.format(v)),
    pct: (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${decimal.format(v)}%`),
    sent: (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}`),
    fechaHora: (v: string | null | undefined) => (v ? fechaHora.format(new Date(v)) : "—"),
    fecha: (v: string | null | undefined) => (v ? fecha.format(new Date(v.length === 10 ? `${v}T00:00:00Z` : v)) : "—"),
    dia: (v: string) => diaCorto.format(new Date(`${v}T00:00:00Z`))
};

export const ETIQUETAS: Record<string, string> = {
    activo: "Activo", en_riesgo: "En riesgo", inactivo: "Inactivo",
    musica: "Música", eventos_convenciones: "Eventos y convenciones", videojuegos: "Videojuegos",
    fursuits: "Fursuits", reglas_moderacion: "Reglas y moderación", arte_comisiones: "Arte y comisiones",
    seguridad_privacidad: "Seguridad y privacidad", memes_humor: "Memes y humor",
    comentario: "Comentario", mensaje: "Mensaje", respuesta_encuesta: "Respuesta a encuesta",
    reaccion: "Reacción", rsvp_evento: "RSVP a evento",
    positivo: "Positivo", neutral: "Neutral", negativo: "Negativo",
    administrador: "Administrador", visualizador: "Visualizador"
};

export const etiqueta = (v: string | null | undefined) => (v ? ETIQUETAS[v] ?? v : "—");

export function claseSentimiento(v: number | null | undefined) {
    if (v === null || v === undefined) return "neutral";
    return v > 0.2 ? "positivo" : v < -0.2 ? "negativo" : "neutral";
}
