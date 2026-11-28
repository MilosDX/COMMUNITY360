// Diagnóstico de SOLO LECTURA de Couchbase: conteos, índices y forma de documentos.
import "dotenv/config";
import couchbase from "couchbase";

async function paso<T>(nombre: string, fn: () => Promise<T>) {
    try { const r = await fn(); console.log(`✔ ${nombre}`); return r; }
    catch (e) { console.log(`✘ ${nombre}:`, (e as Error).message); return undefined; }
}

async function main() {
    const cl = await couchbase.connect(process.env.COUCHBASE_CONNECTION_STRING!, {
        username: process.env.COUCHBASE_USERNAME!, password: process.env.COUCHBASE_PASSWORD!,
        configProfile: "wanDevelopment"
    });
    await cl.bucket(process.env.COUCHBASE_BUCKET!).waitUntilReady(30000);
    const ks = "`COMMUNITY360`.`analytics`";
    for (const col of ["interacciones", "interacciones_cuarentena"]) {
        const r = await paso(`conteo ${col}`, () => cl.query(`SELECT COUNT(*) AS total, MIN(timestamp) mn, MAX(timestamp) mx FROM ${ks}.\`${col}\``));
        console.log(r?.rows[0]);
    }
    const idx = await paso("índices", () => cl.queryIndexes().getAllIndexes(process.env.COUCHBASE_BUCKET!));
    console.table(idx?.map(i => ({ nombre: i.name, coleccion: i.collectionName, primario: i.isPrimary, claves: i.indexKey.join(","), estado: i.state })));
    const s = await paso("muestra", () => cl.query(`SELECT d.* FROM ${ks}.interacciones d LIMIT 1`));
    console.log(s?.rows[0]);
    const s2 = await paso("canales", () => cl.query(`SELECT canal, COUNT(*) n FROM ${ks}.interacciones GROUP BY canal`));
    console.log(s2?.rows);
    const s3 = await paso("tipos/temas", () => cl.query(`SELECT tipo, tema, COUNT(*) n FROM ${ks}.interacciones GROUP BY tipo, tema`));
    console.log(JSON.stringify(s3?.rows));
    const s4 = await paso("campos cuarentena", () => cl.query(`SELECT RAW OBJECT_NAMES(d) FROM ${ks}.interacciones_cuarentena d LIMIT 1`));
    console.log(s4?.rows[0]);
    const s5 = await paso("otras colecciones del scope", async () => (await cl.bucket("COMMUNITY360").collections().getAllScopes()).map(sc => `${sc.name}: ${sc.collections.map(c => c.name).join(", ")}`));
    console.log(s5);
    const s6 = await paso("prefijos id", () => cl.query(`SELECT SUBSTR(META(d).id,0,1) p, COUNT(*) n, MAX(META(d).id) mx FROM ${ks}.interacciones d GROUP BY SUBSTR(META(d).id,0,1)`));
    console.log(s6?.rows);
    await cl.close();
}
main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
