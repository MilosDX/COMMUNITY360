import { useState } from "react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { Activity, Database, LayoutDashboard, LogOut, Menu, MessagesSquare, Settings, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { IndicadorConexion, Notificaciones } from "./Conexion";
import { Cargando } from "./ui";
import { etiqueta } from "../lib/formato";

const NAV = [
    { a: "/", t: "Dashboard", i: LayoutDashboard },
    { a: "/usuarios", t: "Usuarios", i: Users },
    { a: "/interacciones", t: "Interacciones", i: MessagesSquare },
    { a: "/calidad", t: "Calidad de datos", i: Database },
    { a: "/configuracion", t: "Cuenta y sesión", i: Settings }
];

/** Protege las rutas privadas: sin sesión → /login (recordando el destino). */
export function RutaPrivada() {
    const { estado } = useAuth();
    const loc = useLocation();
    if (estado === "verificando") return <div className="login"><Cargando texto="Verificando sesión…" /></div>;
    if (estado !== "autenticado") return <Navigate to="/login" replace state={{ desde: loc.pathname }} />;
    return <Layout />;
}

function Layout() {
    const { cuenta, cerrarSesion } = useAuth();
    const [abierta, setAbierta] = useState(false);
    const loc = useLocation();
    const actual = NAV.find(n => (n.a === "/" ? loc.pathname === "/" : loc.pathname.startsWith(n.a)));

    return (
        <div className="app">
            <aside className={`lateral ${abierta ? "abierta" : ""}`} aria-label="Navegación principal">
                <div className="marca">
                    <div className="marca-logo"><Activity size={18} color="var(--acento)" /></div>
                    <div><b>COMMUNITY 360</b><small>Analítica en la nube</small></div>
                </div>
                {NAV.map(n => (
                    <NavLink key={n.a} to={n.a} end={n.a === "/"} className={({ isActive }) => `nav-item ${isActive ? "activo" : ""}`}
                        onClick={() => setAbierta(false)}>
                        <n.i size={18} /> {n.t}
                    </NavLink>
                ))}
                <div className="lateral-pie">
                    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--tinta-2)" }}>
                        <ShieldCheck size={14} /> {cuenta?.nombre}
                    </div>
                    <div style={{ marginTop: 2 }}>{etiqueta(cuenta?.rol)}</div>
                    <button className="btn btn-fantasma btn-sm" style={{ marginTop: 10, paddingLeft: 0 }} onClick={() => void cerrarSesion()}>
                        <LogOut size={14} /> Cerrar sesión
                    </button>
                </div>
            </aside>
            {abierta && <div className="velo" onClick={() => setAbierta(false)} />}

            <div className="principal">
                <header className="superior">
                    <button className="btn btn-icono btn-fantasma btn-menu" onClick={() => setAbierta(true)} aria-label="Abrir menú">
                        <Menu size={20} />
                    </button>
                    <h1>{actual?.t ?? "COMMUNITY 360"}</h1>
                    <div className="espaciador" />
                    <IndicadorConexion />
                    <span className="insignia oculto-movil" title="Rol de la cuenta">{etiqueta(cuenta?.rol)}</span>
                </header>
                <main className="contenido">
                    <Outlet />
                </main>
            </div>
            <Notificaciones />
        </div>
    );
}
