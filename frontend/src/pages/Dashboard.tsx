import { useEffect, useMemo } from "react";
import { Activity, AlertOctagon, Heart, MessageSquare, ShieldAlert, Sparkles, UserCheck, Users } from "lucide-react";
import { useApi } from "../lib/useApi";
import { useSocket } from "../context/SocketContext";
import { Contenido, Kpi, Tarjeta } from "../components/ui";
import { BarraSentimiento, BarrasHorizontales, BarrasVerticales, Dona, LineaTiempo, SentimientoPorTema } from "../components/charts/Graficas";
import { fmt } from "../lib/formato";
import type { Actividad, Canal, Eventos, Interes, Plataforma, ResumenGeneral, Respuesta, Sentimiento } from "../lib/tipos";

/**
 * Datos iniciales por REST. Las métricas de Couchbase se reemplazan en vivo
 * con el evento `metricas:actualizadas`; las de TiDB no cambian con las interacciones.
 */
export default function Dashboard() {
    const resumen = useApi<Respuesta<ResumenGeneral>>("/api/metricas/resumen");
    const plataformas = useApi<Respuesta<Plataforma[]>>("/api/metricas/plataformas");
    const intereses = useApi<Respuesta<Interes[]>>("/api/metricas/intereses");
    const canales = useApi<Respuesta<Canal[]>>("/api/metricas/canales");
    const sentimiento = useApi<Respuesta<Sentimiento>>("/api/metricas/sentimiento");
    const actividad = useApi<Respuesta<Actividad>>("/api/metricas/actividad");
    const eventos = useApi<Respuesta<Eventos>>("/api/metricas/eventos");
    const { instantanea, reconexiones, estado } = useSocket();

    // Actualización en vivo: solo las métricas afectadas por la escritura.
    useEffect(() => {
        if (!instantanea) return;
        const m = instantanea.metricas;
        resumen.establecer(p => p && { ...p, datos: { ...p.datos, interacciones: m.resumen, fuentes: { ...p.datos.fuentes, couchbase: "ok" } } });
        canales.establecer(() => ({ ok: true, datos: m.canales }));
        sentimiento.establecer(() => ({ ok: true, datos: m.sentimiento }));
        actividad.establecer(() => ({ ok: true, datos: m.actividad }));
        eventos.recargar(); // el conteo de RSVP depende de Couchbase
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [instantanea]);

    // Tras una reconexión se recargan las métricas de Couchbase por si hubo eventos perdidos.
    useEffect(() => {
        if (reconexiones === 0) return;
        resumen.recargar(); canales.recargar(); sentimiento.recargar(); actividad.recargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reconexiones]);

    const u = resumen.datos?.datos.usuarios;
    const i = resumen.datos?.datos.interacciones;
    const cbCaido = resumen.datos?.datos.fuentes.couchbase === "no_disponible";

    const donaIntereses = useMemo(
        () => intereses.datos?.datos.map(d => ({ nombre: d.interes, valor: d.usuarios })) ?? [],
        [intereses.datos]
    );

    return (
        <>
            <div className="cabecera-pagina">
                <div>
                    <h2>Panorama de la comunidad</h2>
                    <p>Métricas históricas desde TiDB Cloud y Couchbase Capella · {estado === "conectado" ? "actualización en vivo activa" : "tiempo real no disponible"}</p>
                </div>
                {instantanea && <span className="insignia info"><Sparkles size={12} /> Última actualización en vivo {fmt.fechaHora(instantanea.en)}</span>}
            </div>

            {cbCaido && (
                <div className="aviso-banda" role="alert"><AlertOctagon size={16} />
                    Couchbase no está disponible: las métricas de interacciones no pueden mostrarse. Los datos de usuarios (TiDB) siguen disponibles.
                </div>
            )}
            {resumen.error && !resumen.datos && <div className="aviso-banda critico" role="alert">{resumen.error.message}</div>}

            <div className="rejilla rejilla-kpi">
                <Kpi titulo="Usuarios totales" icono={<Users size={14} />} valor={u?.total} cargando={resumen.cargando}
                    detalle={u ? `${fmt.n(u.artistas)} artistas · ${fmt.n(u.sin_consentimiento)} sin consentimiento geográfico` : undefined} />
                <Kpi titulo="Usuarios activos" icono={<UserCheck size={14} />} valor={u?.activos} cargando={resumen.cargando}
                    detalle={u ? `${fmt.pct(u.porcentaje_activos)} · ${fmt.n(u.en_riesgo)} en riesgo · ${fmt.n(u.inactivos)} inactivos` : undefined} />
                <Kpi titulo="Interacciones válidas" icono={<MessageSquare size={14} />} valor={i?.validas} cargando={resumen.cargando}
                    detalle={i ? `${fmt.n(i.originales_etl)} del ETL · ${fmt.n(i.creadas_api)} vía API · ${fmt.n(i.usuarios_participantes)} usuarios` : cbCaido ? "Couchbase no disponible" : undefined} />
                <Kpi titulo="Registros en cuarentena" icono={<ShieldAlert size={14} />} valor={i?.cuarentena} cargando={resumen.cargando}
                    detalle={i ? "Referencias huérfanas (id_usuario inexistente)" : cbCaido ? "Couchbase no disponible" : undefined} />
                <Kpi titulo="Reacciones en interacciones" icono={<Heart size={14} />} valor={i?.reacciones} cargando={resumen.cargando}
                    detalle={i ? `${fmt.d(i.promedio_reacciones)} por interacción · sentimiento ${fmt.sent(i.sentimiento_promedio)}` : undefined} />
            </div>

            <Tarjeta titulo="Indicadores de participación (últimos 30 días)" subtitulo="Calculados sobre los 1,068 perfiles analíticos" fuente="TiDB">
                <Contenido estado={resumen}>{r => r.datos.usuarios ? (
                    <div className="rejilla rejilla-kpi">
                        <Indicador t="Mensajes (30 d)" v={fmt.n(r.datos.usuarios.mensajes_30d)} d={`${fmt.d(r.datos.usuarios.promedio_mensajes)} por usuario`} />
                        <Indicador t="Reacciones (30 d)" v={fmt.n(r.datos.usuarios.reacciones_30d)} d={`${fmt.d(r.datos.usuarios.promedio_reacciones)} por usuario`} />
                        <Indicador t="Participación promedio" v={fmt.d(r.datos.usuarios.participacion_promedio)} d="mensajes + reacciones por usuario" />
                        <Indicador t="Eventos asistidos" v={fmt.d(r.datos.usuarios.promedio_eventos)} d="promedio por usuario" />
                        <Indicador t="Sentimiento promedio" v={fmt.sent(r.datos.usuarios.sentimiento_promedio)} d="escala −1 a 1" />
                    </div>
                ) : null}</Contenido>
            </Tarjeta>

            <div className="rejilla rejilla-2-1">
                <Tarjeta titulo="Actividad temporal" subtitulo="Interacciones válidas por día (UTC)" fuente="Couchbase"
                    acciones={estado === "conectado" ? <span className="insignia ok"><span className="punto" />En vivo</span> : undefined}>
                    <Contenido estado={actividad} vacio={d => d.datos.por_dia.length === 0}>{d => <LineaTiempo datos={d.datos.por_dia} />}</Contenido>
                </Tarjeta>
                <Tarjeta titulo="Sentimiento de las interacciones" subtitulo="Negativo < −0.2 ≤ neutral ≤ 0.2 < positivo" fuente="Couchbase">
                    <Contenido estado={sentimiento}>{d => (
                        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                            <div>
                                <div className="kpi-valor">{fmt.sent(d.datos.promedio)}</div>
                                <div className="kpi-detalle">Sentimiento medio de {fmt.n(d.datos.distribucion.reduce((s, x) => s + x.interacciones, 0))} interacciones</div>
                            </div>
                            <BarraSentimiento distribucion={d.datos.distribucion} />
                        </div>
                    )}</Contenido>
                </Tarjeta>
            </div>

            <div className="rejilla rejilla-2">
                <Tarjeta titulo="Usuarios por plataforma principal" fuente="TiDB">
                    <Contenido estado={plataformas} vacio={d => !d.datos.length}>{d => (
                        <BarrasHorizontales datos={d.datos} categoria="plataforma" valor="usuarios" nombreValor="Usuarios"
                            extra={x => [{ nombre: "Activos", valor: fmt.n(x.activos) }, { nombre: "Mensajes 30 d", valor: fmt.n(x.mensajes) },
                            { nombre: "Participación media", valor: fmt.d(x.participacion_promedio) }]} />
                    )}</Contenido>
                </Tarjeta>
                <Tarjeta titulo="Distribución de intereses" subtitulo="Interés principal declarado" fuente="TiDB">
                    <Contenido estado={intereses} vacio={d => !d.datos.length}>{() => (
                        <Dona datos={donaIntereses} nombreValor="Usuarios"
                            centro={{ valor: fmt.n(donaIntereses.reduce((s, d) => s + d.valor, 0)), texto: "usuarios" }} />
                    )}</Contenido>
                </Tarjeta>
            </div>

            <div className="rejilla rejilla-2">
                <Tarjeta titulo="Interacciones por canal" fuente="Couchbase">
                    <Contenido estado={canales} vacio={d => !d.datos.length}>{d => (
                        <BarrasVerticales datos={d.datos} categoria="canal" valor="interacciones" nombreValor="Interacciones" color="#00a888"
                            extra={x => [{ nombre: "Reacciones", valor: fmt.n(x.reacciones) }, { nombre: "Sentimiento medio", valor: fmt.sent(x.sentimiento_promedio) }]} />
                    )}</Contenido>
                </Tarjeta>
                <Tarjeta titulo="Sentimiento medio por tema" subtitulo="Azul = positivo · rojo = negativo" fuente="Couchbase">
                    <Contenido estado={sentimiento} vacio={d => !d.datos.por_tema.length}>{d => <SentimientoPorTema datos={d.datos.por_tema} />}</Contenido>
                </Tarjeta>
            </div>
            <Tarjeta titulo="Participación en eventos" subtitulo="Asistencia declarada (TiDB) y RSVP / tema eventos en interacciones (Couchbase)" fuente="TiDB + Couchbase">
                <Contenido estado={eventos}>{({ datos: e }) => (
                    <div className="rejilla rejilla-2-1">
                        <div>
                            <div className="kpi-titulo" style={{ marginBottom: 4 }}>Usuarios según eventos asistidos</div>
                            <BarrasVerticales datos={e.usuarios.distribucion} categoria="eventos" valor="usuarios" nombreValor="Usuarios" alto={220} />
                        </div>
                        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
                            <Indicador t="Asistencias totales" v={fmt.n(e.usuarios.asistencias_totales)} d={`máximo ${fmt.n(e.usuarios.maximo_por_usuario)} por usuario`} />
                            <Indicador t="Usuarios con asistencia" v={fmt.n(e.usuarios.usuarios_con_asistencia)} d={`${fmt.pct(e.usuarios.porcentaje_con_asistencia)} de la comunidad`} />
                            <Indicador t="RSVP en interacciones" v={e.interacciones ? fmt.n(e.interacciones.rsvp) : "—"}
                                d={e.interacciones ? `${fmt.n(e.interacciones.tema_eventos)} interacciones del tema eventos` : "Couchbase no disponible"} />
                        </div>
                    </div>
                )}</Contenido>
            </Tarjeta>
            <p className="tenue" style={{ fontSize: 12 }}>
                <Activity size={12} style={{ verticalAlign: -2 }} /> Las altas, cambios y bajas de interacciones se realizan exclusivamente desde la API (Postman) y se reflejan aquí automáticamente.
            </p>
        </>
    );
}

function Indicador({ t, v, d }: { t: string; v: string; d: string }) {
    return (
        <div>
            <div className="kpi-titulo">{t}</div>
            <div style={{ fontSize: 22, fontWeight: 650 }}>{v}</div>
            <div className="kpi-detalle">{d}</div>
        </div>
    );
}
