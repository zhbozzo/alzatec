"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { BarChart3, CalendarCheck2, ChevronsUpDown, Inbox, LayoutGrid } from "lucide-react";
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
  const yo = ROLES[rol];
  return (
    <>
      <aside className="vidrio fixed bottom-3 left-3 top-3 z-30 hidden w-[232px] flex-col p-3 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2 pt-2">
          <div className="relative grid h-8 w-8 place-items-center overflow-hidden rounded-[9px] bg-gradient-to-b from-[#f2545d] to-[#b8212b] text-[13px] font-bold shadow-[0_1px_0_rgba(255,255,255,.3)_inset,0_6px_16px_-4px_rgba(226,52,62,.6)]">A</div>
          <div className="leading-tight">
            <div className="text-[13.5px] font-semibold tracking-tight">Alzatec</div>
            <div className="text-[11.5px] text-white/40">Agenda de camiones</div>
          </div>
        </div>
        <div className="px-2 pb-2 text-[10.5px] font-medium uppercase tracking-[0.1em] text-white/30">Agenda</div>
        <nav className="flex flex-col gap-0.5">
          {ITEMS.map(({ href, nombre, icono: Icono }) => {
            const activo = ruta.startsWith(href);
            return (
              <Link key={href} href={href} className={`group relative flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[13.5px] transition-colors ${activo ? "text-white" : "text-white/55 hover:text-white/90"}`}>
                {activo && (
                  <motion.span layoutId="nav" transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    className="absolute inset-0 rounded-[10px] border border-white/[0.07] bg-white/[0.06] shadow-[0_1px_0_rgba(255,255,255,.05)_inset]">
                    <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-marca" />
                  </motion.span>
                )}
                <Icono size={16} strokeWidth={1.8} className="relative" />
                <span className="relative font-medium">{nombre}</span>
                {href === "/pendientes" && abiertos > 0 && (
                  <span className="cifra relative ml-auto rounded-md bg-marca/15 px-1.5 py-0.5 text-[11px] font-semibold text-marca-suave">{abiertos}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto">
          <label className="group relative flex cursor-pointer items-center gap-2.5 rounded-[12px] border border-white/[0.07] bg-white/[0.03] p-2.5 transition hover:bg-white/[0.05]">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-b from-white/20 to-white/5 text-[12px] font-semibold">{yo.quien.slice(0, 1)}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-medium">{yo.quien}</span>
              <span className="block text-[11.5px] text-white/40">{yo.nombre} · demo</span>
            </span>
            <ChevronsUpDown size={14} className="text-white/35" />
            <select aria-label="Ver como" className="absolute inset-0 cursor-pointer opacity-0" value={rol}
              onChange={(e) => { cambiarRol(e.target.value as Rol); location.href = ROLES[e.target.value as Rol].inicio; }}>
              {(Object.keys(ROLES) as Rol[]).map((r) => <option key={r} value={r}>{ROLES[r].quien} · {ROLES[r].nombre}</option>)}
            </select>
          </label>
        </div>
      </aside>
      <nav className="vidrio-fuerte fixed inset-x-3 bottom-3 z-30 flex justify-around p-1 lg:hidden">
        {ITEMS.map(({ href, nombre, icono: Icono }) => {
          const activo = ruta.startsWith(href);
          return (
            <Link key={href} href={href} className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-[12px] py-1.5 text-[10.5px] font-medium ${activo ? "bg-white/[0.08] text-white" : "text-white/45"}`}>
              <Icono size={18} strokeWidth={1.8} />
              {nombre}
              {href === "/pendientes" && abiertos > 0 && <span className="absolute right-[30%] top-1 h-1.5 w-1.5 rounded-full bg-marca" />}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
