/** URLs del backend, definidas en tiempo de build mediante variables de entorno de Vite. */
const limpiar = (u: string) => u.replace(/\/+$/, "");

export const API_URL = limpiar(import.meta.env.VITE_API_URL || "http://localhost:3000");
export const WS_URL = limpiar(import.meta.env.VITE_WS_URL || API_URL);
