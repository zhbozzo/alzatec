"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { ROLES, type Rol, type Tipo } from "@/lib/tipos";

type Ctx = { rol: Rol; quien: string; cambiarRol: (r: Rol) => void; puedeEditar: (t: Tipo) => boolean };
const Sesion = createContext<Ctx | null>(null);

export function ProveedorSesion({ rolInicial, children }: { rolInicial: Rol; children: React.ReactNode }) {
  const [rol, setRol] = useState<Rol>(rolInicial);
  const cambiarRol = useCallback((r: Rol) => {
    document.cookie = `rol=${r}; path=/; max-age=31536000; samesite=lax`;
    setRol(r);
  }, []);
  const puedeEditar = useCallback((t: Tipo) => ROLES[rol].edita.includes(t), [rol]);
  return <Sesion.Provider value={{ rol, quien: ROLES[rol].quien, cambiarRol, puedeEditar }}>{children}</Sesion.Provider>;
}

export function useSesion() {
  const s = useContext(Sesion);
  if (!s) throw new Error("useSesion fuera de ProveedorSesion");
  return s;
}
