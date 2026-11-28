import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Activity, Eye, EyeOff, LogIn, Lock, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";

export default function Login() {
    const { iniciarSesion, estado, motivoSalida } = useAuth();
    const navegar = useNavigate();
    const loc = useLocation();
    const [usuario, setUsuario] = useState("");
    const [password, setPassword] = useState("");
    const [ver, setVer] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tocado, setTocado] = useState(false);

    const destino = (loc.state as { desde?: string } | null)?.desde ?? "/";
    if (estado === "autenticado") return <Navigate to={destino} replace />;

    const errUsuario = tocado && !usuario.trim() ? "Ingresa tu usuario o correo" : null;
    const errPassword = tocado && !password ? "Ingresa tu contraseña" : null;

    async function enviar(e: FormEvent) {
        e.preventDefault();
        setTocado(true);
        if (!usuario.trim() || !password) return;
        setEnviando(true);
        setError(null);
        try {
            await iniciarSesion(usuario.trim(), password);
            navegar(destino, { replace: true });
        } catch (err) {
            if (err instanceof ApiError) {
                setError(
                    err.estado === 401 ? "Usuario o contraseña incorrectos."
                        : err.estado === 429 ? "Demasiados intentos. Espera unos minutos."
                            : err.estado === 0 ? "No se pudo conectar con el servidor."
                                : err.message
                );
            } else setError("Ocurrió un error inesperado.");
            setPassword("");
        } finally {
            setEnviando(false);
        }
    }

    return (
        <div className="login">
            <div className="tarjeta login-caja">
                <div className="marca" style={{ padding: 0 }}>
                    <div className="marca-logo"><Activity size={18} color="var(--acento)" /></div>
                    <div><b>COMMUNITY 360</b><small>Analítica en la nube</small></div>
                </div>
                <div>
                    <h1>Iniciar sesión</h1>
                    <p className="muted" style={{ marginTop: 4 }}>Dashboard analítico de comunidades virtuales en tiempo real.</p>
                </div>

                {motivoSalida && !error && <div className="aviso-banda info" role="status">{motivoSalida}</div>}
                {error && <div className="aviso-banda critico" role="alert">{error}</div>}

                <form onSubmit={enviar} noValidate>
                    <div className="campo">
                        <label htmlFor="usuario">Usuario o correo</label>
                        <div className="entrada-icono">
                            <User size={16} />
                            <input id="usuario" className="entrada" autoComplete="username" autoFocus value={usuario}
                                onChange={e => setUsuario(e.target.value)} aria-invalid={!!errUsuario} maxLength={150} />
                        </div>
                        {errUsuario && <span className="error-campo">{errUsuario}</span>}
                    </div>
                    <div className="campo">
                        <label htmlFor="password">Contraseña</label>
                        <div className="entrada-icono">
                            <Lock size={16} />
                            <input id="password" className="entrada" type={ver ? "text" : "password"} autoComplete="current-password"
                                value={password} onChange={e => setPassword(e.target.value)} aria-invalid={!!errPassword}
                                style={{ paddingRight: 40 }} maxLength={200} />
                            <button type="button" className="btn btn-fantasma btn-icono btn-sm" style={{ position: "absolute", right: 3 }}
                                onClick={() => setVer(v => !v)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}>
                                {ver ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                        {errPassword && <span className="error-campo">{errPassword}</span>}
                    </div>
                    <button type="submit" className="btn btn-primario" disabled={enviando} style={{ height: 40 }}>
                        {enviando ? "Verificando…" : <><LogIn size={16} /> Entrar</>}
                    </button>
                </form>
                <p className="tenue" style={{ fontSize: 12 }}>No hay registro público: las cuentas las asigna el administrador.</p>
            </div>
        </div>
    );
}
