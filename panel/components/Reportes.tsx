"use client";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import Encabezado from "./Encabezado";
import Segmento, { TIPOS_OPCIONES } from "./Segmento";
import { useCamiones, useVendedores } from "./datos";
import { useSesion } from "./Sesion";
import { AreaDiaria, BarrasSemana, Chispa, Contador, Dona, FAMILIA_COLOR, FAMILIA_NOMBRE, Ranking } from "./graficos";
import { toneladas, Esqueleto } from "./ui";
import { corto, diaSemana, finDeMes, hoyChile, largo, lunesDe, nombreMes, sumarDias, sumarMeses } from "@/lib/fechas";
import { activo } from "@/lib/rampa";
import { type Camion, type Tipo } from "@/lib/tipos";

const suma = (cs: Camion[]) => cs.reduce((s, c) => s + (c.toneladas || 0), 0);
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);

function metricas(cs: Camion[], hoy: string) {
  const pasados = cs.filter((c) => c.fecha < hoy || (c.fecha === hoy && c.estado !== "Agendado"));
  return {
    camiones: cs.length, ton: suma(cs),
    noAsiste: pct(pasados.filter((c) => c.estado === "No llegó").length, pasados.length),
    nNoAsiste: pasados.filter((c) => c.estado === "No llegó").length, pasados: pasados.length,
    sinHora: pct(cs.filter((c) => !c.hora).length, cs.length), nSinHora: cs.filter((c) => !c.hora).length,
  };
}

export default function Reportes() {
  const VENDEDORES = useVendedores();
  const { tipoInicial } = useSesion();
  const hoy = hoyChile();
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [tipo, setTipo] = useState<Tipo | "Todos">(tipoInicial);
  const anterior = sumarMeses(mes, -1);
  const { camiones, cargando } = useCamiones(`${anterior}-01`, finDeMes(mes));
  const filtrar = (cs: Camion[]) => cs.filter((c) => activo(c) && (tipo === "Todos" || c.tipo === tipo));
  const lista = useMemo(() => filtrar(camiones.filter((c) => c.fecha.startsWith(mes))), [camiones, mes, tipo]); // eslint-disable-line react-hooks/exhaustive-deps
  const previa = useMemo(() => filtrar(camiones.filter((c) => c.fecha.startsWith(anterior))), [camiones, anterior, tipo]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mes en curso: las cifras van hasta hoy y se comparan con los mismos días del mes anterior (1–2 dic vs 1–2 nov);
  // lo agendado para el resto del mes se muestra aparte. Un mes cerrado se compara completo con el anterior.
  const enCurso = mes === hoy.slice(0, 7);
  const dia = enCurso ? hoy.slice(8, 10) : "31";
  const hastaHoy = (cs: Camion[]) => cs.filter((c) => c.fecha.slice(8, 10) <= dia);
  const m = metricas(hastaHoy(lista), hoy), p = metricas(hastaHoy(previa), hoy);
  const resto = enCurso ? lista.filter((c) => c.fecha.slice(8, 10) > dia) : [];
  const mesAnt = nombreMes(anterior).split(" ")[0];
  const contra = enCurso ? `vs 1–${Number(dia)} ${mesAnt.slice(0, 3)}` : `vs ${mesAnt}`;

  const dias = useMemo(() => {
    const out: string[] = [];
    for (let d = `${mes}-01`; d <= finDeMes(mes); d = sumarDias(d, 1))
      if ((diaSemana(d) >= 1 && diaSemana(d) <= 5) || lista.some((c) => c.fecha === d)) out.push(d);
    return out;
  }, [mes, lista]);
  const porDia = dias.map((d) => lista.filter((c) => c.fecha === d));

  const semanas = useMemo(() => {
    const out: { lunes: string; cs: Camion[] }[] = [];
    for (let l = lunesDe(`${mes}-01`); l <= finDeMes(mes); l = sumarDias(l, 7)) {
      if (sumarDias(l, 4) < `${mes}-01`) continue;
      out.push({ lunes: l, cs: lista.filter((c) => c.fecha >= l && c.fecha <= sumarDias(l, 6)) });
    }
    return out;
  }, [lista, mes]);

  const vendedores = useMemo(() => {
    const g = new Map<string, Camion[]>();
    for (const c of lista) g.set(c.vendedor || "—", [...(g.get(c.vendedor || "—") || []), c]);
    return [...g.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [lista]);

  const familias = ["M", "E", "A", ""].map((f) => ({ clave: f, nombre: FAMILIA_NOMBRE[f], color: FAMILIA_COLOR[f], valor: suma(lista.filter((c) => (c.familia || "") === f)) }));

  return (
    <div className="space-y-4">
      <Encabezado titulo="Reportes" sub="Camiones, toneladas, no asiste y sin hora por vendedor, del mes.">
        <div className="flex items-center rounded-[11px] border border-capa/[0.07] bg-capa/[0.04] p-[3px]">
          <button className="grid h-8 w-8 place-items-center rounded-[8px] text-tinta/60 hover:bg-capa/[0.06] hover:text-tinta" onClick={() => setMes(sumarMeses(mes, -1))} aria-label="Mes anterior"><ChevronLeft size={16} /></button>
          <span className="w-36 text-center text-[13px] font-medium first-letter:uppercase">{nombreMes(mes)}</span>
          <button className="grid h-8 w-8 place-items-center rounded-[8px] text-tinta/60 hover:bg-capa/[0.06] hover:text-tinta" onClick={() => setMes(sumarMeses(mes, 1))} aria-label="Mes siguiente"><ChevronRight size={16} /></button>
        </div>
        <Segmento opciones={TIPOS_OPCIONES} valor={tipo} cambiar={setTipo} />
      </Encabezado>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra cargando={cargando} i={0} titulo={enCurso ? "Camiones hasta hoy" : "Camiones"} valor={m.camiones} delta={pct(m.camiones - p.camiones, p.camiones)} unidadDelta="%" serie={porDia.map((cs) => cs.length)} detalle={`${contra}${resto.length ? ` · ${resto.length} más agendados` : ""}`} />
        <Cifra cargando={cargando} i={1} titulo={enCurso ? "Toneladas hasta hoy" : "Toneladas"} valor={m.ton} decimales={1} sufijo=" t" delta={pct(m.ton - p.ton, p.ton)} unidadDelta="%" serie={porDia.map(suma)} detalle={`${contra}${resto.length ? ` · ${toneladas(suma(resto))} más agendadas` : ""}`} />
        <Cifra cargando={cargando} i={2} titulo="No asistieron" valor={m.noAsiste} sufijo="%" delta={m.noAsiste - p.noAsiste} unidadDelta=" pts" serie={porDia.map((cs) => cs.filter((c) => c.estado === "No llegó").length)} detalle={`${m.nNoAsiste} de ${m.pasados} · ${contra}`} />
        <Cifra cargando={cargando} i={3} titulo="Sin hora" valor={m.sinHora} sufijo="%" delta={m.sinHora - p.sinHora} unidadDelta=" pts" serie={porDia.map((cs) => cs.filter((c) => !c.hora).length)} detalle={`${m.nSinHora} sin hora fija · ${contra}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta titulo="Toneladas por día" sub="Días hábiles del mes; pasa el mouse para ver el detalle." className="lg:col-span-2">
          {cargando ? <Cargando /> : <AreaDiaria puntos={dias.map((d, i) => ({ etiqueta: largo(d), corto: corto(d).split(" ").slice(1).join(" "), valor: suma(porDia[i]), camiones: porDia[i].length }))} />}
        </Tarjeta>
        <Tarjeta titulo="Por familia" sub="Toneladas del mes">
          {cargando ? <Cargando /> : <Dona partes={familias.filter((f) => f.valor > 0)} total={m.ton} />}
        </Tarjeta>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Toneladas por semana" sub="Apiladas por familia">
          <div className="mb-2 flex flex-wrap gap-3 text-[11.5px] text-tinta/55">
            {familias.map((f) => <span key={f.clave} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px]" style={{ background: f.color }} />{f.nombre}</span>)}
          </div>
          {cargando ? <Cargando /> : <BarrasSemana semanas={semanas.map((s, i) => ({ nombre: `Sem ${i + 1}`, detalle: `desde el ${corto(s.lunes)}`, partes: ["M", "E", "A", ""].map((f) => ({ clave: f, valor: suma(s.cs.filter((c) => (c.familia || "") === f)) })) }))} />}
        </Tarjeta>
        <Tarjeta titulo="No asiste por vendedor" sub="Porcentaje de sus camiones con fecha pasada que no llegaron">
          {cargando ? <Cargando /> : <Ranking filas={vendedores.filter(([v]) => v !== "—").map(([v, cs]) => {
            const pas = cs.filter((c) => c.fecha < hoy);
            const n = pas.filter((c) => c.estado === "No llegó").length;
            return { nombre: v, detalle: `${VENDEDORES[v] && VENDEDORES[v] !== v ? VENDEDORES[v] + " · " : ""}${n} de ${pas.length}`, valor: pct(n, pas.length), texto: "" };
          }).sort((a, b) => b.valor - a.valor)} formato={(v) => `${Math.round(v)}%`} />}
        </Tarjeta>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Tarjeta titulo="Detalle por vendedor">
          <Tabla cabeza={["Vendedor", "Camiones", "No asiste", "%", "Sin hora", "%", "Toneladas"]}
            filas={vendedores.map(([v, cs]) => {
              const pas = cs.filter((c) => c.fecha < hoy), n = pas.filter((c) => c.estado === "No llegó").length, s = cs.filter((c) => !c.hora).length;
              return [v === "—" ? "Sin vendedor" : `${v}${VENDEDORES[v] && VENDEDORES[v] !== v ? " · " + VENDEDORES[v] : ""}`, cs.length, n, `${Math.round(pct(n, pas.length))}%`, s, `${Math.round(pct(s, cs.length))}%`, toneladas(suma(cs)) || "0 t"];
            })} />
        </Tarjeta>
        <Tarjeta titulo="Detalle por semana">
          <Tabla cabeza={["Semana", "Camiones", "Toneladas", "Multi", "Euro", "Alzap", "No asiste"]}
            filas={semanas.map(({ lunes, cs }, i) => [`Sem ${i + 1} · ${corto(lunes)}`, cs.length, toneladas(suma(cs)) || "0 t",
              ...["M", "E", "A"].map((f) => toneladas(suma(cs.filter((c) => c.familia === f))) || "—"), cs.filter((c) => c.estado === "No llegó").length])} />
        </Tarjeta>
      </div>
    </div>
  );
}

function Cifra({ i, titulo, valor, decimales = 0, sufijo = "", delta, unidadDelta, serie, detalle, cargando }: {
  cargando?: boolean; i: number; titulo: string; valor: number; decimales?: number; sufijo?: string; delta: number; unidadDelta: string; serie: number[]; detalle: string;
}) {
  const sube = delta >= 0;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.4 }} className="vidrio overflow-hidden p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-tinta/40">{titulo}</div>
          {cargando ? <Esqueleto className="mt-2 h-[30px] w-20" /> : <div className="cifra mt-1.5 text-[30px] font-semibold leading-none"><Contador valor={valor} decimales={decimales} sufijo={sufijo} /></div>}
        </div>
        {!cargando && <Chispa valores={serie} />}
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[11.5px] text-tinta/45">
        {cargando ? <Esqueleto className="h-3 w-32" /> : Number.isFinite(delta) && delta !== 0 && (
          <span className="inline-flex items-center gap-0.5 rounded-md bg-capa/[0.06] px-1.5 py-0.5 font-medium text-tinta/75">
            {sube ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            <span className="cifra">{Math.abs(delta).toLocaleString("es-CL", { maximumFractionDigits: unidadDelta === "%" ? 0 : 1 })}{unidadDelta}</span>
          </span>
        )}
        {!cargando && <span className="truncate">{detalle}</span>}
      </div>
    </motion.div>
  );
}

function Tarjeta({ titulo, sub, className = "", children }: { titulo: string; sub?: string; className?: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.15 }} className={`vidrio p-5 ${className}`}>
      <div className="mb-4">
        <h2 className="text-[14.5px] font-semibold tracking-tight">{titulo}</h2>
        {sub && <p className="mt-0.5 text-[12px] text-tinta/40">{sub}</p>}
      </div>
      {children}
    </motion.section>
  );
}

function Tabla({ cabeza, filas }: { cabeza: string[]; filas: (string | number)[][] }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead><tr>{cabeza.map((c, i) => <th key={c + i} className={`px-1 pb-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-tinta/35 ${i ? "text-right" : "text-left"}`}>{c}</th>)}</tr></thead>
        <tbody>
          {filas.map((f, k) => (
            <tr key={k} className="border-t border-capa/[0.05] transition-colors hover:bg-capa/[0.02]">
              {f.map((v, i) => <td key={i} className={`px-1 py-2 ${i ? "cifra text-right text-tinta/75" : "text-tinta/85"}`}>{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Cargando = () => <Esqueleto className="h-[240px] w-full !rounded-xl" />;
