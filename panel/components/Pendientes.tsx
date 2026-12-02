"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarPlus, CheckCheck, Mail } from "lucide-react";
import FormCamion from "./FormCamion";
import ModalCorreo from "./ModalCorreo";
import { useCamiones, usePendientes } from "./datos";
import { useSesion } from "./Sesion";
import { Modal, TipoChip, Vacio } from "./ui";
import { hoyChile, sumarDias } from "@/lib/fechas";
import { FALTA, ROLES, type Camion, type Pendiente, type Tipo } from "@/lib/tipos";

const MOTIVOS = ["Se confirmó por teléfono o WhatsApp", "Ya estaba en la agenda", "El cliente no lo va a retirar", "Otro"];

/** Lo que el cliente pidió y todavía nadie confirmó. Se cierra al agendarlo o a mano. */
export default function Pendientes() {
  const { rol } = useSesion();
  const { pendientes, cambiar } = usePendientes();
  const hoy = hoyChile();
  const { camiones, crear } = useCamiones(sumarDias(hoy, -7), sumarDias(hoy, 60));
  const [ver, setVer] = useState<"abierto" | "cerrado">("abierto");
  const [tipo, setTipo] = useState<Tipo | "Todos">(ROLES[rol].tipo);
  const [agendar, setAgendar] = useState<Pendiente | null>(null);
  const [cerrar, setCerrar] = useState<Pendiente | null>(null);
  const [correo, setCorreo] = useState<string | null>(null);
  const edita = rol !== "gerencia";

  const lista = useMemo(() => pendientes
    .filter((p) => p.estado === ver && (tipo === "Todos" || p.tipo === tipo))
    .sort((a, b) => b.fecha.localeCompare(a.fecha)), [pendientes, ver, tipo]);
  const abiertos = pendientes.filter((p) => p.estado === "abierto" && (tipo === "Todos" || p.tipo === tipo)).length;

  return (
    <div className="space-y-4">
      <header className="vidrio flex flex-wrap items-center gap-3 p-4">
        <div className="mr-auto">
          <h1 className="text-xl font-semibold">Pendientes por confirmar</h1>
          <p className="text-sm text-white/55">{abiertos} abiertos: el cliente pidió un despacho o devolución y todavía no tiene día y hora confirmados.</p>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-white/[0.04] p-1 text-sm">
          {(["Despacho", "Devolución", "Todos"] as const).map((t) => (
            <button key={t} onClick={() => setTipo(t)} className={`rounded-lg px-3 py-1.5 ${tipo === t ? "bg-white/[0.12] text-white" : "text-white/55"}`}>
              {t === "Despacho" ? "Despachos" : t === "Devolución" ? "Devoluciones" : "Todos"}
            </button>
          ))}
        </div>
        <div className="flex rounded-xl border border-white/10 bg-white/[0.04] p-1 text-sm">
          {(["abierto", "cerrado"] as const).map((v) => (
            <button key={v} onClick={() => setVer(v)} className={`rounded-lg px-3 py-1.5 ${ver === v ? "bg-white/[0.12] text-white" : "text-white/55"}`}>{v === "abierto" ? "Abiertos" : "Cerrados"}</button>
          ))}
        </div>
      </header>

      {!lista.length && <Vacio>{ver === "abierto" ? "No hay pendientes abiertos." : "No hay pendientes cerrados."}</Vacio>}
      <div className="grid gap-2.5 xl:grid-cols-2">
        <AnimatePresence initial={false}>
          {lista.slice(0, 120).map((p) => (
            <motion.div layout key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} className="vidrio p-4">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-white/50">
                <TipoChip tipo={p.tipo} />
                <span>{p.fecha.replace("T", " ")}</span>
                {p.cotizacion && <span>· cot. {p.cotizacion}</span>}
              </div>
              <div className="font-semibold">{p.cliente || p.asunto}{p.obra && <span className="font-normal text-white/55"> · {p.obra}</span>}</div>
              <div className="my-1.5 flex flex-wrap gap-1">
                {p.falta.map((f) => <span key={f} className="chip bg-amber-300/15 text-amber-100">{FALTA[f] || f}</span>)}
                {p.fechaPropuesta && <span className="chip bg-white/10 text-white/75">propuesto: {p.fechaPropuesta}</span>}
              </div>
              <p className="line-clamp-3 text-[13px] leading-relaxed text-white/70">{p.resumen}</p>
              {p.estado === "cerrado" && <p className="mt-2 text-xs text-emerald-200/80">Cerrado: {p.cierre}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {edita && p.estado === "abierto" && <button className="boton-primario" onClick={() => setAgendar(p)}><CalendarPlus size={15} />Agendar</button>}
                {edita && p.estado === "abierto" && <button className="boton" onClick={() => setCerrar(p)}><CheckCheck size={15} />Cerrar</button>}
                {edita && p.estado === "cerrado" && <button className="boton" onClick={() => cambiar(p.id, { estado: "abierto", cierre: "" })}>Reabrir</button>}
                {p.uid && <button className="boton" onClick={() => setCorreo(p.uid)}><Mail size={15} />Ver correo</button>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <FormCamion abierto={!!agendar} cerrar={() => setAgendar(null)} titulo="Agendar pendiente" otros={camiones}
        tiposPermitidos={ROLES[rol].edita.length ? ROLES[rol].edita : ["Despacho"]}
        inicial={agendar ? { tipo: agendar.tipo, cliente: agendar.cliente, obra: agendar.obra, cotizacion: agendar.cotizacion, fecha: fechaDe(agendar.fechaPropuesta), hora: horaDe(agendar.fechaPropuesta) } : undefined}
        guardar={async (c: Partial<Camion>) => {
          const nuevo = await crear(c);
          if (nuevo && agendar) await cambiar(agendar.id, { estado: "cerrado", cierre: `agendado para el ${nuevo.fecha}${nuevo.hora ? " a las " + nuevo.hora : ""}` });
          setAgendar(null);
        }} />
      <Modal abierto={!!cerrar} cerrar={() => setCerrar(null)} titulo="Cerrar pendiente">
        <p className="mb-3 text-sm text-white/65">¿Por qué se cierra sin agendarlo aquí?</p>
        <div className="grid gap-2">
          {MOTIVOS.map((m) => <button key={m} className="boton justify-start" onClick={async () => { if (cerrar) await cambiar(cerrar.id, { estado: "cerrado", cierre: m }); setCerrar(null); }}>{m}</button>)}
        </div>
      </Modal>
      <ModalCorreo uid={correo} cerrar={() => setCorreo(null)} />
    </div>
  );
}

function fechaDe(texto: string) {
  const m = texto.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (!m) return "";
  const a = m[3].length === 2 ? "20" + m[3] : m[3];
  return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}
function horaDe(texto: string) {
  const m = texto.match(/(\d{1,2})[:.](\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}
