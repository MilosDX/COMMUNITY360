import mysql from "mysql2/promise";
import { env } from "../config/env.js";

/**
 * Pool compartido de conexiones a TiDB Cloud (TLS obligatorio).
 * Reutiliza conexiones en lugar de abrir una por petición.
 */
export const pool = mysql.createPool({
    host: env.TIDB_HOST,
    port: env.TIDB_PORT,
    user: env.TIDB_USER,
    password: env.TIDB_PASSWORD,
    database: env.TIDB_DATABASE,
    connectionLimit: env.TIDB_POOL_SIZE,
    waitForConnections: true,
    queueLimit: 100,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    connectTimeout: 15_000,
    decimalNumbers: true,
    dateStrings: true,
    ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true }
});

export type Fila = mysql.RowDataPacket;

export async function consultar<T extends Fila = Fila>(sql: string, parametros: unknown[] = []) {
    const [filas] = await pool.query<T[]>(sql, parametros);
    return filas;
}

export async function ejecutar(sql: string, parametros: unknown[] = []) {
    const [resultado] = await pool.execute<mysql.ResultSetHeader>(sql, parametros as never[]);
    return resultado;
}

/**
 * Tabla auxiliar para la revocación de JWT en el servidor (logout).
 * No modifica las tablas existentes del ETL ni de cuentas.
 */
export async function asegurarEsquemaAuxiliar() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS tokens_revocados (
            jti        VARCHAR(64) PRIMARY KEY,
            id_cuenta  BIGINT NOT NULL,
            expira     DATETIME NOT NULL,
            revocado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_tokens_revocados_expira (expira)
        )
    `);
}

export async function pingTiDB() {
    const inicio = Date.now();
    await pool.query("SELECT 1");
    return Date.now() - inicio;
}
