import { z } from "zod";

export const esquemaPaginacion = z.object({
    pagina: z.coerce.number().int().min(1).max(100_000).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(20)
});

export function metaPaginacion(pagina: number, limite: number, total: number) {
    return { pagina, limite, total, paginas: Math.max(1, Math.ceil(total / limite)) };
}

/** Escapa comodines de LIKE para que la búsqueda sea literal. */
export function patronLike(texto: string) {
    return `%${texto.toLowerCase().replace(/[\\%_]/g, c => `\\${c}`)}%`;
}

export const ID_USUARIO = /^U\d{6}$/;
export const ID_INTERACCION = /^[A-Za-z0-9_-]{3,40}$/;
