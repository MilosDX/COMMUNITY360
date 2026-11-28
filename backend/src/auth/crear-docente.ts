
import "dotenv/config";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

async function crearDocente() {
    const usuario = process.env.TEACHER_USERNAME;
    const correo = process.env.TEACHER_EMAIL;
    const password = process.env.TEACHER_PASSWORD;

    if (!usuario || !correo || !password ||
        password === "COLOCAR_AQUI_CONTRASENA_DE_EVALUACION") {
        throw new Error(
            "Faltan las credenciales docentes en el archivo .env"
        );
    }

    const conexion = await mysql.createConnection({
        host: process.env.TIDB_HOST,
        port: Number(process.env.TIDB_PORT || 4000),
        user: process.env.TIDB_USER,
        password: process.env.TIDB_PASSWORD,
        database: process.env.TIDB_DATABASE,
        ssl: {
            minVersion: "TLSv1.2",
            rejectUnauthorized: true
        }
    });

    try {
        console.log("Conectado a TiDB Cloud");

        const [existentes] = await conexion.execute<
            mysql.RowDataPacket[]
        >(
            `SELECT id_cuenta
       FROM cuentas_acceso
       WHERE usuario = ? OR correo = ?`,
            [usuario, correo]
        );

        if (existentes.length > 0) {
            console.log("La cuenta docente ya existe.");
            console.log("No se modificaron sus credenciales.");
            return;
        }

        const hash = await bcrypt.hash(password, 12);

        await conexion.execute(
            `INSERT INTO cuentas_acceso
       (usuario, correo, password_hash, rol, activo)
       VALUES (?, ?, ?, 'visualizador', TRUE)`,
            [usuario, correo, hash]
        );

        console.log("✅ Cuenta docente creada correctamente");
        console.log("Usuario:", usuario);
        console.log("Rol: visualizador");
        console.log("Contraseña almacenada como hash");

    } finally {
        await conexion.end();
    }
}

crearDocente().catch((error) => {
    console.error("❌ Error:", error.message);
    process.exitCode = 1;
});
