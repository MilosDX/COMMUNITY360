import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { SocketProvider } from "./context/SocketContext";
import { RutaPrivada } from "./components/Layout";
import { Cargando } from "./components/ui";
import Login from "./pages/Login";

// Carga diferida por pantalla para reducir el bundle inicial.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Usuarios = lazy(() => import("./pages/Usuarios"));
const PerfilUsuario = lazy(() => import("./pages/PerfilUsuario"));
const Interacciones = lazy(() => import("./pages/Interacciones"));
const Calidad = lazy(() => import("./pages/Calidad"));
const Configuracion = lazy(() => import("./pages/Configuracion"));

export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <SocketProvider>
                    <Suspense fallback={<Cargando alto={400} />}>
                        <Routes>
                            <Route path="/login" element={<Login />} />
                            <Route element={<RutaPrivada />}>
                                <Route index element={<Dashboard />} />
                                <Route path="usuarios" element={<Usuarios />} />
                                <Route path="usuarios/:id" element={<PerfilUsuario />} />
                                <Route path="interacciones" element={<Interacciones />} />
                                <Route path="calidad" element={<Calidad />} />
                                <Route path="configuracion" element={<Configuracion />} />
                                <Route path="*" element={<NoEncontrada />} />
                            </Route>
                        </Routes>
                    </Suspense>
                </SocketProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}

function NoEncontrada() {
    return (
        <div className="estado">
            <h4>Página no encontrada</h4>
            <Link to="/" className="btn btn-sm">Ir al dashboard</Link>
        </div>
    );
}
