/**
 * OPCIONAL — Crea índices secundarios en Couchbase para los filtros y agregados de la API.
 * Solo crea índices (no modifica ni elimina documentos). Es idempotente (IF NOT EXISTS).
 * No se ejecuta automáticamente: correr manualmente con `npx tsx src/tools/crear-indices-couchbase.ts`
 * y verificar antes que el plan gratuito de Capella admite los índices adicionales.
 */
import "dotenv/config";
import couchbase from "couchbase";

const KS = `\`${process.env.COUCHBASE_BUCKET}\`.\`${process.env.COUCHBASE_SCOPE ?? "analytics"}\``;

const INDICES = [
    `CREATE INDEX IF NOT EXISTS idx_int_timestamp ON ${KS}.interacciones(\`timestamp\` DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_int_canal_ts ON ${KS}.interacciones(canal, \`timestamp\` DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_int_tema_ts ON ${KS}.interacciones(tema, \`timestamp\` DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_int_tipo_ts ON ${KS}.interacciones(tipo, \`timestamp\` DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_int_usuario_ts ON ${KS}.interacciones(id_usuario, \`timestamp\` DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_int_origen ON ${KS}.interacciones(origen)`
];

async function main() {
    const cl = await couchbase.connect(process.env.COUCHBASE_CONNECTION_STRING!, {
        username: process.env.COUCHBASE_USERNAME!, password: process.env.COUCHBASE_PASSWORD!,
        configProfile: "wanDevelopment"
    });
    try {
        for (const sql of INDICES) {
            await cl.query(sql);
            console.log("✅", sql.split(" ON ")[0].replace("CREATE INDEX IF NOT EXISTS ", ""));
        }
    } finally {
        await cl.close();
    }
}

main().catch(e => { console.error("❌", e instanceof Error ? e.message : e); process.exitCode = 1; });
