// Diagnóstico de SOLO LECTURA: describe el esquema de TiDB y los índices de Couchbase.
import "dotenv/config";
import mysql from "mysql2/promise";
import couchbase from "couchbase";

async function main() {
    const c = await mysql.createConnection({
        host: process.env.TIDB_HOST,
        port: Number(process.env.TIDB_PORT || 4000),
        user: process.env.TIDB_USER,
        password: process.env.TIDB_PASSWORD,
        database: process.env.TIDB_DATABASE,
        ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true }
    });
    for (const t of ["usuarios", "bitacora_importacion", "cuentas_acceso"]) {
        const [cols] = await c.query<mysql.RowDataPacket[]>(`SHOW COLUMNS FROM ${t}`);
        console.log(`\n== ${t}`);
        console.table(cols.map(r => ({ campo: r.Field, tipo: r.Type, nulo: r.Null, clave: r.Key })));
        const [idx] = await c.query<mysql.RowDataPacket[]>(`SHOW INDEX FROM ${t}`);
        console.log("índices:", [...new Set(idx.map(r => r.Key_name))].join(", "));
    }
    const [n] = await c.query<mysql.RowDataPacket[]>(
        "SELECT (SELECT COUNT(*) FROM usuarios) u, (SELECT COUNT(*) FROM cuentas_acceso) ca, (SELECT COUNT(*) FROM bitacora_importacion) b");
    console.log(n[0]);
    const [cuentas] = await c.query<mysql.RowDataPacket[]>("SELECT id_cuenta, usuario, rol, activo FROM cuentas_acceso");
    console.table(cuentas);
    const [dist] = await c.query<mysql.RowDataPacket[]>(
        "SELECT estatus, COUNT(*) n FROM usuarios GROUP BY estatus");
    console.table(dist);
    const [bit] = await c.query<mysql.RowDataPacket[]>("SELECT * FROM bitacora_importacion");
    console.table(bit);
    await c.end();

    const cl = await couchbase.connect(process.env.COUCHBASE_CONNECTION_STRING!, {
        username: process.env.COUCHBASE_USERNAME!, password: process.env.COUCHBASE_PASSWORD!,
        configProfile: "wanDevelopment"
    });
    try {
        const idx = await cl.query("SELECT i.name, i.keyspace_id, i.is_primary, i.index_key FROM system:indexes i WHERE i.bucket_id = 'COMMUNITY360'");
        console.log("\n== índices Couchbase"); console.table(idx.rows);
    } catch (e) { console.log("No se pudieron listar índices:", (e as Error).message); }
    for (const col of ["interacciones", "interacciones_cuarentena"]) {
        const r = await cl.query(`SELECT COUNT(*) AS total, MIN(timestamp) mn, MAX(timestamp) mx FROM \`COMMUNITY360\`.\`analytics\`.\`${col}\``);
        console.log(col, r.rows[0]);
    }
    const s = await cl.query("SELECT d.* FROM `COMMUNITY360`.`analytics`.`interacciones` d LIMIT 1");
    console.log(s.rows[0]);
    const s2 = await cl.query("SELECT canal, tipo, tema, COUNT(*) n FROM `COMMUNITY360`.`analytics`.`interacciones` GROUP BY canal, tipo, tema ORDER BY n DESC LIMIT 5");
    console.log(s2.rows);
    const s3 = await cl.query("SELECT RAW OBJECT_NAMES(d) FROM `COMMUNITY360`.`analytics`.`interacciones_cuarentena` d LIMIT 1");
    console.log("campos cuarentena:", s3.rows[0]);
    await cl.close();
}
main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
