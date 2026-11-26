import "dotenv/config";
import { z } from "zod";

/**
 * Configuración validada al arrancar. Si falta una variable obligatoria
 * el proceso termina indicando SOLO el nombre de la variable (nunca su valor).
 */
const esquema = z.object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),

    // Orígenes permitidos para CORS y Socket.IO, separados por comas.
    CORS_ORIGINS: z.string().default("http://localhost:5173,http://127.0.0.1:5173"),

    TIDB_HOST: z.string().min(1),
    TIDB_PORT: z.coerce.number().int().positive().default(4000),
    TIDB_USER: z.string().min(1),
    TIDB_PASSWORD: z.string().min(1),
    TIDB_DATABASE: z.string().min(1),
    TIDB_POOL_SIZE: z.coerce.number().int().positive().default(10),

    COUCHBASE_CONNECTION_STRING: z.string().min(1),
    COUCHBASE_USERNAME: z.string().min(1),
    COUCHBASE_PASSWORD: z.string().min(1),
    COUCHBASE_BUCKET: z.string().min(1),
    COUCHBASE_SCOPE: z.string().min(1).default("analytics"),

    JWT_SECRET: z.string().min(32, "JWT_SECRET debe tener al menos 32 caracteres"),
    JWT_EXPIRES_IN: z.string().default("8h")
});

const resultado = esquema.safeParse(process.env);

if (!resultado.success) {
    const variables = resultado.error.issues.map(i => i.path.join(".")).join(", ");
    console.error(`Configuración inválida. Revise las variables: ${variables}`);
    process.exit(1);
}

const datos = resultado.data;

const origenes = datos.CORS_ORIGINS.split(",").map(o => o.trim().replace(/\/$/, "")).filter(Boolean);

if (datos.NODE_ENV === "production" && origenes.some(o => o === "*")) {
    console.error("CORS abierto (*) no está permitido en producción");
    process.exit(1);
}

export const env = {
    ...datos,
    esProduccion: datos.NODE_ENV === "production",
    origenesPermitidos: origenes
};
