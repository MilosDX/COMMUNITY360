/** Errores de aplicación con código HTTP y código estable para el cliente. */
export class ErrorApp extends Error {
    constructor(
        public readonly estado: number,
        public readonly codigo: string,
        mensaje: string,
        public readonly detalles?: unknown
    ) {
        super(mensaje);
        this.name = "ErrorApp";
    }
}

export class NoAutenticado extends ErrorApp {
    constructor(mensaje = "Autenticación requerida", codigo = "NO_AUTENTICADO") {
        super(401, codigo, mensaje);
    }
}

export class SinPermiso extends ErrorApp {
    constructor(mensaje = "No tiene permisos para realizar esta operación") {
        super(403, "SIN_PERMISO", mensaje);
    }
}

export class NoEncontrado extends ErrorApp {
    constructor(mensaje = "Recurso no encontrado") {
        super(404, "NO_ENCONTRADO", mensaje);
    }
}

export class Conflicto extends ErrorApp {
    constructor(mensaje: string, codigo = "CONFLICTO") {
        super(409, codigo, mensaje);
    }
}

export class DatosInvalidos extends ErrorApp {
    constructor(mensaje: string, detalles?: unknown) {
        super(400, "DATOS_INVALIDOS", mensaje, detalles);
    }
}

export class ReferenciaInvalida extends ErrorApp {
    constructor(mensaje: string) {
        super(422, "REFERENCIA_INVALIDA", mensaje);
    }
}

export class ServicioNoDisponible extends ErrorApp {
    constructor(mensaje = "Servicio de datos no disponible") {
        super(503, "SERVICIO_NO_DISPONIBLE", mensaje);
    }
}
