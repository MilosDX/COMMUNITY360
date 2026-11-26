import { API_URL } from "./config";

export class ApiError extends Error {
    readonly estado: number;
    readonly codigo: string;
    readonly detalles?: { campo: string; mensaje: string }[];

    constructor(estado: number, codigo: string, mensaje: string, detalles?: { campo: string; mensaje: string }[]) {
        super(mensaje);
        this.estado = estado;
        this.codigo = codigo;
        this.detalles = detalles;
    }
}

// El token vive en memoria (y en sessionStorage, ver AuthContext); nunca se registra en consola.
let token: string | null = null;
let alNoAutorizado: ((codigo: string) => void) | null = null;

export function establecerToken(t: string | null) { token = t; }
export function registrarNoAutorizado(fn: ((codigo: string) => void) | null) { alNoAutorizado = fn; }

interface Opciones { metodo?: string; cuerpo?: unknown; signal?: AbortSignal; sinAuth?: boolean }

export async function api<T>(ruta: string, op: Opciones = {}): Promise<T> {
    let respuesta: Response;
    try {
        respuesta = await fetch(`${API_URL}${ruta}`, {
            method: op.metodo ?? "GET",
            signal: op.signal,
            headers: {
                ...(op.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}),
                ...(token && !op.sinAuth ? { Authorization: `Bearer ${token}` } : {})
            },
            body: op.cuerpo !== undefined ? JSON.stringify(op.cuerpo) : undefined
        });
    } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        throw new ApiError(0, "SIN_CONEXION", "No se pudo conectar con el servidor");
    }

    const json = await respuesta.json().catch(() => null);

    if (!respuesta.ok) {
        const err = json?.error ?? {};
        const error = new ApiError(
            respuesta.status,
            err.codigo ?? `HTTP_${respuesta.status}`,
            err.mensaje ?? json?.mensaje ?? `Error HTTP ${respuesta.status}`,
            err.detalles
        );
        // Una sesión expirada o revocada en cualquier petición autenticada cierra la sesión local.
        if (respuesta.status === 401 && !op.sinAuth && token) alNoAutorizado?.(error.codigo);
        throw error;
    }
    return json as T;
}

/** Construye una query string omitiendo valores vacíos. */
export function qs(parametros: Record<string, string | number | boolean | undefined | null>) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(parametros)) {
        if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
    }
    const s = p.toString();
    return s ? `?${s}` : "";
}
