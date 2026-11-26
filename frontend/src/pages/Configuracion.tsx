import { useState } from "react";
import { Database, LogOut, RefreshCw, ShieldCheck, Wifi } from "lucide-react";
import { useApi } from "../lib/useApi";
import { useAuth } from "../context/AuthContext";
import { usePingSocket, useSocket } from "../context/SocketContext";
import { IndicadorConexion } from "../components/Conexion";
import { Contenido, Tarjeta } from "../components/ui";
import { etiqueta, fmt } from "../lib/formato";
import { API_URL, WS_URL } from "../lib/config";
import type { Cuenta } from "../lib/tipos";

interface Salud {
    ok: boolean; status: string; entorno: string;
    bases: { tidb: { estado: string; latencia_ms?: number }; couchbase: { estado: string; latencia_ms?: number } };
    websocket: { clientes: number }; timestamp: string;
}

export default function Configuracion() {
    const { cerrarSesion } = useAuth();
    const yo = useApi<{ usuario: Cuenta; sesion: { expira_en: string } }>("/api/auth/me");
    const salud = useApi<Salud>("/api/health");
    const { estado, reconexiones } = useSocket();
    const ping = usePingSocket();
    const [latencia, setLatencia] = useState<string | null>(null);
    const [saliendo, setSaliendo] = useState(false);

    async function medir() {
        try { setLatencia(`${await ping()} ms`); } catch { setLatencia("sin respuesta"); }
    }

    return (
        <>
            <div className="cabecera-pagina"><div><h2>Cuenta y sesión</h2><p>Información de la cuenta autenticada y estado de los servicios.</p></div></div>
            <div className="rejilla rejilla-3">
                <Tarjeta titulo={<Titulo i={<ShieldCheck size={16} />} t="Cuenta" />} fuente="TiDB">
                    <Contenido estado={yo}>{d => (
                        <dl className="lista-def">
                            <dt>Usuario</dt><dd><b>{d.usuario.nombre}</b></dd>
                            <dt>Correo</dt><dd>{d.usuario.correo}</dd>
                            <dt>Rol</dt><dd><span className={`insignia ${d.usuario.rol === "administrador" ? "info" : ""}`}>{etiqueta(d.usuario.rol)}</span></dd>
                            <dt>Permisos</dt><dd className="muted">{d.usuario.rol === "administrador" ? "Consulta completa y operaciones administrativas vía API" : "Consulta de métricas e información histórica (sin modificaciones)"}</dd>
                            <dt>Cuenta creada</dt><dd>{fmt.fechaHora(d.usuario.fecha_creacion)}</dd>
                            <dt>Último acceso</dt><dd>{fmt.fechaHora(d.usuario.ultimo_acceso)}</dd>
                            <dt>Sesión expira</dt><dd>{fmt.fechaHora(d.sesion.expira_en)}</dd>
                        </dl>
                    )}</Contenido>
                    <button className="btn" style={{ marginTop: 18 }} disabled={saliendo} onClick={() => { setSaliendo(true); void cerrarSesion(); }}>
                        <LogOut size={16} /> {saliendo ? "Cerrando…" : "Cerrar sesión"}
                    </button>
                    <p className="tenue" style={{ fontSize: 12, marginTop: 8 }}>Al cerrar sesión el token se revoca en el servidor y se cierra la conexión en tiempo real.</p>
                </Tarjeta>

                <Tarjeta titulo={<Titulo i={<Database size={16} />} t="Backend y bases de datos" />}
                    acciones={<button className="btn btn-sm btn-fantasma" onClick={salud.recargar} aria-label="Actualizar estado"><RefreshCw size={14} /></button>}>
                    <Contenido estado={salud}>{s => (
                        <dl className="lista-def">
                            <dt>API</dt><dd><span className={`insignia ${s.ok ? "ok" : "aviso"}`}><span className="punto" />{s.ok ? "Operativa" : "Degradada"}</span></dd>
                            <dt>TiDB Cloud</dt><dd><Servicio s={s.bases.tidb} /></dd>
                            <dt>Couchbase Capella</dt><dd><Servicio s={s.bases.couchbase} /></dd>
                            <dt>Entorno</dt><dd>{s.entorno}</dd>
                            <dt>Clientes en vivo</dt><dd className="tabular">{s.websocket.clientes}</dd>
                            <dt>Comprobado</dt><dd>{fmt.fechaHora(s.timestamp)}</dd>
                            <dt>URL API</dt><dd className="mono" style={{ wordBreak: "break-all" }}>{API_URL}</dd>
                        </dl>
                    )}</Contenido>
                </Tarjeta>

                <Tarjeta titulo={<Titulo i={<Wifi size={16} />} t="Tiempo real (WebSocket)" />}>
                    <dl className="lista-def">
                        <dt>Estado</dt><dd><IndicadorConexion /></dd>
                        <dt>Reconexiones</dt><dd className="tabular">{reconexiones}</dd>
                        <dt>Latencia</dt><dd className="tabular">{latencia ?? "—"}</dd>
                        <dt>Servidor</dt><dd className="mono" style={{ wordBreak: "break-all" }}>{WS_URL}</dd>
                    </dl>
                    <button className="btn btn-sm" style={{ marginTop: 16 }} disabled={estado !== "conectado"} onClick={() => void medir()}>
                        Medir latencia (ping/ack)
                    </button>
                </Tarjeta>
            </div>
        </>
    );
}

const Titulo = ({ i, t }: { i: React.ReactNode; t: string }) => <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>{i}{t}</span>;

function Servicio({ s }: { s: { estado: string; latencia_ms?: number } }) {
    return s.estado === "ok"
        ? <span className="insignia ok"><span className="punto" />Conectado · {s.latencia_ms} ms</span>
        : <span className="insignia critico"><span className="punto" />No disponible</span>;
}
