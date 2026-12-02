"use client";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCamiones } from "./datos";
import { useSesion } from "./Sesion";
import { VENDEDORES } from "./FormCamion";
import { toneladas } from "./ui";
import { corto, finDeMes, hoyChile, lunesDe, nombreMes, sumarDias, sumarMeses } from "@/lib/fechas";
import { activo } from "@/lib/rampa";
import { type Camion, type Tipo } from "@/lib/tipos";

// Colores validados (modo oscuro, sobre #121a2e): azul, naranjo, aqua; "sin dato" en gris neutro.
const SERIES = [
  { clave: "M", nombre: "Multi", color: "#338ced" },
  { clave: "E", nombre: "Euro", color: "#e76624" },
  { clave: "A", nombre: "Alzap", color: "#00a888" },
  { clave: "", nombre: "Sin familia", color: "#5b6476" },
];

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default function Reportes() {
  const { rol } = useSesion();
  const hoy = hoyChile();
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [tipo, setTipo] = useState<Tipo | "Todos">(rol === "devoluciones" ? "Devolución" : "Despacho");
  const { camiones, cargando } = useCamiones(`${mes}-01`, finDeMes(mes));
  const lista = camiones.filter((c) => activo(c) && (tipo === "Todos" || c.tipo === tipo));
  const pasados = lista.filter((c) => c.fecha < hoy || (c.fecha === hoy && c.estado !== "Agendado"));
  const noAsiste = pasados.filter((c) => c.estado === "No llegó").length;
  const sinHora = lista.filter((c) => !c.hora).length;
  const ton = lista.reduce((s, c) => s + (c.toneladas || 0), 0);

  const semanas = useMemo(() => {
    const out: { lunes: string; camiones: Camion[] }[] = [];
    for (let l = lunesDe(`${mes}-01`); l <= finDeMes(mes); l = sumarDias(l, 7)) {
      if (sumarDias(l, 4) < `${mes}-01`) continue; // semana con solo el fin de semana dentro del mes
      out.push({ lunes: l, camiones: lista.filter((c) => c.fecha >= l && c.fecha <= sumarDias(l, 6)) });
    }
    return out;
  }, [lista, mes]);

  const vendedores = useMemo(() => {
    const m = new Map<string, Camion[]>();
    for (const c of lista) m.set(c.vendedor || "—", [...(m.get(c.vendedor || "—") || []), c]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [lista]);

  return (
    <div className="space-y-4">
      <header className="vidrio flex flex-wrap items-center gap-3 p-4">
        <div className="mr-auto">
          <h1 className="text-xl font-semibold">Reportes</h1>
          <p className="text-sm text-white/55">Lo mismo que lleva Pato a la reunión comercial, calculado solo.</p>
        </div>
        <div className="flex items-center gap-1">
          <button className="boton !px-2.5" onClick={() => setMes(sumarMeses(mes, -1))} aria-label="Mes anterior"><ChevronLeft size={18} /></button>
          <span className="w-36 text-center font-semibold capitalize">{nombreMes(mes)}</span>
          <button className="boton !px-2.5" onClick={() => setMes(sumarMeses(mes, 1))} aria-label="Mes siguiente"><ChevronRight size={18} /></button>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-white/[0.04] p-1 text-sm">
          {(["Despacho", "Devolución", "Todos"] as const).map((t) => (
            <button key={t} onClick={() => setTipo(t)} className={`rounded-lg px-3 py-1.5 ${tipo === t ? "bg-white/[0.12] text-white" : "text-white/55"}`}>
              {t === "Despacho" ? "Despachos" : t === "Devolución" ? "Devoluciones" : "Todos"}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Cifra titulo="Camiones" valor={String(lista.length)} />
        <Cifra titulo="Toneladas" valor={toneladas(ton) || "0 t"} />
        <Cifra titulo="No asistieron" valor={pct(noAsiste, pasados.length)} detalle={`${noAsiste} de ${pasados.length} con fecha pasada`} />
        <Cifra titulo="Sin hora" valor={pct(sinHora, lista.length)} detalle={`${sinHora} camiones`} />
        <Cifra titulo="Llegaron" valor={String(pasados.filter((c) => c.estado === "Llegó").length)} detalle="marcados como Llegó" />
      </div>

      <section className="vidrio p-4">
        <h2 className="mb-1 font-semibold">Toneladas por semana y familia</h2>
        <Leyenda />
        {cargando ? <div className="py-16 text-center text-white/40">Cargando…</div> : <Barras semanas={semanas} />}
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="vidrio overflow-x-auto p-4">
          <h2 className="mb-3 font-semibold">Por vendedor</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-white/45">
              <tr><th className="pb-2">Vendedor</th><th className="pb-2 text-right">Camiones</th><th className="pb-2 text-right">No asiste</th><th className="pb-2 text-right">%</th><th className="pb-2 text-right">Sin hora</th><th className="pb-2 text-right">%</th><th className="pb-2 text-right">Ton</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {vendedores.map(([v, cs]) => {
                const p = cs.filter((c) => c.fecha < hoy);
                const n = p.filter((c) => c.estado === "No llegó").length;
                const s = cs.filter((c) => !c.hora).length;
                return (
                  <tr key={v} className="border-t border-white/[0.07]">
                    <td className="py-2">{v === "—" ? <span className="text-white/45">Sin vendedor</span> : <>{v} <span className="text-white/45">{VENDEDORES[v] && VENDEDORES[v] !== v ? VENDEDORES[v] : ""}</span></>}</td>
                    <td className="text-right">{cs.length}</td><td className="text-right">{n}</td><td className="text-right text-white/65">{pct(n, p.length)}</td>
                    <td className="text-right">{s}</td><td className="text-right text-white/65">{pct(s, cs.length)}</td>
                    <td className="text-right">{toneladas(cs.reduce((x, c) => x + (c.toneladas || 0), 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <section className="vidrio overflow-x-auto p-4">
          <h2 className="mb-3 font-semibold">Por semana</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-white/45">
              <tr><th className="pb-2">Semana</th><th className="pb-2 text-right">Camiones</th><th className="pb-2 text-right">Ton</th>{SERIES.slice(0, 3).map((s) => <th key={s.clave} className="pb-2 text-right">{s.nombre}</th>)}<th className="pb-2 text-right">No asiste</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {semanas.map(({ lunes, camiones: cs }, i) => (
                <tr key={lunes} className="border-t border-white/[0.07]">
                  <td className="py-2">Semana {i + 1} <span className="text-white/45">· {corto(lunes)}</span></td>
                  <td className="text-right">{cs.length}</td>
                  <td className="text-right">{toneladas(cs.reduce((x, c) => x + (c.toneladas || 0), 0)) || "0 t"}</td>
                  {SERIES.slice(0, 3).map((s) => <td key={s.clave} className="text-right text-white/75">{toneladas(cs.filter((c) => c.familia === s.clave).reduce((x, c) => x + (c.toneladas || 0), 0)) || "—"}</td>)}
                  <td className="text-right">{cs.filter((c) => c.estado === "No llegó").length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

function Cifra({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="vidrio p-4">
      <div className="text-xs uppercase tracking-wide text-white/45">{titulo}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{valor}</div>
      {detalle && <div className="mt-0.5 text-xs text-white/45">{detalle}</div>}
    </motion.div>
  );
}

function Leyenda() {
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-xs text-white/65">
      {SERIES.map((s) => <span key={s.nombre} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.nombre}</span>)}
    </div>
  );
}

/** Barras apiladas: una por semana, segmentos por familia, con 2 px de separación y detalle al pasar el mouse. */
function Barras({ semanas }: { semanas: { lunes: string; camiones: Camion[] }[] }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const datos = semanas.map(({ lunes, camiones }) => ({
    lunes,
    partes: SERIES.map((s) => camiones.filter((c) => (c.familia || "") === s.clave).reduce((x, c) => x + (c.toneladas || 0), 0)),
  }));
  const max = Math.max(1, ...datos.map((d) => d.partes.reduce((a, b) => a + b, 0)));
  const paso = max > 100 ? 50 : max > 40 ? 20 : max > 15 ? 5 : 2;
  const tope = Math.ceil(max / paso) * paso;
  const W = 1100, H = 300, izq = 44, abajo = 28, ancho = (W - izq) / Math.max(1, datos.length);
  const y = (v: number) => (H - abajo) - (v / tope) * (H - abajo - 10);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Toneladas por semana y familia">
        {Array.from({ length: tope / paso + 1 }, (_, i) => i * paso).map((v) => (
          <g key={v}>
            <line x1={izq} x2={W} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.07)" />
            <text x={izq - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,.45)">{v}</text>
          </g>
        ))}
        {datos.map((d, i) => {
          const x = izq + i * ancho + ancho * 0.25, w = ancho * 0.5;
          let base = 0;
          const total = d.partes.reduce((a, b) => a + b, 0);
          return (
            <g key={d.lunes} onMouseEnter={() => setSobre(i)} onMouseLeave={() => setSobre(null)}>
              <rect x={izq + i * ancho} y={0} width={ancho} height={H - abajo} fill={sobre === i ? "rgba(255,255,255,.04)" : "transparent"} />
              {d.partes.map((v, k) => {
                if (!v) return null;
                const y0 = y(base), y1 = y(base + v);
                base += v;
                const ultimo = d.partes.slice(k + 1).every((z) => !z);
                const alto = Math.max(1, y0 - y1 - 2);
                return ultimo
                  ? <path key={k} d={`M${x},${y0 - 2} V${y1 + 4} Q${x},${y1} ${x + 4},${y1} H${x + w - 4} Q${x + w},${y1} ${x + w},${y1 + 4} V${y0 - 2} Z`} fill={SERIES[k].color} />
                  : <rect key={k} x={x} y={y0 - alto - 2 + (k === 0 ? 2 : 0)} width={w} height={alto} fill={SERIES[k].color} />;
              })}
              {total > 0 && <text x={x + w / 2} y={y(total) - 6} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,.7)">{Math.round(total)}</text>}
              <text x={x + w / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,.5)">Sem {i + 1}</text>
            </g>
          );
        })}
      </svg>
      {sobre !== null && (
        <div className="vidrio-fuerte pointer-events-none absolute top-2 w-48 p-3 text-xs" style={{ left: `${Math.min(70, ((sobre + 0.5) / datos.length) * 100)}%` }}>
          <div className="mb-1 font-semibold">Semana {sobre + 1} · {corto(datos[sobre].lunes)}</div>
          {SERIES.map((s, k) => datos[sobre].partes[k] > 0 && (
            <div key={s.nombre} className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.nombre}</span><span className="tabular-nums">{toneladas(datos[sobre].partes[k])}</span></div>
          ))}
        </div>
      )}
    </div>
  );
}
