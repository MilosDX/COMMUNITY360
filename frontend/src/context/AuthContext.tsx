import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, establecerToken, registrarNoAutorizado } from "../lib/api";
import type { Cuenta } from "../lib/tipos";

/**
 * Sesión del cliente.
 * - El JWT se guarda en sessionStorage (se borra al cerrar la pestaña) y en memoria.
 * - Al iniciar, la sesión guardada se valida con GET /api/auth/me.
 * - El logout llama a POST /api/auth/logout, que revoca el token EN EL SERVIDOR,
 *   y después elimina la copia local.
 */
const CLAVE = "c360.sesion";

interface ContextoAuth {
    token: string | null;
    cuenta: Cuenta | null;
    estado: "verificando" | "autenticado" | "anonimo";
    motivoSalida: string | null;
    iniciarSesion: (usuario: string, password: string) => Promise<void>;
    cerrarSesion: () => Promise<void>;
    esAdmin: boolean;
}

const Contexto = createContext<ContextoAuth | null>(null);

const MOTIVOS: Record<string, string> = {
    TOKEN_EXPIRADO: "Tu sesión expiró. Inicia sesión nuevamente.",
    TOKEN_REVOCADO: "La sesión fue cerrada.",
    CUENTA_INACTIVA: "La cuenta fue desactivada.",
    TOKEN_INVALIDO: "La sesión no es válida. Inicia sesión nuevamente."
};

function leerGuardada(): { token: string; cuenta: Cuenta } | null {
    try {
        const crudo = sessionStorage.getItem(CLAVE);
        return crudo ? JSON.parse(crudo) : null;
    } catch {
        return null;
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const guardada = leerGuardada();
    const [token, setToken] = useState<string | null>(guardada?.token ?? null);
    const [cuenta, setCuenta] = useState<Cuenta | null>(guardada?.cuenta ?? null);
    const [estado, setEstado] = useState<ContextoAuth["estado"]>(guardada ? "verificando" : "anonimo");
    const [motivoSalida, setMotivoSalida] = useState<string | null>(null);

    if (token) establecerToken(token);

    const limpiar = useCallback((motivo: string | null) => {
        establecerToken(null);
        try { sessionStorage.removeItem(CLAVE); } catch { /* almacenamiento no disponible */ }
        setToken(null);
        setCuenta(null);
        setEstado("anonimo");
        setMotivoSalida(motivo);
    }, []);

    // Cualquier 401 de la API cierra la sesión local con un mensaje claro.
    useEffect(() => {
        registrarNoAutorizado(codigo => limpiar(MOTIVOS[codigo] ?? "Tu sesión ya no es válida."));
        return () => registrarNoAutorizado(null);
    }, [limpiar]);

    // Validar una sesión restaurada.
    useEffect(() => {
        if (estado !== "verificando") return;
        api<{ usuario: Cuenta }>("/api/auth/me")
            .then(r => { setCuenta(r.usuario); setEstado("autenticado"); })
            .catch(e => {
                // Sin conexión: se mantiene la sesión y la interfaz mostrará el error de conexión.
                if (e?.estado === 0) setEstado("autenticado");
                else limpiar(null);
            });
    }, [estado, limpiar]);

    const iniciarSesion = useCallback(async (usuario: string, password: string) => {
        const r = await api<{ token: string; usuario: Cuenta }>("/api/auth/login", {
            metodo: "POST", cuerpo: { usuario, password }, sinAuth: true
        });
        establecerToken(r.token);
        try { sessionStorage.setItem(CLAVE, JSON.stringify({ token: r.token, cuenta: r.usuario })); } catch { /* sin almacenamiento */ }
        setToken(r.token);
        setCuenta(r.usuario);
        setMotivoSalida(null);
        setEstado("autenticado");
    }, []);

    const cerrarSesion = useCallback(async () => {
        try { await api("/api/auth/logout", { metodo: "POST" }); } catch { /* se limpia igualmente */ }
        limpiar("Cerraste sesión correctamente.");
    }, [limpiar]);

    const valor = useMemo<ContextoAuth>(() => ({
        token, cuenta, estado, motivoSalida, iniciarSesion, cerrarSesion,
        esAdmin: cuenta?.rol === "administrador"
    }), [token, cuenta, estado, motivoSalida, iniciarSesion, cerrarSesion]);

    return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const c = useContext(Contexto);
    if (!c) throw new Error("useAuth debe usarse dentro de AuthProvider");
    return c;
}
