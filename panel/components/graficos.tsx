"use client";
import { useEffect, useId, useRef, useState } from "react";
import { motion } from "framer-motion";

/* Colores de las series: los del panel de Duemint (reporteria.css), validados en claro y oscuro; en claro, naranjo y verde
   quedan bajo 3:1 contra el fondo, así que siempre van con leyenda, detalle al pasar el mouse y tabla. Una sola serie usa el azul.
   Las barras son "de vidrio": degradado con luz arriba, filo claro y brillo (como vidrio.css de Duemint). */
export const AZUL = "var(--s1)";
export const FAMILIA_COLOR: Record<string, string> = { M: "var(--s1)", E: "var(--s2)", A: "var(--s3)", "": "var(--s0)" };
const VIDRIO_BARRA = { stroke: "var(--g-barra-filo)", strokeWidth: 1, filter: "drop-shadow(0 4px 7px var(--g-barra-glow))" };
const limpio = (id: string) => id.replace(/[^a-zA-Z0-9]/g, "");

/** Degradados "de vidrio" para cada color (luz arriba, el color al medio y un poco más oscuro abajo). */
function DegradadosVidrio({ id, colores }: { id: string; colores: Record<string, string> }) {
  return (
    <defs>
      {Object.entries(colores).map(([k, c]) => (
        <linearGradient key={k} id={`${id}-${k || "x"}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${c} 58%, #fff)` }} />
          <stop offset=".55" style={{ stopColor: c }} />
          <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${c} 86%, #000)` }} />
        </linearGradient>
      ))}
    </defs>
  );
}
export const FAMILIA_NOMBRE: Record<string, string> = { M: "Multi", E: "Euro", A: "Alzap", "": "Sin familia" };

const fmt = (v: number, dec = 1) => v.toLocaleString("es-CL", { maximumFractionDigits: dec });

/** Número que sube hasta su valor. */
export function Contador({ valor, decimales = 0, sufijo = "" }: { valor: number; decimales?: number; sufijo?: string }) {
  const [v, setV] = useState(0);
  const desde = useRef(0);
  useEffect(() => {
    const inicio = performance.now(), a = desde.current, dur = 900;
    let id = 0;
    const paso = (t: number) => {
      const k = Math.min(1, (t - inicio) / dur), e = 1 - Math.pow(1 - k, 3);
      setV(a + (valor - a) * e);
      if (k < 1) id = requestAnimationFrame(paso); else desde.current = valor;
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor]);
  return <>{fmt(v, decimales)}{sufijo}</>;
}

/** Curva suave que no se pasa de los puntos (monótona). */
export function curva(p: [number, number][]): string {
  if (!p.length) return "";
  if (p.length === 1) return `M${p[0][0]},${p[0][1]}`;
  const n = p.length, m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) m.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1));
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (p[i + 1][0] - p[i][0]) / 3;
    d += ` C${p[i][0] + dx},${p[i][1] + t[i] * dx} ${p[i + 1][0] - dx},${p[i + 1][1] - t[i + 1] * dx} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return d;
}

/** Mini tendencia para las cifras. */
export function Chispa({ valores, color = AZUL }: { valores: number[]; color?: string }) {
  const id = limpio(useId());
  if (valores.length < 2) return null;
  const W = 120, H = 34, max = Math.max(1, ...valores);
  const pts = valores.map((v, i) => [(i / (valores.length - 1)) * W, H - 3 - (v / max) * (H - 6)] as [number, number]);
  const d = curva(pts);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[34px] w-[120px]" aria-hidden>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: color, stopOpacity: 0.3 }} /><stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} /></linearGradient></defs>
      <motion.path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />
      <motion.path d={d} fill="none" style={{ stroke: color }} strokeWidth="1.8" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: "easeOut" }} />
    </svg>
  );
}

/** Área con la curva de un valor por día; al pasar el mouse muestra el día. */
export function AreaDiaria({ puntos, unidad = "t" }: { puntos: { etiqueta: string; corto: string; valor: number; camiones: number }[]; unidad?: string }) {
  const id = limpio(useId());
  const [sobre, setSobre] = useState<number | null>(null);
  const W = 880, H = 260, izq = 36, der = 12, arriba = 14, abajo = 26;
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const paso = max > 80 ? 20 : max > 40 ? 10 : max > 16 ? 5 : 2;
  const tope = Math.ceil(max / paso) * paso;
  const x = (i: number) => izq + (puntos.length < 2 ? 0 : (i / (puntos.length - 1)) * (W - izq - der));
  const y = (v: number) => arriba + (1 - v / tope) * (H - arriba - abajo);
  const pts = puntos.map((p, i) => [x(i), y(p.valor)] as [number, number]);
  const d = curva(pts);
  const cada = Math.max(1, Math.ceil(puntos.length / 8));
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Toneladas por día" onMouseLeave={() => setSobre(null)}>
        <defs>
          <linearGradient id={`a${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: AZUL, stopOpacity: 0.3 }} /><stop offset=".7" style={{ stopColor: AZUL, stopOpacity: 0.06 }} /><stop offset="1" style={{ stopColor: AZUL, stopOpacity: 0 }} /></linearGradient>
          <filter id={`b${id}`}><feGaussianBlur stdDeviation="6" /></filter>
        </defs>
        {Array.from({ length: tope / paso + 1 }, (_, i) => i * paso).map((v) => (
          <g key={v}>
            <line x1={izq} x2={W - der} y1={y(v)} y2={y(v)} className="stroke-capa/10" strokeDasharray={v ? "2 4" : undefined} />
            <text x={izq - 8} y={y(v) + 3.5} textAnchor="end" fontSize="10.5" className="fill-tinta/40 tabular-nums">{v}</text>
          </g>
        ))}
        {puntos.map((p, i) => i % cada === 0 && (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10.5" className="fill-tinta/40">{p.corto}</text>
        ))}
        {pts.length > 1 && (
          <>
            <motion.path d={`${d} L${pts[pts.length - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z`} fill={`url(#a${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.9, delay: 0.4 }} />
            <path d={d} fill="none" style={{ stroke: AZUL }} strokeWidth="6" opacity=".3" filter={`url(#b${id})`} />
            <motion.path d={d} fill="none" style={{ stroke: AZUL }} strokeWidth="2.2" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: "easeInOut" }} />
          </>
        )}
        {sobre !== null && (
          <g>
            <line x1={pts[sobre][0]} x2={pts[sobre][0]} y1={arriba} y2={y(0)} className="stroke-capa/20" />
            <circle cx={pts[sobre][0]} cy={pts[sobre][1]} r="5" strokeWidth="2.2" style={{ fill: "var(--g-menu)", stroke: AZUL }} />
          </g>
        )}
        {puntos.map((_, i) => (
          <rect key={i} x={x(i) - (W - izq - der) / Math.max(1, puntos.length - 1) / 2} y={0} width={(W - izq - der) / Math.max(1, puntos.length - 1)} height={H} fill="transparent" onMouseEnter={() => setSobre(i)} />
        ))}
      </svg>
      {sobre !== null && (
        <div className="vidrio-fuerte pointer-events-none absolute top-0 z-10 w-44 px-3 py-2.5 text-[12px]"
          style={{ left: `clamp(0px, calc(${(pts[sobre][0] / W) * 100}% - 88px), calc(100% - 176px))` }}>
          <div className="mb-1 text-tinta/50 first-letter:uppercase">{puntos[sobre].etiqueta}</div>
          <div className="flex items-baseline justify-between"><span className="text-tinta/60">Toneladas</span><span className="cifra text-[15px] font-semibold">{fmt(puntos[sobre].valor)} {unidad}</span></div>
          <div className="flex items-baseline justify-between"><span className="text-tinta/60">Camiones</span><span className="cifra">{puntos[sobre].camiones}</span></div>
        </div>
      )}
    </div>
  );
}

/** Anillo con las partes (2 px de separación) y el total al centro. */
export function Dona({ partes, total, unidad = "t" }: { partes: { nombre: string; valor: number; color: string }[]; total: number; unidad?: string }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const R = 74, r = 54, C = 90, suma = partes.reduce((s, p) => s + p.valor, 0) || 1;
  let ang = -Math.PI / 2;
  const arco = (a0: number, a1: number) => {
    const g = 0.025, A0 = a0 + g, A1 = Math.max(A0 + 0.001, a1 - g), grande = A1 - A0 > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) => `${C + rad * Math.cos(a)},${C + rad * Math.sin(a)}`;
    return `M${p(R, A0)} A${R},${R} 0 ${grande} 1 ${p(R, A1)} L${p(r, A1)} A${r},${r} 0 ${grande} 0 ${p(r, A0)} Z`;
  };
  const activa = sobre !== null ? partes[sobre] : null;
  const id = limpio(useId());
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
      <svg viewBox="0 0 180 180" className="h-[180px] w-[180px] shrink-0 overflow-visible" role="img" aria-label="Toneladas por familia">
        <DegradadosVidrio id={id} colores={Object.fromEntries(partes.map((p, i) => [String(i), p.color]))} />
        {partes.map((p, i) => {
          if (!p.valor) return null;
          const a0 = ang, a1 = ang + (p.valor / suma) * Math.PI * 2;
          ang = a1;
          return (
            <motion.path key={p.nombre} d={arco(a0, a1)} fill={`url(#${id}-${i})`} style={{ ...VIDRIO_BARRA, transformOrigin: "90px 90px" }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: sobre === null || sobre === i ? 1 : 0.35, scale: sobre === i ? 1.03 : 1 }}
              transition={{ duration: 0.4, delay: sobre === null ? i * 0.08 : 0 }}
              onMouseEnter={() => setSobre(i)} onMouseLeave={() => setSobre(null)} />
          );
        })}
        <text x={C} y={C - 4} textAnchor="middle" fontSize="22" fontWeight="600" className="fill-tinta tabular-nums">{fmt(activa ? activa.valor : total, 0)}</text>
        <text x={C} y={C + 16} textAnchor="middle" fontSize="11" className="fill-tinta/50">{activa ? activa.nombre : `${unidad} en total`}</text>
      </svg>
      <ul className="w-full space-y-2 text-[13px]">
        {partes.map((p, i) => (
          <li key={p.nombre} className={`flex items-center gap-2.5 rounded-lg px-2 py-1 transition-colors ${sobre === i ? "bg-capa/[0.05]" : ""}`} onMouseEnter={() => setSobre(i)} onMouseLeave={() => setSobre(null)}>
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color, boxShadow: "inset 0 1px 0 rgba(255,255,255,.5)" }} />
            <span className="flex-1 text-tinta/70">{p.nombre}</span>
            <span className="cifra text-tinta/90">{fmt(p.valor)} {unidad}</span>
            <span className="cifra w-10 text-right text-tinta/40">{Math.round((p.valor / suma) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barras apiladas por semana. */
export function BarrasSemana({ semanas }: { semanas: { nombre: string; detalle: string; partes: { clave: string; valor: number }[] }[] }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const id = limpio(useId());
  const W = 560, H = 240, izq = 34, abajo = 26, arriba = 16;
  const max = Math.max(1, ...semanas.map((s) => s.partes.reduce((a, b) => a + b.valor, 0)));
  const paso = max > 120 ? 50 : max > 60 ? 20 : max > 20 ? 10 : 5;
  const tope = Math.ceil(max / paso) * paso;
  const y = (v: number) => arriba + (1 - v / tope) * (H - arriba - abajo);
  const ancho = (W - izq) / Math.max(1, semanas.length), bw = Math.min(42, ancho * 0.46);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label="Toneladas por semana y familia" onMouseLeave={() => setSobre(null)}>
        <DegradadosVidrio id={id} colores={FAMILIA_COLOR} />
        {Array.from({ length: tope / paso + 1 }, (_, i) => i * paso).map((v) => (
          <g key={v}>
            <line x1={izq} x2={W} y1={y(v)} y2={y(v)} className="stroke-capa/10" strokeDasharray={v ? "2 4" : undefined} />
            <text x={izq - 8} y={y(v) + 3.5} textAnchor="end" fontSize="10.5" className="fill-tinta/40 tabular-nums">{v}</text>
          </g>
        ))}
        {semanas.map((s, i) => {
          const x = izq + i * ancho + (ancho - bw) / 2;
          const visibles = s.partes.filter((p) => p.valor > 0);
          let base = 0;
          return (
            <g key={s.nombre} onMouseEnter={() => setSobre(i)}>
              <rect x={izq + i * ancho} y={0} width={ancho} height={H - abajo} className={sobre === i ? "fill-capa/[0.04]" : "fill-transparent"} rx="8" />
              {visibles.map((p, k) => {
                const y0 = y(base), y1 = y(base + p.valor);
                base += p.valor;
                const alto = Math.max(1.5, y0 - y1 - (k ? 2 : 0));
                const ultimo = k === visibles.length - 1;
                const r = Math.min(4, alto / 2, bw / 2);
                const top = y0 - (k ? 2 : 0) - alto;
                const dpath = ultimo
                  ? `M${x},${top + alto} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${top + alto} Z`
                  : `M${x},${top} H${x + bw} V${top + alto} H${x} Z`;
                return <motion.path key={p.clave} d={dpath} fill={`url(#${id}-${p.clave || "x"})`} style={VIDRIO_BARRA} initial={{ opacity: 0, y: 12 }} animate={{ opacity: sobre === null || sobre === i ? 1 : 0.45, y: 0 }} transition={{ duration: 0.45, delay: sobre === null ? i * 0.06 + k * 0.04 : 0 }} />;
              })}
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" className="fill-tinta/50">{s.nombre}</text>
            </g>
          );
        })}
      </svg>
      {sobre !== null && (
        <div className="vidrio-fuerte pointer-events-none absolute top-0 z-10 w-48 px-3 py-2.5 text-[12px]"
          style={{ left: `clamp(0px, calc(${((izq + (sobre + 0.5) * ancho) / W) * 100}% - 96px), calc(100% - 192px))` }}>
          <div className="mb-1.5 text-tinta/50">{semanas[sobre].nombre} · {semanas[sobre].detalle}</div>
          {semanas[sobre].partes.filter((p) => p.valor > 0).map((p) => (
            <div key={p.clave} className="flex items-center justify-between gap-2 py-0.5">
              <span className="flex items-center gap-1.5 text-tinta/65"><span className="h-2 w-2 rounded-[2px]" style={{ background: FAMILIA_COLOR[p.clave] }} />{FAMILIA_NOMBRE[p.clave]}</span>
              <span className="cifra">{fmt(p.valor)} t</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-capa/10 pt-1 font-semibold"><span>Total</span><span className="cifra">{fmt(semanas[sobre].partes.reduce((a, b) => a + b.valor, 0))} t</span></div>
        </div>
      )}
    </div>
  );
}

/** Barras horizontales con su riel (una sola medida, un solo color). */
export function Ranking({ filas, formato }: { filas: { nombre: string; detalle: string; valor: number; texto: string }[]; formato?: (v: number) => string }) {
  const max = Math.max(0.0001, ...filas.map((f) => f.valor));
  return (
    <ul className="space-y-3">
      {filas.map((f, i) => (
        <li key={f.nombre} className="group">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate text-tinta/80">{f.nombre} <span className="text-tinta/35">{f.detalle}</span></span>
            <span className="cifra shrink-0 text-tinta/90">{formato ? formato(f.valor) : f.texto}</span>
          </div>
          <div className="riel h-2 overflow-hidden rounded-full border border-[var(--g-borde)]">
            <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${AZUL} 58%, #fff), ${AZUL} 55%, color-mix(in srgb, ${AZUL} 86%, #000))`, boxShadow: "inset 0 1px 0 var(--g-barra-filo), 0 3px 8px -2px var(--g-barra-glow)" }}
              initial={{ width: 0 }} animate={{ width: `${(f.valor / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.05, ease: "easeOut" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
