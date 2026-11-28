/**
 * Crea (una sola vez) la cuenta administradora usada para las pruebas POST/PUT/DELETE desde Postman.
 * Lee ADMIN_USERNAME, ADMIN_EMAIL y ADMIN_PASSWORD de backend/.env.
 * Si la cuenta ya existe NO modifica sus credenciales. Nunca imprime la contraseña.
 *
 * Uso: npm run crear:admin
 */
import "dotenv/config";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

async function crearAdministrador() {
    const usuario = process.env.ADMIN_USERNAME;
    const correo = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;

    if (!usuario || !correo || !password) {
        throw new Error("Faltan ADMIN_USERNAME, ADMIN_EMAIL o ADMIN_PASSWORD en el archivo .env");
    }
    if (password.length < 12) {
        throw new Error("ADMIN_PASSWORD debe tener al menos 12 caracteres");
    }

    const conexion = await mysql.createConnection({
        host: process.env.TIDB_HOST,
        port: Number(process.env.TIDB_PORT || 4000),
        user: process.env.TIDB_USER,
        password: process.env.TIDB_PASSWORD,
        database: process.env.TIDB_DATABASE,
        ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true }
    });

    try {
        const [existentes] = await conexion.execute<mysql.RowDataPacket[]>(
            "SELECT id_cuenta, rol FROM cuentas_acceso WHERE usuario = ? OR correo = ?",
            [usuario, correo]
        );
        if (existentes.length > 0) {
            console.log(`La cuenta ${usuario} ya existe (rol: ${existentes[0].rol}). No se modificó.`);
            return;
        }

        const hash = await bcrypt.hash(password, 12);
        await conexion.execute(
            `INSERT INTO cuentas_acceso (usuario, correo, password_hash, rol, activo)
             VALUES (?, ?, ?, 'administrador', TRUE)`,
            [usuario, correo, hash]
        );
        console.log("✅ Cuenta administradora creada");
        console.log("Usuario:", usuario);
        console.log("Rol: administrador (contraseña almacenada como hash bcrypt)");
    } finally {
        await conexion.end();
    }
}

crearAdministrador().catch(error => {
    console.error("❌ Error:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
