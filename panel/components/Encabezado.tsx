"use client";
import { motion } from "framer-motion";

/** Título de cada vista, con sus controles a la derecha. */
export default function Encabezado({ titulo, sub, children }: { titulo: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <motion.header initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: "easeOut" }}
      className="flex flex-wrap items-end gap-3 px-1 pb-1 pt-2">
      <div className="mr-auto">
        <h1 className="titulo-pagina">{titulo}</h1>
        {sub && <p className="sub-pagina">{sub}</p>}
      </div>
      {children}
    </motion.header>
  );
}
