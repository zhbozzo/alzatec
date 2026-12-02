"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { BarChart3, CalendarCheck2, Inbox, LayoutGrid, UserRound } from "lucide-react";
import { useSesion } from "./Sesion";
import { usePendientes } from "./datos";
import { ROLES, type Rol } from "@/lib/tipos";

const ITEMS = [
  { href: "/pizarra", nombre: "Pizarra", icono: LayoutGrid },
  { href: "/hoy", nombre: "Hoy", icono: CalendarCheck2 },
  { href: "/pendientes", nombre: "Pendientes", icono: Inbox },
  { href: "/reportes", nombre: "Reportes", icono: BarChart3 },
];

export default function Menu() {
  const ruta = usePathname();
  const { rol, cambiarRol } = useSesion();
  const { pendientes } = usePendientes();
  const tipo = ROLES[rol].tipo;
  const abiertos = pendientes.filter((p) => p.estado === "abierto" && (tipo === "Todos" || p.tipo === tipo)).length;
  return (
    <>
      <aside className="vidrio fixed left-4 top-4 bottom-4 z-30 hidden w-60 flex-col p-4 lg:flex">
        <div className="mb-8 flex items-center gap-3 px-1">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#ff5a62] to-[#a5151f] text-lg font-black shadow-[0_6px_18px_rgba(224,50,60,.4)]">A</div>
          <div>
            <div className="text-sm font-bold tracking-wide">ALZATEC</div>
            <div className="text-xs text-white/50">Agenda de camiones</div>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {ITEMS.map(({ href, nombre, icono: Icono }) => {
            const activo = ruta.startsWith(href);
            return (
              <Link key={href} href={href} className="relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/70 transition hover:text-white">
                {activo && <motion.span layoutId="activo" className="absolute inset-0 rounded-xl border border-white/15 bg-white/[0.1]" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                <Icono size={18} className="relative" />
                <span className={`relative ${activo ? "font-semibold text-white" : ""}`}>{nombre}</span>
                {href === "/pendientes" && abiertos > 0 && (
                  <span className="relative ml-auto rounded-full bg-marca px-2 py-0.5 text-[11px] font-bold text-white">{abiertos}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <label className="etiqueta flex items-center gap-1.5"><UserRound size={12} /> Ver como (demo)</label>
          <select className="campo" value={rol} onChange={(e) => { cambiarRol(e.target.value as Rol); location.href = ROLES[e.target.value as Rol].inicio; }}>
            {(Object.keys(ROLES) as Rol[]).map((r) => <option key={r} value={r}>{ROLES[r].quien} · {ROLES[r].nombre}</option>)}
          </select>
        </div>
      </aside>
      <nav className="vidrio fixed inset-x-3 bottom-3 z-30 flex justify-around p-1.5 lg:hidden">
        {ITEMS.map(({ href, nombre, icono: Icono }) => {
          const activo = ruta.startsWith(href);
          return (
            <Link key={href} href={href} className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] ${activo ? "bg-white/[0.12] text-white" : "text-white/60"}`}>
              <Icono size={19} />
              {nombre}
              {href === "/pendientes" && abiertos > 0 && <span className="absolute right-3 top-0.5 h-2 w-2 rounded-full bg-marca" />}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
