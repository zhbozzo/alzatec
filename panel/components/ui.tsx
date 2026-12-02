"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { Estado, Tipo } from "@/lib/tipos";
import { FAMILIAS } from "@/lib/tipos";

export const ESTILO: Record<Estado, { tarjeta: string; punto: string; texto: string }> = {
  Agendado: { tarjeta: "bg-white/[0.07] border-white/[0.14]", punto: "bg-white/60", texto: "" },
  "Llegó": { tarjeta: "bg-emerald-400/[0.16] border-emerald-300/40", punto: "bg-emerald-400", texto: "" },
  "No llegó": { tarjeta: "bg-rose-500/[0.18] border-rose-400/45", punto: "bg-rose-400", texto: "" },
  Revisar: { tarjeta: "bg-amber-300/[0.16] border-amber-300/45", punto: "bg-amber-300", texto: "" },
  Reagendado: { tarjeta: "bg-orange-400/[0.08] border-orange-300/25 opacity-60", punto: "bg-orange-400", texto: "line-through" },
  Anulado: { tarjeta: "bg-slate-400/[0.06] border-white/10 opacity-45", punto: "bg-slate-400", texto: "line-through" },
};

export const ACENTO: Record<Tipo, string> = { Despacho: "bg-despacho", "Devolución": "bg-devolucion" };

export function EstadoChip({ estado }: { estado: Estado }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-xs text-white/85">
      <span className={`h-2 w-2 rounded-full ${ESTILO[estado].punto}`} />
      {estado}
    </span>
  );
}

export function TipoChip({ tipo }: { tipo: Tipo }) {
  return (
    <span className={`chip ${tipo === "Despacho" ? "bg-despacho/20 text-despacho-suave" : "bg-devolucion/20 text-devolucion-suave"}`}>
      {tipo === "Despacho" ? "Despacho" : "Devolución"}
    </span>
  );
}

export function FamiliaChip({ familia }: { familia: string }) {
  if (!familia) return null;
  return <span title={FAMILIAS[familia] || familia} className="chip border border-white/15 bg-white/[0.04] text-white/70">{familia}</span>;
}
export function VendedorChip({ codigo }: { codigo: string }) {
  if (!codigo) return null;
  return <span className="chip bg-white/[0.1] text-white/75">{codigo}</span>;
}

export const toneladas = (t: number | null | undefined) =>
  t === null || t === undefined ? "" : `${t.toLocaleString("es-CL", { maximumFractionDigits: 1 })} t`;

export function Modal({ abierto, cerrar, titulo, children, ancho = "max-w-xl" }: {
  abierto: boolean; cerrar: () => void; titulo: string; children: React.ReactNode; ancho?: string;
}) {
  return (
    <AnimatePresence>
      {abierto && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={cerrar}>
          <motion.div className={`vidrio-fuerte max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-2xl ${ancho}`}
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }} onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-lg font-semibold">{titulo}</h2>
              <button onClick={cerrar} className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Cerrar"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <div className="vidrio p-10 text-center text-sm text-white/55">{children}</div>;
}
