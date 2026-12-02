"use client";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ChevronLeft, ChevronRight, Mail, PenLine, Plus } from "lucide-react";
import Cajon from "./Cajon";
import Encabezado from "./Encabezado";
import Segmento, { TIPOS_OPCIONES } from "./Segmento";
import FormCamion from "./FormCamion";
import ModalCorreo from "./ModalCorreo";
import { useCamiones } from "./datos";
import { useSesion } from "./Sesion";
import { ACENTO, ESTILO, ESTILO_COMERCIAL, Esqueleto, FamiliaChip, VendedorChip, deComercial, porValidar, toneladas } from "./ui";
import { corto, diaSemana, hoyChile, lunesDe, rangoSemana, sumarDias } from "@/lib/fechas";
import { HORARIOS, activo, ubicar } from "@/lib/rampa";
import type { Camion, Tipo } from "@/lib/tipos";

const N = HORARIOS.length;
const FILA = 74; // px por carril
const pos = (col: number, ancho = 1, margen = 3) => ({ left: `calc(${(col / N) * 100}% + ${margen}px)`, width: `calc(${(ancho / N) * 100}% - ${2 * margen}px)` });

export default function Pizarra() {
  const { tiposAgrega: tiposEdita, tiposEdita: tiposAgendo, tipoInicial } = useSesion();
  const hoy = hoyChile();
  const [lunes, setLunes] = useState(diaSemana(hoy) === 0 ? sumarDias(hoy, 1) : lunesDe(hoy));
  const [filtro, setFiltro] = useState<Tipo | "Todos">(tipoInicial);
  const { camiones, cambiar, crear, cargando } = useCamiones(lunes, sumarDias(lunes, 6));
  const [abierto, setAbierto] = useState<Camion | null>(null);
  const [form, setForm] = useState<{ titulo: string; inicial: Partial<Camion> } | null>(null);
  const [correo, setCorreo] = useState<string | null>(null);

  const visibles = camiones.filter((c) => filtro === "Todos" || c.tipo === filtro);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
    .filter((d, i) => i < 5 || visibles.some((c) => c.fecha === d));
  const porDia = useMemo(() => Object.fromEntries(dias.map((d) => [d, ubicar(visibles.filter((c) => c.fecha === d))])), [visibles, dias]);
  const choques = Object.values(porDia).reduce((n, u) => n + u.conHora.filter((x) => x.choque).length, 0);
  const actual = abierto && camiones.find((c) => c.id === abierto.id);
  // los despachos que llegan por correo pueden venir sin vendedor o familia (lo anota Pato, como en su pizarra)
  const incompleto = (c: Camion) => c.tipo === "Despacho" && activo(c) && (!c.vendedor || !c.familia);
  const faltan = visibles.filter(incompleto).length;
  const sinValidar = visibles.filter((c) => porValidar(c) && activo(c) && tiposAgendo.includes(c.tipo));

  function agregar(fecha = "", hora = "") {
    if (!tiposEdita.length) return;
    setForm({ titulo: "Agregar camión", inicial: { fecha, hora, tipo: filtro !== "Todos" && tiposEdita.includes(filtro) ? filtro : tiposEdita[0] } });
  }

  return (
    <div className="space-y-4">
      <Encabezado titulo="Pizarra" sub={<>Semana del {rangoSemana(lunes)} · {cargando ? "cargando…" : <>{visibles.filter(activo).length} camiones · <span className="cifra">{toneladas(visibles.filter(activo).reduce((s, c) => s + (c.toneladas || 0), 0)) || "0 t"}</span></>}</>}>
        <div className="flex items-center rounded-[11px] border border-capa/[0.07] bg-capa/[0.04] p-[3px]">
          <button className="grid h-8 w-8 place-items-center rounded-[8px] text-tinta/60 hover:bg-capa/[0.06] hover:text-tinta" onClick={() => setLunes(sumarDias(lunes, -7))} aria-label="Semana anterior"><ChevronLeft size={16} /></button>
          <button className="h-8 rounded-[8px] px-3 text-[13px] text-tinta/75 hover:bg-capa/[0.06] hover:text-tinta" onClick={() => setLunes(diaSemana(hoy) === 0 ? sumarDias(hoy, 1) : lunesDe(hoy))}>Esta semana</button>
          <button className="grid h-8 w-8 place-items-center rounded-[8px] text-tinta/60 hover:bg-capa/[0.06] hover:text-tinta" onClick={() => setLunes(sumarDias(lunes, 7))} aria-label="Semana siguiente"><ChevronRight size={16} /></button>
        </div>
        <Segmento opciones={TIPOS_OPCIONES} valor={filtro} cambiar={setFiltro} />
        {tiposEdita.length > 0 && <button className="boton-primario" onClick={() => agregar(hoy >= lunes && hoy <= sumarDias(lunes, 6) ? hoy : lunes)}><Plus size={15} strokeWidth={2.2} />Agregar camión</button>}
      </Encabezado>

      {sinValidar.length > 0 && (
        <button onClick={() => setAbierto(sinValidar[0])} className="vidrio flex w-full items-center gap-2.5 !border-violet-400/40 px-4 py-2.5 text-left text-[14px] text-tinta/75">
          <span className="h-3 w-4 rounded-[4px] border border-violet-400/70 bg-violet-400/25" />
          {sinValidar.length} {sinValidar.length === 1 ? "camión anotado por un comercial falta" : "camiones anotados por comerciales faltan"} por validar esta semana. Haz clic para revisar{sinValidar.length > 1 ? " el primero" : "lo"}.
        </button>
      )}
      {faltan > 0 && tiposAgendo.includes("Despacho") && (
        <div className="vidrio flex items-center gap-2.5 px-4 py-2.5 text-[14px] text-tinta/75">
          <span className="chip bg-aviso/[0.18] font-semibold text-aviso">falta</span>
          {faltan} {faltan === 1 ? "despacho no tiene" : "despachos no tienen"} vendedor o familia esta semana. Haz clic en el camión y completa lo que falta.
        </div>
      )}
      {choques > 0 && (
        <div className="vidrio flex items-center gap-2.5 !border-aviso/30 px-4 py-2.5 text-[14px] font-medium text-aviso">
          <AlertTriangle size={16} className="text-aviso" /> {choques} camiones comparten horario esta semana. Están marcados con borde ámbar.
        </div>
      )}

      {/* Escritorio: días por horarios, como la pizarra de bodega */}
      <section className="vidrio hidden overflow-x-auto p-2 lg:block">
        <div className="min-w-[1180px]">
          <div className="flex px-1 text-[11px] font-medium text-tinta/35">
            <div className="w-[128px] shrink-0" />
            <div className="relative h-6 flex-1">
              {HORARIOS.map((h, i) => <div key={h} className="absolute text-center" style={pos(i, 1, 0)}>{h}</div>)}
            </div>
            <div className="w-[190px] shrink-0 pb-2 pl-3">Sin hora</div>
            <div className="w-[118px] shrink-0 pb-2 pl-3">Total</div>
          </div>
          {dias.map((d, fila) => {
            const { conHora, sinHora, carriles } = porDia[d];
            const delDia = visibles.filter((c) => c.fecha === d && activo(c));
            const t = (f?: string) => delDia.filter((c) => !f || c.familia === f).reduce((s, c) => s + (c.toneladas || 0), 0);
            const esHoy = d === hoy;
            return (
              <motion.div key={d} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: fila * 0.04 }}
                className={`relative flex rounded-[14px] ${esHoy ? "bg-gradient-to-r from-despacho/[0.09] via-despacho/[0.03] to-transparent ring-1 ring-inset ring-despacho/25" : fila % 2 ? "" : "bg-capa/[0.012]"}`}>
                <div className="w-[128px] shrink-0 px-2 py-3">
                  <div className={`text-[13.5px] font-semibold tracking-tight first-letter:uppercase ${esHoy ? "text-despacho-tinta" : "text-tinta/90"}`}>{corto(d)}</div>
                  <div className="text-[11.5px] text-tinta/40">{esHoy ? <span className="mr-1 rounded bg-despacho/20 px-1 py-px text-[10px] font-semibold uppercase tracking-wider text-despacho-tinta">Hoy</span> : null}{cargando ? <Esqueleto className="mt-1 inline-block h-3 w-16 align-middle" /> : `${delDia.length} camiones`}</div>
                </div>
                <div className="relative flex-1" style={{ height: Math.max(carriles, 1) * FILA + 10 }}>
                  {HORARIOS.map((h, i) => (
                    <button key={h} onClick={() => agregar(d, h)} disabled={!tiposEdita.length}
                      className={`group absolute top-0 h-full border-l border-capa/[0.04] ${i === 9 ? "!border-l-2 !border-dashed !border-capa/[0.08]" : ""} transition-colors hover:bg-capa/[0.025]`}
                      style={pos(i, 1, 0)} aria-label={`Agregar el ${corto(d)} a las ${h}`}>
                      {tiposEdita.length > 0 && <Plus size={13} className="mx-auto text-tinta/0 transition group-hover:text-tinta/25" />}
                    </button>
                  ))}
                  {cargando && [fila % 3, 3 + ((fila * 2) % 4), 10 - (fila % 2)].map((col, k) => (
                    <div key={k} className="absolute rounded-[12px] border border-capa/[0.05] bg-capa/[0.02] p-2.5" style={{ ...pos(col, k === 1 ? 2 : 1), top: 5, height: FILA - 8 }}>
                      <Esqueleto className="h-3 w-4/5" /><Esqueleto className="mt-2 h-2.5 w-1/2" /><Esqueleto className="mt-2.5 h-2.5 w-1/3" />
                    </div>
                  ))}
                  {conHora.map(({ camion: c, col, ancho, carril, choque }) => (
                    <motion.button key={c.id} onClick={() => setAbierto(c)} title={`${c.cliente}${c.obra ? " · " + c.obra : ""}${c.toneladas !== null ? " · " + toneladas(c.toneladas) : ""}${incompleto(c) ? " · falta vendedor o familia" : ""}${deComercial(c) ? (porValidar(c) ? " · anotado por un comercial, sin validar" : " · anotado por un comercial") : ""}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                      className={`absolute overflow-hidden rounded-[12px] border text-left shadow-[inset_0_1px_0_var(--g-filo),0_6px_16px_-10px_rgba(4,35,78,.35)] hover:z-20 hover:-translate-y-0.5 hover:!bg-[var(--g-sup-hover)] ${ancho === 1 ? "hover:min-w-[190px]" : ""} [transition:min-width_.2s,transform_.2s,border-color_.2s,box-shadow_.2s] transition-[border-color,box-shadow] hover:shadow-[0_10px_30px_-10px_rgba(0,0,0,.7)] ${ESTILO[c.estado].tarjeta} ${porValidar(c) && c.estado === "Agendado" ? ESTILO_COMERCIAL : ""} ${choque ? "!border-aviso/70 ring-2 ring-aviso/20" : ""}`}
                      style={{ ...pos(col, ancho), top: carril * FILA + 5, height: FILA - 8 }}>
                      <span className={`absolute bottom-2 left-0 top-2 w-[2px] rounded-full ${ACENTO[c.tipo]}`} />
                      {c.estado !== "Agendado" && <span className={`absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${ESTILO[c.estado].punto}`} />}
                      {deComercial(c) && !porValidar(c) && <span className="absolute right-2 bottom-2 h-1.5 w-1.5 rounded-full bg-violet-500" title="anotado por un comercial" />}
                      <div className="flex h-full flex-col justify-between py-2 pl-3 pr-2">
                        {ancho === 1 ? (
                          // angosto: el nombre del cliente en dos líneas en vez de cortarlo
                          <div className={`line-clamp-2 break-words pr-1 text-[11.5px] font-semibold leading-[1.15] tracking-tight text-tinta/95 ${ESTILO[c.estado].texto}`}>{c.cliente}</div>
                        ) : (
                          <>
                            <div className={`truncate pr-2 text-[12.5px] font-semibold leading-tight tracking-tight text-tinta/95 ${ESTILO[c.estado].texto}`}>{c.cliente}</div>
                            <div className="truncate text-[11px] text-tinta/45">{c.obra || c.camion}</div>
                          </>
                        )}
                        <div className="flex items-center gap-1 overflow-hidden whitespace-nowrap">
                          {c.toneladas !== null && <span className="cifra text-[11px] font-medium text-tinta/75">{toneladas(c.toneladas)}</span>}
                          <VendedorChip codigo={c.vendedor} /><FamiliaChip familia={c.familia} />
                          {incompleto(c) && <span className="chip bg-aviso/[0.18] !px-1 font-semibold text-aviso">falta</span>}
                          {c.uid ? <Mail size={11} className="ml-auto shrink-0 text-tinta/25" /> : <PenLine size={11} className="ml-auto shrink-0 text-tinta/25" />}
                        </div>
                      </div>
                    </motion.button>
                  ))}
                </div>
                <div className="w-[190px] shrink-0 space-y-1 border-l border-capa/[0.05] p-1.5">
                  {sinHora.map((c) => (
                    <button key={c.id} onClick={() => setAbierto(c)} className={`relative block w-full overflow-hidden rounded-[9px] border py-1.5 pl-3 pr-2 text-left text-[12px] transition-colors ${ESTILO[c.estado].tarjeta} ${porValidar(c) && c.estado === "Agendado" ? ESTILO_COMERCIAL : ""}`}>
                      <span className={`absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-full ${ACENTO[c.tipo]}`} />
                      <span className={`font-semibold text-tinta/90 ${ESTILO[c.estado].texto}`}>{c.cliente}</span>
                      <span className="text-tinta/40"> · {c.horaTexto && c.horaTexto !== "sin hora" ? c.horaTexto : c.obra}</span>
                      {c.toneladas !== null && <span className="cifra float-right text-tinta/55">{toneladas(c.toneladas)}</span>}
                    </button>
                  ))}
                </div>
                <div className="w-[118px] shrink-0 border-l border-capa/[0.05] px-3 py-2.5 text-[11px] text-tinta/50">
                  {cargando ? <Esqueleto className="h-4 w-12" /> : <div className="cifra text-[15px] font-semibold text-tinta">{toneladas(t()) || "0 t"}</div>}
                  <div className="mt-1 flex flex-wrap gap-x-2">
                    {(["M", "E", "A"] as const).map((f) => t(f) > 0 && <span key={f}><FamiliaChip familia={f} /> {toneladas(t(f))}</span>)}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Celular: un día debajo del otro */}
      <section className="space-y-3 lg:hidden">
        {dias.map((d) => {
          const lista = visibles.filter((c) => c.fecha === d).sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
          return (
            <div key={d} className={`vidrio p-3 ${d === hoy ? "ring-1 ring-despacho/50" : ""}`}>
              <div className="mb-2 flex items-baseline justify-between">
                <div className="font-semibold first-letter:uppercase">{corto(d)}{d === hoy ? " · hoy" : ""}</div>
                <div className="text-xs text-tinta/50">{cargando ? "" : `${lista.filter(activo).length} camiones`}</div>
              </div>
              <div className="space-y-1.5">
                {lista.map((c) => (
                  <button key={c.id} onClick={() => setAbierto(c)} className={`relative flex w-full items-center gap-3 overflow-hidden rounded-xl border px-3 py-2 text-left ${ESTILO[c.estado].tarjeta} ${porValidar(c) && c.estado === "Agendado" ? ESTILO_COMERCIAL : ""}`}>
                    <span className={`absolute inset-y-0 left-0 w-1 ${ACENTO[c.tipo]}`} />
                    <span className="w-12 shrink-0 text-sm font-semibold">{c.hora || "—"}</span>
                    <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-medium ${ESTILO[c.estado].texto}`}>{c.cliente}</span><span className="block truncate text-xs text-tinta/50">{c.obra}</span></span>
                    <span className="text-xs text-tinta/70">{toneladas(c.toneladas)}</span>
                  </button>
                ))}
                {cargando && !lista.length && [0, 1].map((k) => <Esqueleto key={k} className="h-12 w-full !rounded-xl" />)}
                {!cargando && !lista.length && <div className="py-2 text-center text-xs text-tinta/40">Sin camiones</div>}
              </div>
            </div>
          );
        })}
      </section>

      <Leyenda />

      <Cajon camion={actual || null} cerrar={() => setAbierto(null)} cambiar={cambiar} verCorreo={setCorreo}
        editar={(c) => { setAbierto(null); setForm({ titulo: "Editar camión", inicial: c }); }} />
      <FormCamion abierto={!!form} cerrar={() => setForm(null)} titulo={form?.titulo || ""} inicial={form?.inicial}
        tiposPermitidos={tiposEdita} otros={camiones}
        guardar={async (c) => {
          if (c.id) await cambiar(c.id, c); else await crear(c);
          setForm(null);
        }} />
      <ModalCorreo uid={correo} cerrar={() => setCorreo(null)} />
    </div>
  );
}

function Leyenda() {
  const items: [string, string][] = [
    ["bg-capa/60", "Agendado"], ["bg-emerald-400", "Llegó"], ["bg-rose-400", "No llegó"], ["bg-amber-300", "Revisar"],
    ["bg-orange-400", "Reagendado"], ["bg-slate-400", "Anulado"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-tinta/50">
      {items.map(([c, n]) => <span key={n} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${c}`} />{n}</span>)}
      <span className="flex items-center gap-1.5"><span className="h-3 w-1 rounded bg-despacho" />Despacho</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-1 rounded bg-devolucion" />Devolución</span>
      <span className="flex items-center gap-1.5"><Mail size={12} />vino de un correo</span>
      <span className="flex items-center gap-1.5"><PenLine size={12} />agregado a mano</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-[3px] border border-violet-400/70 bg-violet-400/20" />anotado por un comercial, sin validar</span>
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-violet-500" />anotado por un comercial</span>
    </div>
  );
}
