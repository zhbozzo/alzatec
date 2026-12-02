"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

export type Opcion<T extends string | number> = { valor: T; nombre: string; detalle?: string; icono?: React.ReactNode };

type Props<T extends string | number> = {
  valor: T;
  opciones: Opcion<T>[];
  cambiar: (v: T) => void;
  etiqueta: string; // para lectores de pantalla
  className?: string;
  compacto?: boolean;
  placeholder?: string;
  /** Si se da, reemplaza el botón (p. ej. la persona en la barra de arriba). */
  disparador?: (abierto: boolean) => React.ReactNode;
  anchoMenu?: number;
};

/** Menú desplegable de vidrio (en vez del nativo del navegador). Se abre sobre todo, también dentro de ventanas. */
export default function Selector<T extends string | number>({ valor, opciones, cambiar, etiqueta, className = "", compacto, placeholder = "Elegir…", disparador, anchoMenu }: Props<T>) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [lugar, setLugar] = useState<{ top: number; left: number; width: number; arriba: boolean } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const elegida = opciones.find((o) => o.valor === valor);

  const ubicar = useCallback(() => {
    const r = boton.current?.getBoundingClientRect();
    if (!r) return;
    const ancho = Math.max(anchoMenu || 0, r.width);
    const alto = Math.min(opciones.length * (opciones.some((o) => o.detalle) ? 58 : 40) + 12, 360);
    const arriba = r.bottom + alto + 8 > window.innerHeight && r.top > alto + 8;
    const left = Math.min(Math.max(8, r.right - ancho > 8 && anchoMenu ? r.right - ancho : r.left), window.innerWidth - ancho - 8);
    setLugar({ top: arriba ? r.top - alto - 6 : r.bottom + 6, left, width: ancho, arriba });
  }, [anchoMenu, opciones.length]);

  useLayoutEffect(() => { if (abierto) ubicar(); }, [abierto, ubicar]);
  useEffect(() => {
    if (!abierto) return;
    setActivo(Math.max(0, opciones.findIndex((o) => o.valor === valor)));
    const fuera = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !boton.current?.contains(e.target as Node)) setAbierto(false);
    };
    const cerrar = (e: Event) => { if (!menu.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    window.addEventListener("resize", cerrar);
    window.addEventListener("scroll", cerrar, true);
    return () => {
      document.removeEventListener("mousedown", fuera);
      window.removeEventListener("resize", cerrar);
      window.removeEventListener("scroll", cerrar, true);
    };
  }, [abierto, opciones, valor]);

  function elegir(o: Opcion<T>) {
    cambiar(o.valor);
    setAbierto(false);
    boton.current?.focus();
  }
  function teclas(e: React.KeyboardEvent) {
    if (!abierto && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); setAbierto(true); return; }
    if (!abierto) return;
    if (e.key === "Escape") { e.preventDefault(); setAbierto(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActivo((i) => Math.min(opciones.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (opciones[activo]) elegir(opciones[activo]); }
    else if (e.key === "Tab") setAbierto(false);
  }

  return (
    <>
      <button ref={boton} type="button" aria-haspopup="listbox" aria-expanded={abierto} aria-label={etiqueta}
        onClick={() => setAbierto((a) => !a)} onKeyDown={teclas}
        className={disparador ? className : `campo flex items-center gap-2 text-left ${compacto ? "!h-9 !px-2.5 text-[13px]" : ""} ${abierto ? "!border-[rgb(var(--acento)/.55)] shadow-[0_0_0_4px_rgb(var(--acento)/.12)]" : ""} ${className}`}>
        {disparador ? disparador(abierto) : (
          <>
            {elegida?.icono}
            <span className={`min-w-0 flex-1 truncate ${elegida ? "" : "text-tinta/35"}`}>{elegida?.nombre ?? placeholder}</span>
            <ChevronDown size={15} className={`shrink-0 text-tinta/40 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
          </>
        )}
      </button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {abierto && lugar && (
            <motion.div ref={menu} role="listbox" aria-label={etiqueta}
              initial={{ opacity: 0, y: lugar.arriba ? 6 : -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: lugar.arriba ? 4 : -4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              style={{ position: "fixed", top: lugar.top, left: lugar.left, width: lugar.width, transformOrigin: lugar.arriba ? "bottom" : "top" }}
              className="menu-vidrio z-[70] max-h-[360px] overflow-y-auto p-1.5">
              {opciones.map((o, i) => {
                const sel = o.valor === valor;
                return (
                  <button key={String(o.valor)} type="button" role="option" aria-selected={sel}
                    onMouseEnter={() => setActivo(i)} onClick={() => elegir(o)}
                    className={`flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[14px] transition-colors ${i === activo ? "bg-capa/[0.07]" : ""} ${sel ? "font-semibold" : ""}`}>
                    <span className="grid w-4 shrink-0 place-items-center text-[rgb(var(--acento))]">{sel && <Check size={15} strokeWidth={2.6} />}</span>
                    {o.icono}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.nombre}</span>
                      {o.detalle && <span className="block text-[12px] font-normal leading-snug text-tinta/50">{o.detalle}</span>}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/** Casilla de vidrio (en vez del checkbox nativo). */
export function Casilla({ marcada, cambiar, children, detalle }: { marcada: boolean; cambiar: (v: boolean) => void; children: React.ReactNode; detalle?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={marcada} onClick={() => cambiar(!marcada)}
      className="group flex items-start gap-2.5 rounded-[10px] text-left text-[14px] text-tinta/80">
      <span className={`mt-px grid h-[20px] w-[20px] shrink-0 place-items-center rounded-[7px] border transition-all duration-200 ${marcada
        ? "border-transparent bg-gradient-to-b from-[#4E98FF] to-[#2474EA] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_4px_10px_-4px_rgba(36,116,234,.8)]"
        : "border-[var(--g-borde)] bg-capa/[0.045] group-hover:border-[rgb(var(--acento)/.45)]"}`}>
        <AnimatePresence>{marcada && <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}><Check size={13} strokeWidth={3} /></motion.span>}</AnimatePresence>
      </span>
      <span>
        <span className="block font-medium">{children}</span>
        {detalle && <span className="block text-[12.5px] text-tinta/50">{detalle}</span>}
      </span>
    </button>
  );
}
