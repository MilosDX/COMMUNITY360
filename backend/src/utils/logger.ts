/**
 * Registro mínimo en formato JSON de una línea.
 * Nunca se registran cuerpos de peticiones, contraseñas, tokens ni cabeceras.
 */
type Nivel = "info" | "warn" | "error";

const CLAVES_PROHIBIDAS = /pass|token|secret|authorization|hash|cookie/i;

function limpiar(datos?: Record<string, unknown>) {
    if (!datos) return undefined;
    return Object.fromEntries(
        Object.entries(datos).map(([k, v]) => [k, CLAVES_PROHIBIDAS.test(k) ? "[omitido]" : v])
    );
}

function escribir(nivel: Nivel, mensaje: string, datos?: Record<string, unknown>) {
    if (process.env.NODE_ENV === "test") return;
    const linea = JSON.stringify({ t: new Date().toISOString(), nivel, mensaje, ...limpiar(datos) });
    if (nivel === "error") console.error(linea);
    else if (nivel === "warn") console.warn(linea);
    else console.log(linea);
}

export const log = {
    info: (m: string, d?: Record<string, unknown>) => escribir("info", m, d),
    warn: (m: string, d?: Record<string, unknown>) => escribir("warn", m, d),
    error: (m: string, d?: Record<string, unknown>) => escribir("error", m, d)
};
