export type Rol = "administrador" | "visualizador";

export interface Cuenta { id: number; nombre: string; correo: string; rol: Rol; fecha_creacion?: string | null; ultimo_acceso?: string | null }

export interface Paginacion { pagina: number; limite: number; total: number; paginas: number }
export interface Lista<T> { ok: true; datos: T[]; paginacion: Paginacion }
export interface Respuesta<T> { ok: true; datos: T }

export interface UsuarioFila {
    id_usuario: string; alias: string; plataforma_principal: string; interes_principal: string;
    estatus: "activo" | "en_riesgo" | "inactivo"; es_artista: boolean; mensajes_30d: number;
    reacciones_30d: number; eventos_asistidos: number; sentimiento_promedio: number; ultima_actividad: string;
}

export interface Interaccion {
    id_interaccion: string; id_usuario: string; timestamp: string; canal: string | null; tipo: string | null;
    texto: string | null; tema: string | null; sentimiento: number | null; idioma: string | null;
    pais: string | null; estado: string | null; ciudad: string | null; dispositivo: string | null;
    longitud_texto: number | null; reacciones_recibidas: number | null; etiquetas: string[];
    origen?: "api"; creado_por?: string; creado_en?: string; actualizado_en?: string;
}

export interface PerfilUsuario extends UsuarioFila {
    fecha_ingreso: string; rango_edad: string; especie_fursona: string; comisiones_compradas: number;
    consentimiento_datos: "si" | "no"; pais: string | null; estado: string | null; ciudad: string | null;
    percentiles: { mensajes: number; reacciones: number; eventos: number } | null;
    interacciones: { total: number; sentimiento: number | null; reacciones: number | null; recientes: Interaccion[] } | null;
}

export interface ResumenUsuarios {
    total: number; activos: number; en_riesgo: number; inactivos: number; porcentaje_activos: number; artistas: number;
    mensajes_30d: number; reacciones_30d: number; promedio_mensajes: number; promedio_reacciones: number;
    participacion_promedio: number; promedio_eventos: number; sentimiento_promedio: number; sin_consentimiento: number;
}

export interface ResumenInteracciones {
    validas: number; creadas_api: number; originales_etl: number; cuarentena: number; reacciones: number;
    promedio_reacciones: number; sentimiento_promedio: number; longitud_promedio: number;
    usuarios_participantes: number; ultima_interaccion: string | null;
}

export interface ResumenGeneral {
    usuarios: ResumenUsuarios | null;
    interacciones: ResumenInteracciones | null;
    fuentes: { tidb: "ok" | "no_disponible"; couchbase: "ok" | "no_disponible" };
    generado_en: string;
}

export interface Plataforma { plataforma: string; usuarios: number; activos: number; mensajes: number; reacciones: number; participacion_promedio: number; sentimiento_promedio: number }
export interface Interes { interes: string; usuarios: number; activos: number; participacion_promedio: number; promedio_eventos: number }
export interface Canal { canal: string; interacciones: number; reacciones: number; sentimiento_promedio: number }
export interface Sentimiento {
    umbral: number; promedio: number;
    distribucion: { clase: "positivo" | "neutral" | "negativo"; interacciones: number }[];
    por_tema: { tema: string; interacciones: number; promedio: number }[];
}
export interface Actividad {
    zona_horaria: string;
    por_dia: { dia: string; interacciones: number; reacciones: number; sentimiento: number }[];
    por_hora: { hora: number; interacciones: number }[];
}
export interface Temas { temas: Conteo[]; tipos: Conteo[]; etiquetas: Conteo[] }
export interface Conteo { clave: string; interacciones: number }

export interface InstantaneaCouchbase {
    resumen: ResumenInteracciones; canales: Canal[]; sentimiento: Sentimiento; actividad: Actividad; temas: Temas;
}

export interface Eventos {
    usuarios: {
        asistencias_totales: number; usuarios_con_asistencia: number; porcentaje_con_asistencia: number; maximo_por_usuario: number;
        distribucion: { eventos: number; usuarios: number }[];
        por_interes: { interes: string; asistencias: number; promedio: number }[];
    };
    interacciones: { rsvp: number; tema_eventos: number; total: number } | null;
}

export interface CalidadDatos {
    usuarios: { total: number; sin_consentimiento: number; sin_consentimiento_con_ubicacion: number; recibidos: number; aceptados: number; rechazados: number };
    interacciones: {
        originales: number; validas_etl: number; huerfanas_cuarentena: number; porcentaje_validez: number; creadas_api: number;
        validas_actuales: number; ids_unicos_validas: number; cuarentena_con_ubicacion: number;
        usuarios_referenciados_inexistentes: number; cuarentena_por_canal: { canal: string; registros: number }[];
    } | null;
    bitacora: { id_carga: number; archivo_origen: string; fecha_inicio: string; fecha_fin: string | null; recibidos: number; aceptados: number; transformados: number; rechazados: number; estado_carga: string; observaciones: string | null }[];
    politica_privacidad: { descripcion: string; usuarios_sin_consentimiento: number; violaciones_detectadas: number | null };
    fuentes: { tidb: string; couchbase: string };
}
