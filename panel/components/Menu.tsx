"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { BarChart3, CalendarCheck2, ChevronDown, Inbox, LayoutGrid, LogOut, Monitor, Moon, Sun, Users } from "lucide-react";
import Selector from "./Selector";
import { useSesion } from "./Sesion";
import { usePendientes } from "./datos";
import { ROLES, type Rol } from "@/lib/tipos";
import { agrupar } from "@/lib/grupos";

const ITEMS = [
  { href: "/pizarra", nombre: "Pizarra", icono: LayoutGrid },
  { href: "/hoy", nombre: "Hoy", icono: CalendarCheck2 },
  { href: "/pendientes", nombre: "Pendientes", icono: Inbox },
  { href: "/reportes", nombre: "Reportes", icono: BarChart3 },
];
const TEMAS = [{ v: "", icono: Monitor, nombre: "Como el equipo" }, { v: "light", icono: Sun, nombre: "Claro" }, { v: "dark", icono: Moon, nombre: "Oscuro" }];

/** Barra de arriba de vidrio (como la del panel de Duemint): marca, vistas, tema y quién eres. Abajo en el celular. */
export default function Menu() {
  const ruta = usePathname();
  const { rol, quien, admin, superadmin, cambiarRol, salir } = useSesion();
  const items = superadmin ? [...ITEMS, { href: "/equipo", nombre: "Equipo", icono: Users }] : ITEMS;
  const { pendientes } = usePendientes();
  const [tema, setTema] = useState("");
  useEffect(() => { try { setTema(localStorage.getItem("tema") || ""); } catch {} }, []);
  function cambiarTema() {
    const sig = TEMAS[(TEMAS.findIndex((t) => t.v === tema) + 1) % TEMAS.length].v;
    setTema(sig);
    try { if (sig) localStorage.setItem("tema", sig); else localStorage.removeItem("tema"); } catch {}
    if (sig) document.documentElement.dataset.theme = sig; else delete document.documentElement.dataset.theme;
  }
  const tipo = ROLES[rol].tipo;
  const abiertos = agrupar(pendientes.filter((p) => p.estado === "abierto" && (tipo === "Todos" || p.tipo === tipo))).length;
  const yo = ROLES[rol];
  const Tema = TEMAS.find((t) => t.v === tema) || TEMAS[0];

  return (
    <>
      <header className="barra-sup sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-4 px-4 sm:px-6">
          <Link href="/pizarra" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-gradient-to-b from-[#f2545d] to-[#c4242e] text-[15px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_6px_14px_-6px_rgba(226,52,62,.7)]">A</span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-[16px] font-bold tracking-[-0.01em]">Alzatec</span>
              <span className="block text-[12px] font-medium text-tinta/50">Agenda de camiones</span>
            </span>
          </Link>
          <nav className="segmento mx-auto hidden md:flex" aria-label="Vistas">
            {items.map(({ href, nombre, icono: Icono }) => {
              const activo = ruta.startsWith(href);
              return (
                <Link key={href} href={href} data-activo={activo} aria-current={activo ? "page" : undefined}
                  className={`relative z-10 flex items-center gap-2 rounded-[12px] px-3.5 py-1.5 font-semibold transition-colors ${activo ? "text-[var(--g-pill-ink)]" : "text-tinta/55 hover:text-tinta/85"}`}>
                  {activo && <motion.span layoutId="modo" transition={{ type: "spring", stiffness: 480, damping: 38 }} className="pastilla absolute inset-0 -z-10 rounded-[12px]" />}
                  <Icono size={16} strokeWidth={2} />
                  {nombre}
                  {href === "/pendientes" && abiertos > 0 && (
                    <span className="cifra rounded-full bg-marca px-1.5 py-px text-[11px] font-bold text-white shadow-[0_2px_6px_-2px_rgba(226,52,62,.7)]">{abiertos}</span>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <button onClick={cambiarTema} className="boton !h-10 !w-10 !px-0" title={`Tema: ${Tema.nombre}`} aria-label={`Tema: ${Tema.nombre}`}><Tema.icono size={17} /></button>
            {(() => {
              const persona = (abierto: boolean) => (
                <>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-b from-[#4E98FF] to-[#2474EA] text-[12px] font-bold text-white">{quien.slice(0, 1).toUpperCase()}</span>
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block text-[13.5px]">{quien}</span>
                    <span className="block text-[11px] font-medium text-tinta/45">{admin ? `viendo como ${yo.nombre}` : yo.nombre}</span>
                  </span>
                  {admin && <ChevronDown size={14} className={`text-tinta/40 transition-transform ${abierto ? "rotate-180" : ""}`} />}
                </>
              );
              return admin ? (
                <Selector etiqueta="Ver el panel como" valor={rol} anchoMenu={250} className="boton !h-10 !pl-1.5 !pr-2.5" disparador={persona}
                  opciones={(Object.keys(ROLES) as Rol[]).map((r) => ({ valor: r, nombre: ROLES[r].nombre, detalle: r === "admin" ? "Todo" : `Ver como ${ROLES[r].nombre.toLowerCase()}` }))}
                  cambiar={(r) => { cambiarRol(r); location.href = ROLES[r].inicio; }} />
              ) : (
                <div className="boton !h-10 !pl-1.5 !pr-2.5">{persona(false)}</div>
              );
            })()}
            <button onClick={salir} className="boton !h-10 !w-10 !px-0" title="Salir" aria-label="Salir"><LogOut size={16} /></button>
          </div>
        </div>
      </header>
      <nav className="vidrio-fuerte fixed inset-x-3 bottom-3 z-30 flex justify-around p-1 md:hidden">
        {items.map(({ href, nombre, icono: Icono }) => {
          const activo = ruta.startsWith(href);
          return (
            <Link key={href} href={href} className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-[14px] py-1.5 text-[11px] font-semibold ${activo ? "pastilla text-[var(--g-pill-ink)]" : "text-tinta/50"}`}>
              <Icono size={19} strokeWidth={2} />
              {nombre}
              {href === "/pendientes" && abiertos > 0 && <span className="absolute right-[28%] top-1 h-1.5 w-1.5 rounded-full bg-marca" />}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
