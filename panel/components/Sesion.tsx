"use client";
import { createContext, useCallback, useContext, useMemo } from "react";
import { puede as puedeAcceso, tipoInicial, tiposQueAgrega, tiposQueEdita, type Acceso, type Permiso } from "@/lib/permisos";
import type { Tipo } from "@/lib/tipos";

export type Persona = { correo: string; nombre: string; cargo: string };

type Ctx = {
  quien: string; correo: string; acceso: Acceso; superadmin: boolean;
  viendoComo: { correo: string; nombre: string } | null;
  personas: Persona[];        // solo para superadmins ("ver como")
  solicitudes: number;        // solicitudes de acceso sin responder (superadmins)
  puede: (p: Permiso) => boolean;
  puedeEditar: (t: Tipo) => boolean;
  tiposEdita: Tipo[];
  tiposAgrega: Tipo[];        // lo que agenda, o (comercial) despachos y devoluciones que salen de otro color
  tipoInicial: Tipo | "Todos";
  verComo: (correo: string | null) => void;
  salir: () => void;
};
const Sesion = createContext<Ctx | null>(null);

export function ProveedorSesion({ nombre, correo, acceso, superadmin, viendoComo, personas, solicitudes, children }: {
  nombre: string; correo: string; acceso: Acceso; superadmin: boolean; viendoComo: Ctx["viendoComo"]; personas: Persona[]; solicitudes: number;
  children: React.ReactNode;
}) {
  const verComo = useCallback((c: string | null) => {
    document.cookie = c ? `como=${encodeURIComponent(c)}; path=/; max-age=86400; samesite=lax` : "como=; path=/; max-age=0";
    location.href = "/";
  }, []);
  const salir = useCallback(async () => { await fetch("/api/salir", { method: "POST" }); location.href = "/entrar"; }, []);
  const valor = useMemo<Ctx>(() => {
    const edita = tiposQueEdita(acceso);
    return {
      quien: nombre, correo, acceso, superadmin, viendoComo, personas, solicitudes,
      puede: (p) => puedeAcceso(acceso, p),
      puedeEditar: (t) => edita.includes(t),
      tiposEdita: edita, tiposAgrega: tiposQueAgrega(acceso), tipoInicial: tipoInicial(acceso), verComo, salir,
    };
  }, [nombre, correo, acceso, superadmin, viendoComo, personas, solicitudes, verComo, salir]);
  return <Sesion.Provider value={valor}>{children}</Sesion.Provider>;
}

export function useSesion() {
  const s = useContext(Sesion);
  if (!s) throw new Error("useSesion fuera de ProveedorSesion");
  return s;
}
