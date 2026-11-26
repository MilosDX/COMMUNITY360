import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MapPinOff, Palette } from "lucide-react";
import { useApi } from "../lib/useApi";
import { useEventoInteraccion } from "../context/SocketContext";
import { Contenido, InsigniaEstatus, InsigniaSentimiento, Tarjeta, Vacio } from "../components/ui";
import { etiqueta, fmt } from "../lib/formato";
import type { PerfilUsuario as Perfil, Respuesta } from "../lib/tipos";

export default function PerfilUsuario() {
    const { id = "" } = useParams();
    const perfil = useApi<Respuesta<Perfil>>(`/api/usuarios/${encodeURIComponent(id)}`);

    // Si llega un cambio de una interacción de este usuario, se recarga su resumen.
    useEventoInteraccion(e => { if (e.interaccion?.id_usuario === id) perfil.recargar(); });

    return (
        <>
            <Link to="/usuarios" className="btn btn-fantasma btn-sm" style={{ alignSelf: "flex-start" }}><ArrowLeft size={14} /> Volver a usuarios</Link>
            <Contenido estado={perfil} alto={400}>{({ datos: u }) => (
                <>
                    <div className="cabecera-pagina">
                        <div>
                            <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                {u.alias} {u.es_artista && <span className="insignia"><Palette size={12} /> Artista</span>} <InsigniaEstatus estatus={u.estatus} />
                            </h2>
                            <p><span className="mono">{u.id_usuario}</span> · miembro desde {fmt.fecha(u.fecha_ingreso)} · última actividad {fmt.fecha(u.ultima_actividad)}</p>
                        </div>
                    </div>

                    <div className="rejilla rejilla-kpi">
                        <Metrica t="Mensajes (30 d)" v={u.mensajes_30d} p={u.percentiles?.mensajes} />
                        <Metrica t="Reacciones (30 d)" v={u.reacciones_30d} p={u.percentiles?.reacciones} />
                        <Metrica t="Eventos asistidos" v={u.eventos_asistidos} p={u.percentiles?.eventos} />
                        <div className="tarjeta kpi">
                            <div className="kpi-titulo">Sentimiento promedio</div>
                            <div className="kpi-valor">{fmt.sent(u.sentimiento_promedio)}</div>
                            <div className="kpi-detalle"><InsigniaSentimiento valor={u.sentimiento_promedio} /></div>
                        </div>
                    </div>

                    <div className="rejilla rejilla-2-1">
                        <Tarjeta titulo="Interacciones registradas" subtitulo="Documentos válidos en Couchbase" fuente="Couchbase">
                            {!u.interacciones ? (
                                <div className="aviso-banda">Couchbase no está disponible; el resumen de interacciones no puede mostrarse.</div>
                            ) : u.interacciones.recientes.length === 0 ? (
                                <Vacio titulo="Sin interacciones válidas" texto="Este usuario no tiene interacciones en la colección principal." />
                            ) : (
                                <>
                                    <p className="muted" style={{ marginBottom: 12 }}>
                                        {fmt.n(u.interacciones.total)} interacciones · {fmt.n(u.interacciones.reacciones)} reacciones · sentimiento medio {fmt.sent(u.interacciones.sentimiento)}
                                    </p>
                                    <div className="tabla-contenedor" style={{ margin: "0 -18px -18px" }}>
                                        <table className="tabla">
                                            <thead><tr><th>Fecha</th><th>Canal</th><th>Tema</th><th>Texto</th><th>Sentimiento</th></tr></thead>
                                            <tbody>
                                                {u.interacciones.recientes.map(x => (
                                                    <tr key={x.id_interaccion}>
                                                        <td className="tabular" style={{ whiteSpace: "nowrap" }}>{fmt.fechaHora(x.timestamp)}</td>
                                                        <td>{x.canal}</td><td>{etiqueta(x.tema)}</td>
                                                        <td className="texto-celda">{x.texto}</td>
                                                        <td><InsigniaSentimiento valor={x.sentimiento} /></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </Tarjeta>
                        <Tarjeta titulo="Perfil" fuente="TiDB">
                            <dl className="lista-def">
                                <dt>Plataforma</dt><dd>{u.plataforma_principal}</dd>
                                <dt>Interés</dt><dd>{u.interes_principal}</dd>
                                <dt>Rango de edad</dt><dd>{u.rango_edad}</dd>
                                <dt>Especie (fursona)</dt><dd>{u.especie_fursona}</dd>
                                <dt>Comisiones compradas</dt><dd>{fmt.n(u.comisiones_compradas)}</dd>
                                <dt>Ubicación</dt>
                                <dd>{u.consentimiento_datos === "si"
                                    ? [u.ciudad, u.estado, u.pais].filter(Boolean).join(", ") || "—"
                                    : <span className="muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><MapPinOff size={14} /> Sin consentimiento: no se almacena</span>}
                                </dd>
                            </dl>
                        </Tarjeta>
                    </div>
                </>
            )}</Contenido>
        </>
    );
}

function Metrica({ t, v, p }: { t: string; v: number; p?: number }) {
    return (
        <div className="tarjeta kpi">
            <div className="kpi-titulo">{t}</div>
            <div className="kpi-valor">{fmt.n(v)}</div>
            {p !== undefined && (
                <>
                    <div className="medidor" role="meter" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`Percentil ${p}`}>
                        <div style={{ width: `${p}%` }} />
                    </div>
                    <div className="kpi-detalle">Supera al {p}% de la comunidad</div>
                </>
            )}
        </div>
    );
}
