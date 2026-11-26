/**
 * Caché en memoria con TTL e invalidación selectiva por prefijo.
 * - Las métricas de TiDB (usuarios) solo cambian con un nuevo ETL → TTL largo.
 * - Las métricas de Couchbase se invalidan explícitamente tras cada escritura.
 * Limitación documentada: es por proceso; con varias instancias se usaría Redis.
 */
interface Entrada { valor: unknown; expira: number }

const almacen = new Map<string, Entrada>();
const enCurso = new Map<string, Promise<unknown>>();

export async function enCache<T>(clave: string, ttlMs: number, producir: () => Promise<T>): Promise<T> {
    const e = almacen.get(clave);
    if (e && e.expira > Date.now()) return e.valor as T;

    // Evita que varias peticiones simultáneas calculen lo mismo.
    const pendiente = enCurso.get(clave);
    if (pendiente) return pendiente as Promise<T>;

    const p = producir()
        .then(valor => {
            almacen.set(clave, { valor, expira: Date.now() + ttlMs });
            return valor;
        })
        .finally(() => enCurso.delete(clave));
    enCurso.set(clave, p);
    return p;
}

export function invalidarPrefijo(prefijo: string) {
    for (const clave of almacen.keys()) {
        if (clave.startsWith(prefijo)) almacen.delete(clave);
    }
}
