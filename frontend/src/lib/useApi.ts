import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";

export interface EstadoApi<T> {
    datos: T | null;
    error: ApiError | null;
    cargando: boolean;
    recargar: () => void;
    establecer: (fn: (prev: T | null) => T | null) => void;
}

/**
 * Petición GET con estados de carga/error, cancelación al desmontar y recarga manual.
 * `ruta = null` desactiva la petición. Al recargar se conservan los datos previos
 * (sin parpadeo) mientras llegan los nuevos.
 */
export function useApi<T>(ruta: string | null): EstadoApi<T> {
    const [datos, setDatos] = useState<T | null>(null);
    const [error, setError] = useState<ApiError | null>(null);
    const [cargando, setCargando] = useState(ruta !== null);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        if (!ruta) return;
        const control = new AbortController();
        setCargando(true);
        api<T>(ruta, { signal: control.signal })
            .then(r => { setDatos(r); setError(null); })
            .catch(e => {
                if (e instanceof DOMException && e.name === "AbortError") return;
                setError(e instanceof ApiError ? e : new ApiError(0, "DESCONOCIDO", "Error inesperado"));
            })
            .finally(() => { if (!control.signal.aborted) setCargando(false); });
        return () => control.abort();
    }, [ruta, version]);

    const recargar = useCallback(() => setVersion(v => v + 1), []);
    const establecer = useCallback((fn: (prev: T | null) => T | null) => setDatos(fn), []);

    return { datos, error, cargando, recargar, establecer };
}

/** Valor con retardo, para búsquedas mientras el usuario escribe. */
export function useDebounce<T>(valor: T, ms = 350) {
    const [v, setV] = useState(valor);
    useEffect(() => {
        const t = setTimeout(() => setV(valor), ms);
        return () => clearTimeout(t);
    }, [valor, ms]);
    return v;
}
