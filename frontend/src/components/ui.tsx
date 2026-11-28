import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Lock, RefreshCw, WifiOff } from "lucide-react";
import type { ApiError } from "../lib/api";
import type { Paginacion as TPaginacion } from "../lib/tipos";
import { fmt } from "../lib/formato";

export function Tarjeta({ titulo, subtitulo, fuente, acciones, children, className = "" }: {
    titulo?: ReactNode; subtitulo?: ReactNode; fuente?: string; acciones?: ReactNode; children: ReactNode; className?: string;
}) {
    return (
        <section className={`tarjeta ${className}`}>
            {(titulo || fuente || acciones) && (
                <header className="tarjeta-cabecera">
                    <div>
                        {titulo && <h3>{titulo}</h3>}
                        {subtitulo && <p>{subtitulo}</p>}
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        {acciones}
                        {fuente && <span className="fuente" title="Base de datos de origen">{fuente}</span>}
                    </div>
                </header>
            )}
            <div className="tarjeta-cuerpo">{children}</div>
        </section>
    );
}

/** KPI con destello y delta cuando el valor cambia por un evento en tiempo real. */
export function Kpi({ titulo, valor, detalle, icono, cargando }: {
    titulo: string; valor: number | null | undefined; detalle?: ReactNode; icono?: ReactNode; cargando?: boolean;
    formato?: (v: number) => string;
}) {
    const anterior = useRef<number | null | undefined>(valor);
    const [delta, setDelta] = useState<number | null>(null);
    const [clave, setClave] = useState(0);

    useEffect(() => {
        const prev = anterior.current;
        anterior.current = valor;
        if (typeof prev === "number" && typeof valor === "number" && prev !== valor) {
            setDelta(valor - prev);
            setClave(k => k + 1);
            const t = setTimeout(() => setDelta(null), 4000);
            return () => clearTimeout(t);
        }
    }, [valor]);

    return (
        <div key={clave} className={`tarjeta kpi ${clave ? "destello" : ""}`}>
            <div className="kpi-titulo">{icono}{titulo}</div>
            {cargando && valor === undefined
                ? <div className="esqueleto" style={{ height: 32, width: "60%" }} />
                : <div className="kpi-valor">{fmt.n(valor)}</div>}
            {detalle && <div className="kpi-detalle">{detalle}</div>}
            {delta !== null && (
                <span className={`delta ${delta < 0 ? "negativo" : ""}`} aria-live="polite">
                    {delta > 0 ? "+" : ""}{fmt.n(delta)}
                </span>
            )}
        </div>
    );
}

export function Cargando({ alto = 200, texto }: { alto?: number; texto?: string }) {
    return (
        <div className="estado" style={{ minHeight: alto }} role="status" aria-live="polite">
            <RefreshCw size={20} className="pulso" />
            <span>{texto ?? "Cargando datos…"}</span>
        </div>
    );
}

export function Vacio({ titulo = "Sin resultados", texto }: { titulo?: string; texto?: string }) {
    return (
        <div className="estado">
            <Inbox size={26} />
            <h4>{titulo}</h4>
            {texto && <p>{texto}</p>}
        </div>
    );
}

/** Estados de error diferenciados: sin conexión, 401, 403, 503 y genérico. */
export function ErrorEstado({ error, reintentar }: { error: ApiError; reintentar?: () => void }) {
    let icono = <AlertTriangle size={26} />;
    let titulo = "No se pudieron cargar los datos";
    let clase = "error";
    let texto = error.message;

    if (error.estado === 0) {
        icono = <WifiOff size={26} />;
        titulo = "Sin conexión con el servidor";
        texto = "Verifica que el backend esté en ejecución y tu conexión a internet.";
    } else if (error.estado === 403) {
        icono = <Lock size={26} />;
        titulo = "Acceso denegado (403)";
        clase = "denegado";
    } else if (error.estado === 401) {
        icono = <Lock size={26} />;
        titulo = "Sesión no válida (401)";
    } else if (error.estado === 503) {
        titulo = "Base de datos no disponible (503)";
    }

    return (
        <div className={`estado ${clase}`} role="alert">
            {icono}
            <h4>{titulo}</h4>
            <p>{texto}</p>
            {reintentar && error.estado !== 403 && (
                <button className="btn btn-sm" onClick={reintentar}><RefreshCw size={14} /> Reintentar</button>
            )}
        </div>
    );
}

/** Envoltura estándar: carga → error → vacío → contenido. */
export function Contenido<T>({ estado, alto, vacio, children }: {
    estado: { datos: T | null; error: ApiError | null; cargando: boolean; recargar: () => void };
    alto?: number; vacio?: (d: T) => boolean; children: (d: T) => ReactNode;
}) {
    if (estado.error && !estado.datos) return <ErrorEstado error={estado.error} reintentar={estado.recargar} />;
    if (!estado.datos) return <Cargando alto={alto} />;
    if (vacio?.(estado.datos)) return <Vacio />;
    return <>{children(estado.datos)}</>;
}

export function Paginacion({ p, cambiar }: { p: TPaginacion; cambiar: (pagina: number) => void }) {
    const desde = p.total === 0 ? 0 : (p.pagina - 1) * p.limite + 1;
    const hasta = Math.min(p.pagina * p.limite, p.total);
    return (
        <nav className="paginacion" aria-label="Paginación">
            <span className="tabular">{fmt.n(desde)}–{fmt.n(hasta)} de {fmt.n(p.total)}</span>
            <div className="botones">
                <button className="btn btn-sm" disabled={p.pagina <= 1} onClick={() => cambiar(p.pagina - 1)} aria-label="Página anterior">
                    <ChevronLeft size={16} />
                </button>
                <span className="tabular">Página {p.pagina} de {p.paginas}</span>
                <button className="btn btn-sm" disabled={p.pagina >= p.paginas} onClick={() => cambiar(p.pagina + 1)} aria-label="Página siguiente">
                    <ChevronRight size={16} />
                </button>
            </div>
        </nav>
    );
}

export function InsigniaEstatus({ estatus }: { estatus: string }) {
    const clase = estatus === "activo" ? "ok" : estatus === "en_riesgo" ? "aviso" : "";
    const texto = estatus === "activo" ? "Activo" : estatus === "en_riesgo" ? "En riesgo" : "Inactivo";
    return <span className={`insignia ${clase}`}><span className="punto" />{texto}</span>;
}

export function InsigniaSentimiento({ valor }: { valor: number | null }) {
    if (valor === null) return <span className="insignia">—</span>;
    const clase = valor > 0.2 ? "positivo" : valor < -0.2 ? "negativo" : "";
    const texto = valor > 0.2 ? "Positivo" : valor < -0.2 ? "Negativo" : "Neutral";
    return <span className={`insignia ${clase}`} title={`Sentimiento ${valor}`}>{texto} <span className="tabular">{fmt.sent(valor)}</span></span>;
}
