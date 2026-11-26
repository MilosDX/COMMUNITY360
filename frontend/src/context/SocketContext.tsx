import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { WS_URL } from "../lib/config";
import { useAuth } from "./AuthContext";
import type { InstantaneaCouchbase, Interaccion } from "../lib/tipos";

/**
 * Una sola conexión Socket.IO por sesión:
 * - se crea al autenticarse y se cierra al salir (sin conexiones duplicadas),
 * - se autentica con el mismo JWT de la API,
 * - reconexión automática con espera exponencial,
 * - los componentes se suscriben con `useEventoSocket`, que limpia su listener al desmontar.
 */
export type EstadoSocket = "desconectado" | "conectando" | "conectado" | "reconectando" | "error";

export interface EventoInteraccion {
    tipo: "creada" | "actualizada" | "eliminada";
    id: string;
    interaccion?: Interaccion;
    campos?: string[];
    por: string;
    en: string;
}

interface ContextoSocket {
    estado: EstadoSocket;
    socket: Socket | null;
    instantanea: { metricas: InstantaneaCouchbase; en: string } | null;
    ultimoEvento: EventoInteraccion | null;
    reconexiones: number;
    error: string | null;
    suscribir: (fn: (e: EventoInteraccion) => void) => () => void;
}

const Contexto = createContext<ContextoSocket | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
    const { token, estado: estadoAuth } = useAuth();
    const [socket, setSocket] = useState<Socket | null>(null);
    const [estado, setEstado] = useState<EstadoSocket>("desconectado");
    const [instantanea, setInstantanea] = useState<ContextoSocket["instantanea"]>(null);
    const [ultimoEvento, setUltimoEvento] = useState<EventoInteraccion | null>(null);
    const [reconexiones, setReconexiones] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const oyentes = useRef(new Set<(e: EventoInteraccion) => void>());

    const suscribir = useCallback((fn: (e: EventoInteraccion) => void) => {
        oyentes.current.add(fn);
        return () => { oyentes.current.delete(fn); };
    }, []);

    const difundir = useCallback((e: EventoInteraccion) => {
        setUltimoEvento(e);
        oyentes.current.forEach(fn => fn(e));
    }, []);

    useEffect(() => {
        if (!token || estadoAuth !== "autenticado") return;

        const s = io(WS_URL, {
            auth: { token },
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10_000,
            randomizationFactor: 0.5,
            timeout: 15_000
        });
        setSocket(s);
        setEstado("conectando");
        let conectadoAntes = false;

        s.on("connect", () => {
            setEstado("conectado");
            setError(null);
            if (conectadoAntes) setReconexiones(n => n + 1); // las vistas recargan datos que pudieron perderse
            conectadoAntes = true;
        });
        s.on("disconnect", motivo => {
            // "io server disconnect": el servidor cerró la sesión; no se reintenta.
            setEstado(motivo === "io server disconnect" || motivo === "io client disconnect" ? "desconectado" : "reconectando");
        });
        s.io.on("reconnect_attempt", () => setEstado("reconectando"));
        s.on("connect_error", (e: Error & { data?: { codigo?: string } }) => {
            const codigo = e.data?.codigo;
            if (codigo && codigo.startsWith("TOKEN") || codigo === "CUENTA_INACTIVA") {
                setEstado("error");
                setError("Sesión no válida para tiempo real");
                s.disconnect();
            } else {
                setEstado("reconectando");
                setError("Sin conexión con el servidor de tiempo real");
            }
        });
        s.on("sesion:finalizada", () => setEstado("desconectado"));

        s.on("metricas:actualizadas", (d: { metricas: InstantaneaCouchbase; en: string }) => setInstantanea({ metricas: d.metricas, en: d.en }));
        s.on("interaccion:creada", (d: { interaccion: Interaccion; por: string; en: string }) =>
            difundir({ tipo: "creada", id: d.interaccion.id_interaccion, interaccion: d.interaccion, por: d.por, en: d.en }));
        s.on("interaccion:actualizada", (d: { interaccion: Interaccion; campos: string[]; por: string; en: string }) =>
            difundir({ tipo: "actualizada", id: d.interaccion.id_interaccion, interaccion: d.interaccion, campos: d.campos, por: d.por, en: d.en }));
        s.on("interaccion:eliminada", (d: { id_interaccion: string; interaccion: Interaccion; por: string; en: string }) =>
            difundir({ tipo: "eliminada", id: d.id_interaccion, interaccion: d.interaccion, por: d.por, en: d.en }));

        return () => {
            s.removeAllListeners();
            s.io.removeAllListeners();
            s.disconnect();
            setSocket(null);
            setEstado("desconectado");
            setInstantanea(null);
        };
    }, [token, estadoAuth, difundir]);

    const valor = useMemo(() => ({ estado, socket, instantanea, ultimoEvento, reconexiones, error, suscribir }),
        [estado, socket, instantanea, ultimoEvento, reconexiones, error, suscribir]);

    return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket() {
    const c = useContext(Contexto);
    if (!c) throw new Error("useSocket debe usarse dentro de SocketProvider");
    return c;
}

/** Ejecuta `fn` por cada evento de interacción; el listener se elimina al desmontar. */
// eslint-disable-next-line react-refresh/only-export-components
export function useEventoInteraccion(fn: (e: EventoInteraccion) => void) {
    const { suscribir } = useSocket();
    const ref = useRef(fn);
    useEffect(() => { ref.current = fn; });
    useEffect(() => suscribir(e => ref.current(e)), [suscribir]);
}

/** Medición de latencia mediante un mensaje cliente → servidor con acuse. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePingSocket() {
    const { socket } = useSocket();
    return useCallback(async () => {
        if (!socket?.connected) throw new Error("Sin conexión");
        const enviado = Date.now();
        await socket.timeout(5000).emitWithAck("latencia:ping", enviado);
        return Date.now() - enviado;
    }, [socket]);
}
