import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Radio, Search, X } from "lucide-react";
import { qs } from "../lib/api";
import { useApi, useDebounce } from "../lib/useApi";
import { useEventoInteraccion, useSocket } from "../context/SocketContext";
import { Cargando, ErrorEstado, InsigniaSentimiento, Paginacion, Tarjeta, Vacio } from "../components/ui";
import { etiqueta, fmt } from "../lib/formato";
import type { Interaccion, Lista, Respuesta } from "../lib/tipos";

/** Pantalla de CONSULTA: no contiene formularios de alta, edición ni borrado. */
export default function Interacciones() {
    const [params, setParams] = useSearchParams();
    const [busqueda, setBusqueda] = useState(params.get("q") ?? "");
    const q = useDebounce(busqueda.trim());
    const [resaltadas, setResaltadas] = useState<Set<string>>(new Set());
    const [eliminadas, setEliminadas] = useState<Set<string>>(new Set());
    const { estado } = useSocket();

    const f = {
        canal: params.get("canal") ?? "", tema: params.get("tema") ?? "", tipo: params.get("tipo") ?? "",
        origen: params.get("origen") ?? "", orden: params.get("orden") ?? "recientes", pagina: Number(params.get("pagina") ?? 1)
    };
    const cambiar = (clave: string, valor: string) => {
        const p = new URLSearchParams(params);
        if (valor) p.set(clave, valor); else p.delete(clave);
        if (clave !== "pagina") p.delete("pagina");
        setParams(p, { replace: true });
    };
    // La búsqueda (con retardo) se guarda en la URL y reinicia la paginación.
    const qUrl = params.get("q") ?? "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (q !== qUrl) cambiar("q", q); }, [q]);
    const pagina = f.pagina;

    const lista = useApi<Lista<Interaccion>>(`/api/interacciones${qs({ ...f, pagina, q: qUrl, limite: 20 })}`);
    const catalogos = useApi<Respuesta<{ canales: string[]; tipos: string[]; temas: string[] }>>("/api/interacciones/catalogos");

    // Actualización en vivo: se resalta la fila afectada y se recarga la página visible (agrupando eventos).
    const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEventoInteraccion(e => {
        if (e.tipo === "eliminada") {
            setEliminadas(s => new Set(s).add(e.id));
        } else {
            setResaltadas(s => new Set(s).add(e.id));
        }
        if (espera.current) clearTimeout(espera.current);
        espera.current = setTimeout(() => lista.recargar(), e.tipo === "eliminada" ? 1200 : 150);
    });
    useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);
    useEffect(() => {
        if (!resaltadas.size) return;
        const t = setTimeout(() => setResaltadas(new Set()), 2600);
        return () => clearTimeout(t);
    }, [resaltadas]);
    useEffect(() => { setEliminadas(new Set()); }, [lista.datos]);

    const hayFiltros = Boolean(q || f.canal || f.tema || f.tipo || f.origen);

    return (
        <>
            <div className="cabecera-pagina">
                <div>
                    <h2>Interacciones</h2>
                    <p>Documentos válidos de Couchbase. Vista de solo consulta; los cambios llegan en vivo por WebSocket.</p>
                </div>
                <span className={`insignia ${estado === "conectado" ? "ok" : "aviso"}`}><Radio size={12} /> {estado === "conectado" ? "Escuchando cambios" : "Tiempo real en pausa"}</span>
            </div>

            <div className="filtros" role="search">
                <div className="entrada-icono">
                    <Search size={16} />
                    <input className="entrada" placeholder="Buscar en texto, ID o etiquetas…" value={busqueda}
                        onChange={e => setBusqueda(e.target.value)} aria-label="Buscar interacciones" />
                </div>
                <select className="selector" value={f.canal} onChange={e => cambiar("canal", e.target.value)} aria-label="Canal">
                    <option value="">Todos los canales</option>
                    {catalogos.datos?.datos.canales.map(c => <option key={c}>{c}</option>)}
                </select>
                <select className="selector" value={f.tema} onChange={e => cambiar("tema", e.target.value)} aria-label="Tema">
                    <option value="">Todos los temas</option>
                    {catalogos.datos?.datos.temas.map(c => <option key={c} value={c}>{etiqueta(c)}</option>)}
                </select>
                <select className="selector" value={f.tipo} onChange={e => cambiar("tipo", e.target.value)} aria-label="Tipo">
                    <option value="">Todos los tipos</option>
                    {catalogos.datos?.datos.tipos.map(c => <option key={c} value={c}>{etiqueta(c)}</option>)}
                </select>
                <select className="selector" value={f.origen} onChange={e => cambiar("origen", e.target.value)} aria-label="Origen">
                    <option value="">Cualquier origen</option>
                    <option value="etl">Importadas (ETL)</option>
                    <option value="api">Creadas vía API</option>
                </select>
                <select className="selector" value={f.orden} onChange={e => cambiar("orden", e.target.value)} aria-label="Ordenar">
                    <option value="recientes">Más recientes</option>
                    <option value="antiguas">Más antiguas</option>
                    <option value="reacciones">Más reacciones</option>
                    <option value="sentimiento">Mejor sentimiento</option>
                </select>
                {hayFiltros && <button className="btn btn-fantasma" onClick={() => { setBusqueda(""); setParams({}, { replace: true }); }}><X size={14} /> Limpiar</button>}
            </div>

            <Tarjeta>
                {lista.error && !lista.datos ? <ErrorEstado error={lista.error} reintentar={lista.recargar} />
                    : !lista.datos ? <Cargando alto={400} />
                        : lista.datos.datos.length === 0 ? <Vacio titulo="Sin interacciones" texto={hayFiltros ? "Ningún documento coincide con los filtros." : "La colección está vacía."} />
                            : (
                                <div style={{ margin: "-14px -18px -18px", opacity: lista.cargando ? 0.7 : 1, transition: "opacity .15s" }}>
                                    {lista.error && <div className="aviso-banda critico" style={{ margin: 12 }}>{lista.error.message}</div>}
                                    <div className="tabla-contenedor">
                                        <table className="tabla">
                                            <thead>
                                                <tr>
                                                    <th>Fecha y hora</th><th>Usuario</th><th>Canal</th><th className="oculto-movil">Tipo</th>
                                                    <th>Tema</th><th>Texto</th><th>Sentimiento</th><th className="num oculto-movil">Reacciones</th>
                                                    <th className="oculto-movil">Etiquetas</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {lista.datos.datos.map(x => (
                                                    <tr key={x.id_interaccion} className={resaltadas.has(x.id_interaccion) ? "resaltada" : ""}
                                                        style={eliminadas.has(x.id_interaccion) ? { opacity: 0.35, textDecoration: "line-through" } : undefined}>
                                                        <td style={{ whiteSpace: "nowrap" }}>
                                                            <span className="tabular">{fmt.fechaHora(x.timestamp)}</span>
                                                            <div className="tenue mono">{x.id_interaccion}{x.origen === "api" && <span className="insignia info" style={{ marginLeft: 6, fontSize: 10 }}>API</span>}</div>
                                                        </td>
                                                        <td><Link to={`/usuarios/${x.id_usuario}`} className="mono">{x.id_usuario}</Link></td>
                                                        <td>{x.canal}</td>
                                                        <td className="oculto-movil">{etiqueta(x.tipo)}</td>
                                                        <td>{etiqueta(x.tema)}</td>
                                                        <td className="texto-celda">{x.texto}</td>
                                                        <td><InsigniaSentimiento valor={x.sentimiento} /></td>
                                                        <td className="num oculto-movil">{fmt.n(x.reacciones_recibidas)}</td>
                                                        <td className="oculto-movil">
                                                            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                                                                {x.etiquetas?.length ? x.etiquetas.map(t => <span key={t} className="etiqueta-chip">#{t}</span>) : <span className="tenue">—</span>}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <Paginacion p={lista.datos.paginacion} cambiar={n => cambiar("pagina", String(n))} />
                                </div>
                            )}
            </Tarjeta>
        </>
    );
}
