import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Palette, Search, X } from "lucide-react";
import { qs } from "../lib/api";
import { useApi, useDebounce } from "../lib/useApi";
import { ErrorEstado, Cargando, InsigniaEstatus, Paginacion, Tarjeta, Vacio } from "../components/ui";
import { fmt } from "../lib/formato";
import type { Lista, Respuesta, UsuarioFila } from "../lib/tipos";

const ORDENES = [
    ["alias", "Alias (A–Z)"], ["mensajes", "Más mensajes"], ["reacciones", "Más reacciones"],
    ["eventos", "Más eventos"], ["actividad", "Actividad reciente"], ["sentimiento", "Mejor sentimiento"]
] as const;

export default function Usuarios() {
    const navegar = useNavigate();
    const [params, setParams] = useSearchParams();
    const [busqueda, setBusqueda] = useState(params.get("q") ?? "");
    const q = useDebounce(busqueda.trim());

    const filtros = {
        plataforma: params.get("plataforma") ?? "",
        interes: params.get("interes") ?? "",
        estatus: params.get("estatus") ?? "",
        orden: params.get("orden") ?? "alias",
        pagina: Number(params.get("pagina") ?? 1)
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
    const pagina = filtros.pagina;
    const ruta = `/api/usuarios${qs({ ...filtros, pagina, q: qUrl, limite: 20 })}`;
    const lista = useApi<Lista<UsuarioFila>>(ruta);
    const opciones = useApi<Respuesta<{ plataformas: string[]; intereses: string[]; estatus: string[] }>>("/api/usuarios/filtros");

    const hayFiltros = Boolean(q || filtros.plataforma || filtros.interes || filtros.estatus);

    return (
        <>
            <div className="cabecera-pagina">
                <div>
                    <h2>Usuarios de la comunidad</h2>
                    <p>Perfiles analíticos importados por el ETL (TiDB). La ubicación sin consentimiento nunca se muestra.</p>
                </div>
            </div>

            <div className="filtros" role="search">
                <div className="entrada-icono">
                    <Search size={16} />
                    <input className="entrada" placeholder="Buscar por alias o ID (U000123)…" value={busqueda}
                        onChange={e => setBusqueda(e.target.value)} aria-label="Buscar usuarios" />
                </div>
                <select className="selector" value={filtros.plataforma} onChange={e => cambiar("plataforma", e.target.value)} aria-label="Plataforma">
                    <option value="">Todas las plataformas</option>
                    {opciones.datos?.datos.plataformas.map(p => <option key={p}>{p}</option>)}
                </select>
                <select className="selector" value={filtros.interes} onChange={e => cambiar("interes", e.target.value)} aria-label="Interés">
                    <option value="">Todos los intereses</option>
                    {opciones.datos?.datos.intereses.map(p => <option key={p}>{p}</option>)}
                </select>
                <select className="selector" value={filtros.estatus} onChange={e => cambiar("estatus", e.target.value)} aria-label="Estado">
                    <option value="">Todos los estados</option>
                    <option value="activo">Activo</option>
                    <option value="en_riesgo">En riesgo</option>
                    <option value="inactivo">Inactivo</option>
                </select>
                <select className="selector" value={filtros.orden} onChange={e => cambiar("orden", e.target.value)} aria-label="Ordenar">
                    {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
                {hayFiltros && (
                    <button className="btn btn-fantasma" onClick={() => { setBusqueda(""); setParams({}, { replace: true }); }}>
                        <X size={14} /> Limpiar
                    </button>
                )}
            </div>

            <Tarjeta>
                {lista.error && !lista.datos ? <ErrorEstado error={lista.error} reintentar={lista.recargar} />
                    : !lista.datos ? <Cargando alto={400} />
                        : lista.datos.datos.length === 0 ? <Vacio titulo="Ningún usuario coincide" texto="Prueba con otros filtros o una búsqueda distinta." />
                            : (
                                <div style={{ margin: "-14px -18px -18px", opacity: lista.cargando ? 0.6 : 1, transition: "opacity .15s" }}>
                                    <div className="tabla-contenedor">
                                        <table className="tabla">
                                            <thead>
                                                <tr>
                                                    <th>Alias</th><th>Plataforma</th><th className="oculto-movil">Interés principal</th><th>Estado</th>
                                                    <th className="num">Mensajes 30 d</th><th className="num">Reacciones 30 d</th>
                                                    <th className="num oculto-movil">Eventos</th><th className="num oculto-movil">Sentimiento</th>
                                                    <th className="oculto-movil">Última actividad</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {lista.datos.datos.map(u => (
                                                    <tr key={u.id_usuario} className="clic" tabIndex={0}
                                                        onClick={() => navegar(`/usuarios/${u.id_usuario}`)}
                                                        onKeyDown={e => e.key === "Enter" && navegar(`/usuarios/${u.id_usuario}`)}>
                                                        <td>
                                                            <b>{u.alias}</b> {u.es_artista && <Palette size={12} color="var(--s5)" aria-label="Artista" />}
                                                            <div className="tenue mono">{u.id_usuario}</div>
                                                        </td>
                                                        <td>{u.plataforma_principal}</td>
                                                        <td className="oculto-movil">{u.interes_principal}</td>
                                                        <td><InsigniaEstatus estatus={u.estatus} /></td>
                                                        <td className="num">{fmt.n(u.mensajes_30d)}</td>
                                                        <td className="num">{fmt.n(u.reacciones_30d)}</td>
                                                        <td className="num oculto-movil">{fmt.n(u.eventos_asistidos)}</td>
                                                        <td className="num oculto-movil">{fmt.sent(u.sentimiento_promedio)}</td>
                                                        <td className="oculto-movil">{fmt.fecha(u.ultima_actividad)}</td>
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
