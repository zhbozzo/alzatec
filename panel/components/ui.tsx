"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { Estado, Tipo } from "@/lib/tipos";
import { FAMILIAS } from "@/lib/tipos";

export const ESTILO: Record<Estado, { tarjeta: string; punto: string; texto: string }> = {
  Agendado: { tarjeta: "bg-[var(--g-sup)] border-[var(--g-borde)]", punto: "bg-tinta/40", texto: "" },
  "Llegó": { tarjeta: "bg-ok/[0.12] border-ok/30", punto: "bg-ok shadow-[0_0_8px_rgb(var(--ok)/.7)]", texto: "" },
  "No llegó": { tarjeta: "bg-malo/[0.11] border-malo/30", punto: "bg-malo shadow-[0_0_8px_rgb(var(--malo)/.7)]", texto: "" },
  Revisar: { tarjeta: "bg-aviso/[0.12] border-aviso/35", punto: "bg-aviso shadow-[0_0_8px_rgb(var(--aviso)/.6)]", texto: "" },
  Reagendado: { tarjeta: "bg-[var(--g-sup2)] border-[var(--g-borde)] opacity-55", punto: "bg-orange-400", texto: "line-through decoration-tinta/40" },
  Anulado: { tarjeta: "bg-[var(--g-sup2)] border-[var(--g-borde)] opacity-45", punto: "bg-slate-400", texto: "line-through decoration-tinta/40" },
};

export const ACENTO: Record<Tipo, string> = { Despacho: "bg-despacho", "Devolución": "bg-devolucion" };

export function EstadoChip({ estado }: { estado: Estado }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-capa/[0.08] bg-capa/[0.04] px-2 py-[3px] text-[11.5px] font-medium text-tinta/80">
      <span className={`h-2 w-2 rounded-full ${ESTILO[estado].punto}`} />
      {estado}
    </span>
  );
}

export function TipoChip({ tipo }: { tipo: Tipo }) {
  return (
    <span className={`chip ${tipo === "Despacho" ? "bg-despacho/[0.14] text-despacho-tinta" : "bg-devolucion/[0.14] text-devolucion-tinta"}`}>
      {tipo === "Despacho" ? "Despacho" : "Devolución"}
    </span>
  );
}

export function FamiliaChip({ familia }: { familia: string }) {
  if (!familia) return null;
  return <span title={FAMILIAS[familia] || familia} className="chip border border-capa/[0.1] font-mono text-tinta/55">{familia}</span>;
}
export function VendedorChip({ codigo }: { codigo: string }) {
  if (!codigo) return null;
  return <span className="chip bg-capa/[0.06] font-mono text-tinta/60">{codigo}</span>;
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
              <button onClick={cerrar} className="rounded-lg p-1 text-tinta/60 hover:bg-capa/10 hover:text-tinta" aria-label="Cerrar"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <div className="vidrio p-12 text-center text-[13px] text-tinta/45">{children}</div>;
}

/** Mientras carga: bloques grises con un brillo que pasa (en vez de "no hay nada"). */
export function Esqueleto({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`esqueleto block ${className}`} />;
}
export function TarjetasCargando({ n = 4, alto = "h-[92px]", columnas = "xl:grid-cols-2" }: { n?: number; alto?: string; columnas?: string }) {
  return (
    <div className={`grid gap-2.5 ${columnas}`} role="status" aria-label="Cargando">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`vidrio flex flex-col justify-center gap-2.5 p-4 ${alto}`} style={{ opacity: 1 - i * 0.12 }}>
          <Esqueleto className="h-3 w-24" />
          <Esqueleto className="h-4 w-2/3" />
          <Esqueleto className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/** Lo anotó un comercial en el panel (y no llegó todavía el correo del cliente que lo confirme). */
export const deComercial = (c: { origen?: string }) => c.origen === "comercial";
/** Anotado por un comercial y sin validar por quien agenda: va de otro color (violeta). */
export const porValidar = (c: { origen?: string; validado?: boolean }) => c.origen === "comercial" && !c.validado;
export const ESTILO_COMERCIAL = "!border-violet-400/60 !bg-violet-400/[0.13] dark:!bg-violet-400/[0.16]";
export function ComercialChip() {
  return <span className="chip bg-violet-500/[0.16] text-violet-700 dark:text-violet-300">comercial</span>;
}
