"use client";
import { useVendedores } from "./datos";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock3, Mail, Pencil, Undo2, X, XCircle, AlertTriangle, Ban, Send } from "lucide-react";
import ConfirmarCliente from "./ConfirmarCliente";
import { ComercialChip, EstadoChip, FamiliaChip, TipoChip, VendedorChip, deComercial, porValidar, toneladas } from "./ui";
import { useSesion } from "./Sesion";
import { corto } from "@/lib/fechas";
import { FAMILIAS, type Camion, type Estado } from "@/lib/tipos";

type Props = {
  camion: Camion | null;
  cerrar: () => void;
  cambiar: (id: string, cambios: Partial<Camion>) => Promise<void>;
  editar: (c: Camion) => void;
  verCorreo: (uid: string) => void;
};

const ACCIONES: { estado: Estado; nombre: string; icono: typeof Check; clase: string }[] = [
  { estado: "Llegó", nombre: "Llegó", icono: Check, clase: "!border-emerald-300/50 !bg-emerald-400/20 hover:!bg-emerald-400/30" },
  { estado: "No llegó", nombre: "No llegó", icono: XCircle, clase: "!border-rose-300/50 !bg-rose-500/20 hover:!bg-rose-500/30" },
  { estado: "Revisar", nombre: "Revisar", icono: AlertTriangle, clase: "" },
  { estado: "Anulado", nombre: "Anular", icono: Ban, clase: "" },
];

export default function Cajon({ camion, cerrar, cambiar, editar, verCorreo }: Props) {
  const VENDEDORES = useVendedores();
  const { puedeEditar, puede, correo } = useSesion();
  const [nota, setNota] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  useEffect(() => setNota(camion?.nota || ""), [camion?.id, camion?.nota]);
  const agenda = camion ? puedeEditar(camion.tipo) : false; // quien agenda ese tipo: todo, y confirma al cliente
  // el comercial puede cambiar o anular lo que él mismo anotó
  const suyo = !!camion && deComercial(camion) && !!camion.creadoPor && camion.creadoPor === correo && puede("comercial");
  const edita = agenda || suyo;
  const marca = agenda || puede("marcar") || suyo; // quien solo marca: llegó, no llegó y nota de bodega

  async function marcar(estado: Estado) {
    if (!camion) return;
    if (estado === "No llegó" && !confirm(`Se avisará a pendientes para reagendar, con copia a quien agenda ${camion.tipo === "Despacho" ? "los despachos" : "las devoluciones"}. ¿Marcar que no llegó?`)) return;
    await cambiar(camion.id, { estado, ...(nota !== camion.nota ? { nota } : {}) });
  }

  return (
    <AnimatePresence>
      {camion && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={cerrar} />
          <motion.aside className="vidrio-fuerte fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-b-none p-5 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-4 sm:max-h-none sm:w-[420px] sm:rounded-2xl"
            initial={{ x: 40, y: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ type: "spring", stiffness: 360, damping: 34 }}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5"><TipoChip tipo={camion.tipo} /><EstadoChip estado={camion.estado} />{deComercial(camion) && <ComercialChip />}</div>
                <h2 className="text-xl font-semibold leading-tight">{camion.cliente || "Sin cliente"}</h2>
                <div className="text-sm text-tinta/60">{camion.obra}</div>
              </div>
              <button onClick={cerrar} className="rounded-lg p-1 text-tinta/60 hover:bg-capa/10" aria-label="Cerrar"><X size={18} /></button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
              <Dato titulo="Fecha" valor={corto(camion.fecha)} />
              <Dato titulo="Hora" valor={camion.hora || camion.horaTexto || "sin hora"} icono={<Clock3 size={13} />} />
              <Dato titulo="Cotización" valor={camion.cotizacion} />
              <Dato titulo="OC / EEPP" valor={camion.oc} />
              <Dato titulo="Vendedor" valor={camion.vendedor ? `${camion.vendedor}${VENDEDORES[camion.vendedor] && VENDEDORES[camion.vendedor] !== camion.vendedor ? " · " + VENDEDORES[camion.vendedor] : ""}` : ""} />
              <Dato titulo="Familia" valor={FAMILIAS[camion.familia] || camion.familia} />
              <Dato titulo="Toneladas" valor={toneladas(camion.toneladas)} />
              <Dato titulo="Camión" valor={camion.camion} />
            </div>

            {deComercial(camion) && (
              <div className="mb-4 rounded-xl border border-violet-400/40 bg-violet-400/[0.1] p-3 text-[13px] leading-relaxed text-tinta/75">
                Lo anotó un comercial{camion.historial[0]?.quien ? ` (${camion.historial[0].quien})` : ""}.{" "}
                {porValidar(camion) ? "Falta que lo valide quien agenda." : "Ya está validado."}
                {agenda && porValidar(camion) && !["Anulado", "Reagendado"].includes(camion.estado) && (
                  <button className="boton-primario mt-2.5 w-full" onClick={() => cambiar(camion.id, { validado: true })}><Check size={15} />Validar: queda agendado</button>
                )}
              </div>
            )}
            {camion.resumen && <p className="mb-4 rounded-xl border border-capa/10 bg-capa/[0.04] p-3 text-[13px] leading-relaxed text-tinta/75">{camion.resumen}</p>}

            <label className="etiqueta">Nota de bodega</label>
            <textarea className="campo mb-3 min-h-[64px]" disabled={!marca} value={nota} placeholder="Ej.: llegó con 20 min de atraso"
              onChange={(e) => setNota(e.target.value)} onBlur={() => marca && nota !== camion.nota && cambiar(camion.id, { nota })} />

            {marca ? (
              <div className="mb-4 grid grid-cols-2 gap-2">
                {ACCIONES.filter((a) => agenda || (suyo ? a.estado === "Anulado" : a.estado === "Llegó" || a.estado === "No llegó")).map(({ estado, nombre, icono: Icono, clase }) => (
                  <button key={estado} onClick={() => marcar(estado)} className={`boton ${clase} ${camion.estado === estado ? "ring-2 ring-capa/40" : ""}`}><Icono size={16} />{nombre}</button>
                ))}
                {camion.estado !== "Agendado" && <button onClick={() => marcar("Agendado")} className="boton col-span-2"><Undo2 size={16} />Volver a Agendado</button>}
              </div>
            ) : <p className="mb-4 text-xs text-tinta/45">Solo lectura: no tienes permiso para cambiar este camión.</p>}

            <div className="mb-5 grid grid-cols-2 gap-2">
              {edita && <button className="boton" onClick={() => editar(camion)}><Pencil size={15} />Editar datos</button>}
              {camion.uid && <button className="boton" onClick={() => verCorreo(camion.uid)}><Mail size={15} />Ver correo</button>}
              {agenda && camion.fecha && !["Anulado", "Reagendado"].includes(camion.estado) && (
                <button className="boton col-span-2 !border-acento/40 !text-acento" onClick={() => setConfirmar(true)}><Send size={15} />Enviar confirmación por correo</button>
              )}
            </div>

            {camion.historial.length > 0 && (
              <div>
                <div className="etiqueta">Historial</div>
                <ol className="space-y-2 border-l border-capa/10 pl-3">
                  {[...camion.historial].reverse().map((h, i) => (
                    <li key={i} className="text-[13px] text-tinta/70"><span className="text-tinta/40">{h.t}</span> {h.quien !== "agente" && <b className="text-tinta/85">{h.quien}:</b>} {h.texto}</li>
                  ))}
                </ol>
              </div>
            )}
          </motion.aside>
          <ConfirmarCliente camion={confirmar ? camion : null} cerrar={() => setConfirmar(false)} />
        </>
      )}
    </AnimatePresence>
  );
}

function Dato({ titulo, valor, icono }: { titulo: string; valor: string; icono?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-capa/[0.08] bg-capa/[0.04] px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-tinta/40">{titulo}</div>
      <div className="flex items-center gap-1 truncate text-tinta/90">{icono}{valor || <span className="text-tinta/30">—</span>}</div>
    </div>
  );
}
