import {
    Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine,
    ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { etiqueta, fmt } from "../../lib/formato";

/** Paleta categórica en orden fijo (validada para daltonismo sobre la superficie oscura). */
const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
const OTROS = "#5b6878";
const TINTA_2 = "#9aa7b5";
const GRID = "#26313f";
const EJE = "#3b4757";
const SUPERFICIE = "#151c26";

const ejeProps = { stroke: EJE, tick: { fill: TINTA_2, fontSize: 12 }, tickLine: false } as const;

interface FilaTooltip { nombre: string; valor: string; color?: string }

function CajaTooltip({ titulo, filas }: { titulo: string; filas: FilaTooltip[] }) {
    return (
        <div className="tooltip">
            <b>{titulo}</b>
            {filas.map(f => (
                <div key={f.nombre} className="fila">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {f.color && <i style={{ width: 8, height: 8, borderRadius: 2, background: f.color, display: "inline-block" }} />}
                        {f.nombre}
                    </span>
                    <strong>{f.valor}</strong>
                </div>
            ))}
        </div>
    );
}

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Barras horizontales de una sola serie, ordenadas por valor (magnitud). */
export function BarrasHorizontales<T extends Record<string, any>>({ datos, categoria, valor, nombreValor, extra, color = SERIES[0], alto }: {
    datos: T[]; categoria: keyof T & string; valor: keyof T & string; nombreValor: string;
    extra?: (d: T) => FilaTooltip[]; color?: string; alto?: number;
}) {
    const h = alto ?? Math.max(180, datos.length * 34 + 30);
    return (
        <div className="grafica" style={{ height: h }}>
            <ResponsiveContainer>
                <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 48, bottom: 4, left: 4 }} barCategoryGap={6}>
                    <CartesianGrid horizontal={false} stroke={GRID} />
                    <XAxis type="number" {...ejeProps} tickFormatter={v => fmt.n(v)} />
                    <YAxis type="category" dataKey={categoria as string} {...ejeProps} width={130} tickFormatter={v => etiqueta(v)} />
                    <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        content={({ active, payload }) => active && payload?.length ? (
                            <CajaTooltip titulo={etiqueta(String(payload[0].payload[categoria]))}
                                filas={[{ nombre: nombreValor, valor: fmt.n(Number(payload[0].payload[valor])), color }, ...(extra?.(payload[0].payload as T) ?? [])]} />
                        ) : null} />
                    <Bar dataKey={valor as string} fill={color} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}
                        label={{ position: "right", fill: TINTA_2, fontSize: 12, formatter: (v: any) => fmt.n(Number(v)) }} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

/** Barras verticales de una sola serie. */
export function BarrasVerticales<T extends Record<string, any>>({ datos, categoria, valor, nombreValor, extra, color = SERIES[0], alto = 260 }: {
    datos: T[]; categoria: keyof T & string; valor: keyof T & string; nombreValor: string;
    extra?: (d: T) => FilaTooltip[]; color?: string; alto?: number;
}) {
    return (
        <div className="grafica" style={{ height: alto }}>
            <ResponsiveContainer>
                <BarChart data={datos} margin={{ top: 20, right: 8, bottom: 4, left: -12 }} barCategoryGap="22%">
                    <CartesianGrid vertical={false} stroke={GRID} />
                    <XAxis dataKey={categoria as string} {...ejeProps} interval={0} tickFormatter={v => etiqueta(String(v))} />
                    <YAxis {...ejeProps} allowDecimals={false} tickFormatter={v => fmt.n(v)} axisLine={false} />
                    <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        content={({ active, payload }) => active && payload?.length ? (
                            <CajaTooltip titulo={etiqueta(String(payload[0].payload[categoria]))}
                                filas={[{ nombre: nombreValor, valor: fmt.n(Number(payload[0].payload[valor])), color }, ...(extra?.(payload[0].payload as T) ?? [])]} />
                        ) : null} />
                    <Bar dataKey={valor as string} fill={color} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}
                        label={{ position: "top", fill: TINTA_2, fontSize: 12, formatter: (v: any) => fmt.n(Number(v)) }} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

/**
 * Dona con máximo 7 categorías + "Otros" (nunca se generan colores extra).
 * Leyenda con nombre y valor: la identidad no depende solo del color.
 */
export function Dona({ datos, nombreValor, centro }: {
    datos: { nombre: string; valor: number }[]; nombreValor: string; centro?: { valor: string; texto: string };
}) {
    const orden = [...datos].sort((a, b) => b.valor - a.valor);
    const visibles = orden.length > 8 ? orden.slice(0, 7) : orden;
    const resto = orden.length > 8 ? orden.slice(7) : [];
    const serie = [
        ...visibles.map((d, i) => ({ ...d, color: SERIES[i] })),
        ...(resto.length ? [{ nombre: `Otros (${resto.length})`, valor: resto.reduce((s, d) => s + d.valor, 0), color: OTROS, detalle: resto.map(r => r.nombre).join(", ") }] : [])
    ];
    const total = serie.reduce((s, d) => s + d.valor, 0);

    return (
        <div>
            <div className="grafica" style={{ height: 230, position: "relative" }}>
                <ResponsiveContainer>
                    <PieChart>
                        <Pie data={serie} dataKey="valor" nameKey="nombre" innerRadius="62%" outerRadius="92%" paddingAngle={1}
                            stroke={SUPERFICIE} strokeWidth={2} isAnimationActive={false}>
                            {serie.map(d => <Cell key={d.nombre} fill={d.color} />)}
                        </Pie>
                        <Tooltip content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0].payload as (typeof serie)[number] & { detalle?: string };
                            return <CajaTooltip titulo={d.nombre} filas={[
                                { nombre: nombreValor, valor: fmt.n(d.valor), color: d.color },
                                { nombre: "Porcentaje", valor: fmt.pct((d.valor / total) * 100) },
                                ...(d.detalle ? [{ nombre: "Incluye", valor: d.detalle }] : [])
                            ]} />;
                        }} />
                    </PieChart>
                </ResponsiveContainer>
                {centro && (
                    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none", textAlign: "center" }}>
                        <div><div style={{ fontSize: 22, fontWeight: 650 }}>{centro.valor}</div><div className="tenue" style={{ fontSize: 12 }}>{centro.texto}</div></div>
                    </div>
                )}
            </div>
            <div className="leyenda">
                {serie.map(d => (
                    <span key={d.nombre} title={`${d.nombre}: ${fmt.n(d.valor)}`}>
                        <i style={{ background: d.color }} />{d.nombre} <b className="tabular" style={{ color: "var(--tinta)" }}>{fmt.pct((d.valor / total) * 100)}</b>
                    </span>
                ))}
            </div>
        </div>
    );
}

/** Tendencia temporal diaria (área de una serie con cursor y tooltip). */
export function LineaTiempo({ datos }: { datos: { dia: string; interacciones: number; reacciones: number; sentimiento: number }[] }) {
    return (
        <div className="grafica">
            <ResponsiveContainer>
                <AreaChart data={datos} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
                    <defs>
                        <linearGradient id="relleno-actividad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={SERIES[0]} stopOpacity={0.02} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke={GRID} />
                    <XAxis dataKey="dia" {...ejeProps} tickFormatter={v => fmt.dia(v)} minTickGap={24} />
                    <YAxis {...ejeProps} allowDecimals={false} axisLine={false} />
                    <Tooltip cursor={{ stroke: EJE, strokeDasharray: "3 3" }}
                        content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0].payload as (typeof datos)[number];
                            return <CajaTooltip titulo={fmt.fecha(d.dia)} filas={[
                                { nombre: "Interacciones", valor: fmt.n(d.interacciones), color: SERIES[0] },
                                { nombre: "Reacciones recibidas", valor: fmt.n(d.reacciones) },
                                { nombre: "Sentimiento medio", valor: fmt.sent(d.sentimiento) }
                            ]} />;
                        }} />
                    <Area type="monotone" dataKey="interacciones" stroke={SERIES[0]} strokeWidth={2} fill="url(#relleno-actividad)"
                        activeDot={{ r: 5, stroke: SUPERFICIE, strokeWidth: 2 }} dot={false} isAnimationActive={false} />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

/** Barra apilada positivo / neutral / negativo (paleta divergente con punto medio gris). */
export function BarraSentimiento({ distribucion }: { distribucion: { clase: string; interacciones: number }[] }) {
    const total = distribucion.reduce((s, d) => s + d.interacciones, 0) || 1;
    const color: Record<string, string> = { positivo: "var(--pos)", neutral: "var(--neu)", negativo: "var(--neg)" };
    return (
        <div>
            <div className="barra-pila" role="img" aria-label={distribucion.map(d => `${etiqueta(d.clase)} ${d.interacciones}`).join(", ")}>
                {distribucion.map(d => (
                    <div key={d.clase} style={{ flexGrow: d.interacciones, background: color[d.clase] }} title={`${etiqueta(d.clase)}: ${d.interacciones}`} />
                ))}
            </div>
            <div className="leyenda" style={{ justifyContent: "space-between" }}>
                {distribucion.map(d => (
                    <span key={d.clase}><i style={{ background: color[d.clase] }} />{etiqueta(d.clase)}{" "}
                        <b className="tabular" style={{ color: "var(--tinta)" }}>{fmt.n(d.interacciones)}</b>
                        <span className="tenue">({fmt.pct((d.interacciones / total) * 100)})</span>
                    </span>
                ))}
            </div>
        </div>
    );
}

/** Sentimiento promedio por tema: barras divergentes alrededor de 0. */
export function SentimientoPorTema({ datos }: { datos: { tema: string; interacciones: number; promedio: number }[] }) {
    return (
        <div className="grafica" style={{ height: Math.max(200, datos.length * 30 + 30) }}>
            <ResponsiveContainer>
                <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barCategoryGap={6}>
                    <CartesianGrid horizontal={false} stroke={GRID} />
                    <XAxis type="number" domain={[-1, 1]} ticks={[-1, -0.5, 0, 0.5, 1]} {...ejeProps} />
                    <YAxis type="category" dataKey="tema" {...ejeProps} width={150} tickFormatter={v => etiqueta(v)} />
                    <ReferenceLine x={0} stroke={TINTA_2} />
                    <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0].payload as (typeof datos)[number];
                            return <CajaTooltip titulo={etiqueta(d.tema)} filas={[
                                { nombre: "Sentimiento medio", valor: fmt.sent(d.promedio) },
                                { nombre: "Interacciones", valor: fmt.n(d.interacciones) }
                            ]} />;
                        }} />
                    <Bar dataKey="promedio" maxBarSize={18} isAnimationActive={false}>
                        {datos.map(d => <Cell key={d.tema} fill={d.promedio >= 0 ? "#338ced" : "#eb6263"} />)}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
