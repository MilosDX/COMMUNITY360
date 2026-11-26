import { AlertOctagon, CheckCircle2, Lock, ShieldCheck, XCircle } from "lucide-react";
import { useApi } from "../lib/useApi";
import { useAuth } from "../context/AuthContext";
import { Contenido, Paginacion, Tarjeta } from "../components/ui";
import { BarrasVerticales } from "../components/charts/Graficas";
import { fmt } from "../lib/formato";
import type { CalidadDatos, Lista, Respuesta } from "../lib/tipos";
import { useState } from "react";

export default function Calidad() {
    const calidad = useApi<Respuesta<CalidadDatos>>("/api/metricas/calidad-datos");
    const { esAdmin } = useAuth();

    return (
        <>
            <div className="cabecera-pagina">
                <div>
                    <h2>Calidad de datos</h2>
                    <p>Resultado del ETL (Fase 2) verificado contra el estado actual de TiDB y Couchbase.</p>
                </div>
            </div>

            <Contenido estado={calidad} alto={400}>{({ datos: c }) => {
                const i = c.interacciones;
                return (
                    <>
                        {!i && (
                            <div className="aviso-banda" role="alert"><AlertOctagon size={16} />
                                Couchbase no está disponible: se muestran solo los datos de TiDB (usuarios, bitácora y privacidad).
                            </div>
                        )}
                        <div className="rejilla rejilla-kpi">
                            <Dato t="Interacciones originales" v={i ? fmt.n(i.originales) : "—"} d="Registros del CSV (válidas ETL + cuarentena)" />
                            <Dato t="Válidas (ETL)" v={i ? fmt.n(i.validas_etl) : "—"} d="Relacionadas con usuarios existentes" />
                            <Dato t="Huérfanas en cuarentena" v={i ? fmt.n(i.huerfanas_cuarentena) : "—"} d={i ? `${fmt.n(i.usuarios_referenciados_inexistentes)} id_usuario inexistentes` : "Couchbase no disponible"} />
                            <Dato t="Porcentaje de validez" v={i ? fmt.pct(i.porcentaje_validez) : "—"} d="válidas ETL / originales" />
                            <Dato t="Usuarios cargados" v={fmt.n(c.usuarios.aceptados)} d={`${fmt.n(c.usuarios.recibidos)} recibidos · ${fmt.n(c.usuarios.rechazados)} rechazados`} />
                        </div>

                        {i && (
                        <div className="rejilla rejilla-2">
                            <Tarjeta titulo="Interacciones: válidas vs. cuarentena" fuente="Couchbase">
                                <div className="barra-pila" style={{ height: 22, marginTop: 4 }} role="img"
                                    aria-label={`${i.validas_etl} válidas y ${i.huerfanas_cuarentena} en cuarentena`}>
                                    <div style={{ flexGrow: i.validas_etl, background: "var(--s3)" }} />
                                    <div style={{ flexGrow: i.huerfanas_cuarentena, background: "var(--otros)" }} />
                                </div>
                                <div className="leyenda" style={{ justifyContent: "space-between" }}>
                                    <span><i style={{ background: "var(--s3)" }} />Válidas <b className="tabular" style={{ color: "var(--tinta)" }}>{fmt.n(i.validas_etl)}</b></span>
                                    <span><i style={{ background: "var(--otros)" }} />Cuarentena <b className="tabular" style={{ color: "var(--tinta)" }}>{fmt.n(i.huerfanas_cuarentena)}</b></span>
                                </div>
                                <dl className="lista-def" style={{ marginTop: 18 }}>
                                    <dt>Válidas actuales</dt><dd className="tabular">{fmt.n(i.validas_actuales)} ({fmt.n(i.creadas_api)} creadas vía API)</dd>
                                    <dt>IDs únicos</dt><dd>{i.ids_unicos_validas === i.validas_actuales ? <Ok t="Sin duplicados" /> : <Mal t="Hay identificadores duplicados" />}</dd>
                                    <dt>Usuarios sin consentimiento</dt><dd className="tabular">{fmt.n(c.usuarios.sin_consentimiento)}</dd>
                                </dl>
                            </Tarjeta>
                            <Tarjeta titulo="Registros en cuarentena por canal" subtitulo="Solo conteos agregados" fuente="Couchbase">
                                <BarrasVerticales datos={i.cuarentena_por_canal} categoria="canal" valor="registros" nombreValor="Registros" color="#5b6878" alto={230} />
                            </Tarjeta>
                        </div>
                        )}

                        <Tarjeta titulo={<span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><ShieldCheck size={16} /> Política de privacidad geográfica</span>} fuente="TiDB + Couchbase">
                            <p className="muted" style={{ maxWidth: 900 }}>{c.politica_privacidad.descripcion}</p>
                            <dl className="lista-def" style={{ marginTop: 14 }}>
                                <dt>Usuarios sin consentimiento con ubicación</dt>
                                <dd>{c.usuarios.sin_consentimiento_con_ubicacion === 0 ? <Ok t="0 — política cumplida" /> : <Mal t={`${c.usuarios.sin_consentimiento_con_ubicacion} registros`} />}</dd>
                                <dt>Cuarentena con ubicación</dt>
                                <dd>{!i ? <span className="muted">No verificable (Couchbase no disponible)</span> : i.cuarentena_con_ubicacion === 0 ? <Ok t="0 — política cumplida" /> : <Mal t={`${i.cuarentena_con_ubicacion} documentos`} />}</dd>
                            </dl>
                        </Tarjeta>

                        <Tarjeta titulo="Bitácora de importación ETL" fuente="TiDB">
                            <div className="tabla-contenedor" style={{ margin: "0 -18px -18px" }}>
                                <table className="tabla">
                                    <thead><tr><th>ID</th><th>Archivo</th><th>Inicio</th><th>Fin</th><th className="num">Recibidos</th><th className="num">Aceptados</th><th className="num">Transformados</th><th className="num">Rechazados</th><th>Estado</th><th>Observaciones</th></tr></thead>
                                    <tbody>
                                        {c.bitacora.map(b => (
                                            <tr key={b.id_carga}>
                                                <td className="num">{b.id_carga}</td><td className="mono">{b.archivo_origen}</td>
                                                <td className="tabular">{fmt.fechaHora(b.fecha_inicio)}</td><td className="tabular">{fmt.fechaHora(b.fecha_fin)}</td>
                                                <td className="num">{fmt.n(b.recibidos)}</td><td className="num">{fmt.n(b.aceptados)}</td>
                                                <td className="num">{fmt.n(b.transformados)}</td><td className="num">{fmt.n(b.rechazados)}</td>
                                                <td><span className="insignia ok"><CheckCircle2 size={12} />{b.estado_carga}</span></td>
                                                <td className="muted">{b.observaciones}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <p className="tenue" style={{ fontSize: 12, marginTop: 30 }}>
                                Transformados = usuarios a los que se retiró la ubicación por falta de consentimiento. La carga de Couchbase se verificó con el reporte del ETL (207 válidas / 793 en cuarentena).
                            </p>
                        </Tarjeta>
                    </>
                );
            }}</Contenido>

            {esAdmin ? <CuarentenaAdmin /> : (
                <div className="aviso-banda info"><Lock size={16} /> El detalle de registros en cuarentena está restringido al rol administrador. Tu rol solo puede consultar los conteos agregados.</div>
            )}
        </>
    );
}

function CuarentenaAdmin() {
    const [pagina, setPagina] = useState(1);
    const datos = useApi<Lista<{ id_interaccion: string; id_usuario: string; timestamp: string; canal: string; tipo: string; tema: string; motivo: string }>>(
        `/api/interacciones/cuarentena?pagina=${pagina}&limite=10`);
    return (
        <Tarjeta titulo="Registros en cuarentena (administrador)" subtitulo="Campos mínimos de auditoría: sin texto ni ubicación" fuente="Couchbase">
            <Contenido estado={datos}>{d => (
                <div style={{ margin: "0 -18px -18px" }}>
                    <div className="tabla-contenedor">
                        <table className="tabla">
                            <thead><tr><th>ID</th><th>Usuario referenciado</th><th>Fecha</th><th>Canal</th><th>Tipo</th><th>Motivo</th></tr></thead>
                            <tbody>{d.datos.map(x => (
                                <tr key={x.id_interaccion}><td className="mono">{x.id_interaccion}</td><td className="mono">{x.id_usuario}</td>
                                    <td className="tabular">{fmt.fechaHora(x.timestamp)}</td><td>{x.canal}</td><td>{x.tipo}</td><td className="muted">{x.motivo}</td></tr>
                            ))}</tbody>
                        </table>
                    </div>
                    <Paginacion p={d.paginacion} cambiar={setPagina} />
                </div>
            )}</Contenido>
        </Tarjeta>
    );
}

function Dato({ t, v, d }: { t: string; v: string; d: string }) {
    return <div className="tarjeta kpi"><div className="kpi-titulo">{t}</div><div className="kpi-valor">{v}</div><div className="kpi-detalle">{d}</div></div>;
}
const Ok = ({ t }: { t: string }) => <span className="insignia ok"><CheckCircle2 size={12} />{t}</span>;
const Mal = ({ t }: { t: string }) => <span className="insignia critico"><XCircle size={12} />{t}</span>;
