"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { Estado, Tipo } from "@/lib/tipos";
import { FAMILIAS } from "@/lib/tipos";

export const ESTILO: Record<Estado, { tarjeta: string; punto: string; texto: string }> = {
  Agendado: { tarjeta: "bg-white/[0.04] border-white/[0.08] hover:border-white/[0.16]", punto: "bg-white/50", texto: "" },
  "Llegó": { tarjeta: "bg-emerald-400/[0.09] border-emerald-400/25 hover:border-emerald-300/45", punto: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.8)]", texto: "" },
  "No llegó": { tarjeta: "bg-rose-500/[0.1] border-rose-400/30 hover:border-rose-300/50", punto: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,.8)]", texto: "" },
  Revisar: { tarjeta: "bg-amber-300/[0.08] border-amber-300/30 hover:border-amber-200/50", punto: "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,.7)]", texto: "" },
  Reagendado: { tarjeta: "bg-white/[0.02] border-white/[0.06] opacity-50", punto: "bg-orange-400", texto: "line-through decoration-white/40" },
  Anulado: { tarjeta: "bg-white/[0.02] border-white/[0.05] opacity-40", punto: "bg-slate-400", texto: "line-through decoration-white/40" },
};

export const ACENTO: Record<Tipo, string> = { Despacho: "bg-despacho", "Devolución": "bg-devolucion" };

export function EstadoChip({ estado }: { estado: Estado }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-[3px] text-[11.5px] font-medium text-white/80">
      <span className={`h-2 w-2 rounded-full ${ESTILO[estado].punto}`} />
      {estado}
    </span>
  );
}

export function TipoChip({ tipo }: { tipo: Tipo }) {
  return (
    <span className={`chip ${tipo === "Despacho" ? "bg-despacho/[0.14] text-despacho-suave" : "bg-devolucion/[0.14] text-devolucion-suave"}`}>
      {tipo === "Despacho" ? "Despacho" : "Devolución"}
    </span>
  );
}

export function FamiliaChip({ familia }: { familia: string }) {
  if (!familia) return null;
  return <span title={FAMILIAS[familia] || familia} className="chip border border-white/[0.1] font-mono text-white/55">{familia}</span>;
}
export function VendedorChip({ codigo }: { codigo: string }) {
  if (!codigo) return null;
  return <span className="chip bg-white/[0.06] font-mono text-white/60">{codigo}</span>;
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
  return <div className="vidrio p-12 text-center text-[13px] text-white/45">{children}</div>;
}
