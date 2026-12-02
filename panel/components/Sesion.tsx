"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { ROLES, type Rol, type Tipo } from "@/lib/tipos";

type Ctx = { rol: Rol; quien: string; admin: boolean; superadmin: boolean; cambiarRol: (r: Rol) => void; puedeEditar: (t: Tipo) => boolean; salir: () => void };
const Sesion = createContext<Ctx | null>(null);

export function ProveedorSesion({ rolInicial, nombre, admin, superadmin = false, children }: { rolInicial: Rol; nombre: string; admin: boolean; superadmin?: boolean; children: React.ReactNode }) {
  const [rol, setRol] = useState<Rol>(rolInicial);
  const cambiarRol = useCallback((r: Rol) => {
    document.cookie = `rol=${r}; path=/; max-age=31536000; samesite=lax`;
    setRol(r);
  }, []);
  const puedeEditar = useCallback((t: Tipo) => ROLES[rol].edita.includes(t), [rol]);
  const salir = useCallback(async () => { await fetch("/api/salir", { method: "POST" }); location.href = "/entrar"; }, []);
  return <Sesion.Provider value={{ rol, quien: nombre || ROLES[rol].nombre, admin, superadmin, cambiarRol, puedeEditar, salir }}>{children}</Sesion.Provider>;
}

export function useSesion() {
  const s = useContext(Sesion);
  if (!s) throw new Error("useSesion fuera de ProveedorSesion");
  return s;
}
