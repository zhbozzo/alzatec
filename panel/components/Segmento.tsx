"use client";
import { motion } from "framer-motion";
import { useId } from "react";

/** Selector de opciones: riel de vidrio con una pastilla blanca levantada que se desliza a la opción elegida. */
export default function Segmento<T extends string>({ opciones, valor, cambiar }: {
  opciones: { valor: T; nombre: string }[]; valor: T; cambiar: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="segmento">
      {opciones.map((o) => (
        <button key={o.valor} data-activo={valor === o.valor} onClick={() => cambiar(o.valor)}>
          {valor === o.valor && (
            <motion.span layoutId={`seg-${id}`} transition={{ type: "spring", stiffness: 480, damping: 38 }} className="pastilla absolute inset-0 -z-10 rounded-[12px]" />
          )}
          {o.nombre}
        </button>
      ))}
    </div>
  );
}

export const TIPOS_OPCIONES = [
  { valor: "Despacho" as const, nombre: "Despachos" },
  { valor: "Devolución" as const, nombre: "Devoluciones" },
  { valor: "Todos" as const, nombre: "Todos" },
];
