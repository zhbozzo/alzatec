"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Mail, XCircle } from "lucide-react";
import Cajon from "./Cajon";
import Encabezado from "./Encabezado";
import FormCamion from "./FormCamion";
import ModalCorreo from "./ModalCorreo";
import { useCamiones } from "./datos";
import { useSesion } from "./Sesion";
import { ACENTO, ESTILO, EstadoChip, FamiliaChip, TipoChip, Vacio, VendedorChip, toneladas, Esqueleto, TarjetasCargando, deComercial, porValidar, ESTILO_COMERCIAL, ComercialChip } from "./ui";
import { hoyChile, largo } from "@/lib/fechas";
import { activo } from "@/lib/rampa";
import type { Camion } from "@/lib/tipos";

/** Lo de hoy, en grande, para marcar desde el celular en bodega. */
export default function Hoy() {
  const { puede, puedeEditar, tiposEdita, tiposAgrega } = useSesion();
  const hoy = hoyChile();
  const { camiones, cambiar, crear, cargando } = useCamiones(hoy, hoy);
  const [abierto, setAbierto] = useState<Camion | null>(null);
  const [editar, setEditar] = useState<Camion | null>(null);
  const [correo, setCorreo] = useState<string | null>(null);
  // quien marca llegadas ve todo lo del día; quien agenda un solo tipo ve solo ese
  const tipo = !puede("marcar") && tiposEdita.length === 1 ? tiposEdita[0] : "Todos";
  const lista = camiones.filter((c) => tipo === "Todos" || c.tipo === tipo)
    .sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
  const vigentes = lista.filter(activo);
  const llegaron = vigentes.filter((c) => c.estado === "Llegó").length;
  const no = vigentes.filter((c) => c.estado === "No llegó").length;
  const ton = vigentes.reduce((s, c) => s + (c.toneladas || 0), 0);

  async function marcar(c: Camion, estado: "Llegó" | "No llegó") {
    if (estado === "No llegó" && !confirm(`Se avisará a pendientes para reagendar, con copia a quien agenda ${c.tipo === "Despacho" ? "los despachos" : "las devoluciones"}. ¿Marcar que ${c.cliente} no llegó?`)) return;
    await cambiar(c.id, { estado: c.estado === estado ? "Agendado" : estado });
  }

  return (
    <div className="space-y-4">
      <Encabezado titulo="Hoy" sub={<span className="inline-block first-letter:uppercase">{largo(hoy)}</span>} />
      <section className="vidrio p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Cifra titulo="Camiones" valor={vigentes.length} cargando={cargando} />
          <Cifra titulo="Llegaron" valor={llegaron} color="text-ok" cargando={cargando} />
          <Cifra titulo="No llegaron" valor={no} color="text-malo" cargando={cargando} />
          <Cifra titulo="Toneladas" valor={toneladas(ton) || "0 t"} cargando={cargando} />
        </div>
        {vigentes.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-[11px] text-tinta/40"><span>Avance del día</span><span className="cifra">{llegaron + no} de {vigentes.length} marcados</span></div>
            <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-capa/[0.06]">
              <motion.div className="h-full rounded-full bg-emerald-400" initial={{ width: 0 }} animate={{ width: `${(llegaron / vigentes.length) * 100}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
              <motion.div className="h-full rounded-full bg-rose-400" initial={{ width: 0 }} animate={{ width: `${(no / vigentes.length) * 100}%` }} transition={{ duration: 0.8, ease: "easeOut", delay: 0.1 }} />
            </div>
          </div>
        )}
      </section>

      {cargando ? <TarjetasCargando n={4} /> : !lista.length && <Vacio>No hay camiones para hoy.</Vacio>}
      <div className="grid gap-2.5 xl:grid-cols-2">
        <AnimatePresence initial={false}>
          {lista.map((c, i) => {
            const edita = (puede("marcar") || puedeEditar(c.tipo)) && activo(c);
            return (
              <motion.div layout key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                className={`relative overflow-hidden rounded-[18px] border shadow-[inset_0_1px_0_var(--g-filo),var(--g-sombra)] transition-colors ${ESTILO[c.estado].tarjeta} ${porValidar(c) && c.estado === "Agendado" ? ESTILO_COMERCIAL : ""}`}>
                <span className={`absolute bottom-3 left-0 top-3 w-[3px] rounded-full ${ACENTO[c.tipo]}`} />
                <div className="flex items-center gap-3 p-3 pl-4">
                  <button onClick={() => setAbierto(c)} className="min-w-0 flex-1 text-left">
                    <div className="flex items-center gap-2">
                      <span className="cifra text-[17px] font-semibold">{c.hora || "—"}</span>
                      <TipoChip tipo={c.tipo} />
                      {c.estado !== "Agendado" && <EstadoChip estado={c.estado} />}
                      {deComercial(c) && <ComercialChip />}
                    </div>
                    <div className={`truncate font-semibold ${ESTILO[c.estado].texto}`}>{c.cliente} <span className="font-normal text-tinta/55">· {c.obra}</span></div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-tinta/60">
                      {toneladas(c.toneladas)} <VendedorChip codigo={c.vendedor} /> <FamiliaChip familia={c.familia} />
                      {c.uid && <Mail size={12} className="text-tinta/35" />}
                    </div>
                  </button>
                  {edita && (
                    <div className="flex shrink-0 gap-1.5">
                      <button onClick={() => marcar(c, "Llegó")} className={`flex h-12 w-[62px] flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition ${c.estado === "Llegó" ? "border-emerald-300 bg-emerald-400/40" : "border-capa/15 bg-capa/[0.06] hover:bg-emerald-400/20"}`} aria-label="Llegó"><Check size={18} />Llegó</button>
                      <button onClick={() => marcar(c, "No llegó")} className={`flex h-12 w-[62px] flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition ${c.estado === "No llegó" ? "border-rose-300 bg-rose-500/40" : "border-capa/15 bg-capa/[0.06] hover:bg-rose-500/20"}`} aria-label="No llegó"><XCircle size={18} />No llegó</button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <Cajon camion={(abierto && camiones.find((c) => c.id === abierto.id)) || null} cerrar={() => setAbierto(null)} cambiar={cambiar}
        verCorreo={setCorreo} editar={(c) => { setAbierto(null); setEditar(c); }} />
      <FormCamion abierto={!!editar} cerrar={() => setEditar(null)} titulo="Editar camión" inicial={editar || undefined}
        tiposPermitidos={tiposAgrega} otros={camiones}
        guardar={async (c) => { if (c.id) await cambiar(c.id, c); else await crear(c); setEditar(null); }} />
      <ModalCorreo uid={correo} cerrar={() => setCorreo(null)} />
    </div>
  );
}

function Cifra({ titulo, valor, color = "", cargando }: { titulo: string; valor: number | string; color?: string; cargando?: boolean }) {
  return (
    <div className="rounded-[12px] border border-capa/[0.06] bg-capa/[0.025] px-3.5 py-2.5">
      <div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-tinta/40">{titulo}</div>
      {cargando ? <Esqueleto className="mt-2 h-[26px] w-14" /> : <div className={`cifra mt-0.5 text-[26px] font-semibold ${color}`}>{valor}</div>}
    </div>
  );
}
