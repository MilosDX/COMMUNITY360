import { useEffect, useState } from "react";
import { CheckCircle2, Pencil, PlusCircle, Trash2, X } from "lucide-react";
import { useEventoInteraccion, useSocket, type EventoInteraccion } from "../context/SocketContext";

const TEXTO = {
    conectado: { t: "En vivo", c: "ok" },
    conectando: { t: "Conectando…", c: "info" },
    reconectando: { t: "Reconectando…", c: "aviso" },
    desconectado: { t: "Desconectado", c: "critico" },
    error: { t: "Error de sesión", c: "critico" }
} as const;

/** Indicador del estado del WebSocket (texto + punto; nunca solo color). */
export function IndicadorConexion() {
    const { estado, error } = useSocket();
    const e = TEXTO[estado];
    return (
        <span className={`insignia ${e.c}`} role="status" aria-live="polite" title={error ?? `WebSocket: ${estado}`}>
            <span className={`punto ${estado !== "conectado" ? "pulso" : ""}`} />
            {e.t}
        </span>
    );
}

interface Toast extends EventoInteraccion { clave: number }

/** Notificaciones de los cambios recibidos por WebSocket. */
export function Notificaciones() {
    const [toasts, setToasts] = useState<Toast[]>([]);

    useEventoInteraccion(e => {
        const clave = Date.now() + Math.random();
        setToasts(t => [...t.slice(-3), { ...e, clave }]);
    });

    useEffect(() => {
        if (!toasts.length) return;
        const t = setTimeout(() => setToasts(l => l.slice(1)), 6000);
        return () => clearTimeout(t);
    }, [toasts]);

    return (
        <div className="toasts" aria-live="polite">
            {toasts.map(t => {
                const Icono = t.tipo === "creada" ? PlusCircle : t.tipo === "actualizada" ? Pencil : Trash2;
                const titulo = t.tipo === "creada" ? "Interacción creada" : t.tipo === "actualizada" ? "Interacción actualizada" : "Interacción eliminada";
                return (
                    <div key={t.clave} className={`toast ${t.tipo}`}>
                        <Icono size={18} />
                        <div style={{ flex: 1 }}>
                            <b>{titulo}</b>
                            <span className="mono">{t.id}</span>
                            <div className="tenue" style={{ fontSize: 12 }}>
                                {t.interaccion?.canal ?? ""}{t.campos?.length ? ` · campos: ${t.campos.join(", ")}` : ""} · por {t.por}
                            </div>
                        </div>
                        <CheckCircle2 size={16} color="var(--ok-texto)" aria-label="Sincronizado" />
                        <button className="btn-fantasma btn btn-sm btn-icono" style={{ width: 24, height: 24 }}
                            onClick={() => setToasts(l => l.filter(x => x.clave !== t.clave))} aria-label="Cerrar notificación">
                            <X size={14} />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
