"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Mail, XCircle } from "lucide-react";
import Cajon from "./Cajon";
import FormCamion from "./FormCamion";
import ModalCorreo from "./ModalCorreo";
import { useCamiones } from "./datos";
import { useSesion } from "./Sesion";
import { ACENTO, ESTILO, EstadoChip, FamiliaChip, TipoChip, Vacio, VendedorChip, toneladas } from "./ui";
import { hoyChile, largo } from "@/lib/fechas";
import { activo } from "@/lib/rampa";
import { ROLES, type Camion } from "@/lib/tipos";

/** Lo de hoy, en grande, para marcar desde el celular en bodega. */
export default function Hoy() {
  const { rol, puedeEditar } = useSesion();
  const hoy = hoyChile();
  const { camiones, cambiar, crear } = useCamiones(hoy, hoy);
  const [abierto, setAbierto] = useState<Camion | null>(null);
  const [editar, setEditar] = useState<Camion | null>(null);
  const [correo, setCorreo] = useState<string | null>(null);
  const tipo = ROLES[rol].tipo;
  const lista = camiones.filter((c) => tipo === "Todos" || c.tipo === tipo || rol === "bodega")
    .sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
  const vigentes = lista.filter(activo);
  const llegaron = vigentes.filter((c) => c.estado === "Llegó").length;
  const no = vigentes.filter((c) => c.estado === "No llegó").length;
  const ton = vigentes.reduce((s, c) => s + (c.toneladas || 0), 0);

  async function marcar(c: Camion, estado: "Llegó" | "No llegó") {
    if (estado === "No llegó" && !confirm(`Se avisará a pendientes para reagendar, con copia a ${c.tipo === "Despacho" ? "Andrea" : "Javier"}. ¿Marcar que ${c.cliente} no llegó?`)) return;
    await cambiar(c.id, { estado: c.estado === estado ? "Agendado" : estado });
  }

  return (
    <div className="space-y-4">
      <header className="vidrio p-4">
        <h1 className="text-xl font-semibold">Hoy</h1>
        <p className="text-sm text-white/55 first-letter:uppercase">{largo(hoy)}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Cifra titulo="Camiones" valor={vigentes.length} />
          <Cifra titulo="Llegaron" valor={llegaron} color="text-emerald-300" />
          <Cifra titulo="No llegaron" valor={no} color="text-rose-300" />
          <Cifra titulo="Toneladas" valor={toneladas(ton) || "0 t"} />
        </div>
        {vigentes.length > 0 && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full bg-gradient-to-r from-emerald-400 to-teal-300" initial={{ width: 0 }} animate={{ width: `${((llegaron + no) / vigentes.length) * 100}%` }} />
          </div>
        )}
      </header>

      {!lista.length && <Vacio>No hay camiones para hoy.</Vacio>}
      <div className="grid gap-2.5 xl:grid-cols-2">
        <AnimatePresence initial={false}>
          {lista.map((c, i) => {
            const edita = puedeEditar(c.tipo) && activo(c);
            return (
              <motion.div layout key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                className={`relative overflow-hidden rounded-2xl border backdrop-blur-xl ${ESTILO[c.estado].tarjeta}`}>
                <span className={`absolute inset-y-0 left-0 w-1.5 ${ACENTO[c.tipo]}`} />
                <div className="flex items-center gap-3 p-3 pl-4">
                  <button onClick={() => setAbierto(c)} className="min-w-0 flex-1 text-left">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-bold tabular-nums">{c.hora || "—"}</span>
                      <TipoChip tipo={c.tipo} />
                      {c.estado !== "Agendado" && <EstadoChip estado={c.estado} />}
                    </div>
                    <div className={`truncate font-semibold ${ESTILO[c.estado].texto}`}>{c.cliente} <span className="font-normal text-white/55">· {c.obra}</span></div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-white/60">
                      {toneladas(c.toneladas)} <VendedorChip codigo={c.vendedor} /> <FamiliaChip familia={c.familia} />
                      {c.uid && <Mail size={12} className="text-white/35" />}
                    </div>
                  </button>
                  {edita && (
                    <div className="flex shrink-0 gap-1.5">
                      <button onClick={() => marcar(c, "Llegó")} className={`grid h-12 w-12 place-items-center rounded-xl border transition ${c.estado === "Llegó" ? "border-emerald-300 bg-emerald-400/40" : "border-white/15 bg-white/[0.06] hover:bg-emerald-400/20"}`} aria-label="Llegó"><Check /></button>
                      <button onClick={() => marcar(c, "No llegó")} className={`grid h-12 w-12 place-items-center rounded-xl border transition ${c.estado === "No llegó" ? "border-rose-300 bg-rose-500/40" : "border-white/15 bg-white/[0.06] hover:bg-rose-500/20"}`} aria-label="No llegó"><XCircle /></button>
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
        tiposPermitidos={ROLES[rol].edita} otros={camiones}
        guardar={async (c) => { if (c.id) await cambiar(c.id, c); else await crear(c); setEditar(null); }} />
      <ModalCorreo uid={correo} cerrar={() => setCorreo(null)} />
    </div>
  );
}

function Cifra({ titulo, valor, color = "" }: { titulo: string; valor: number | string; color?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-white/45">{titulo}</div>
      <div className={`text-2xl font-bold tabular-nums ${color}`}>{valor}</div>
    </div>
  );
}
