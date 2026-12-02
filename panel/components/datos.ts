"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Camion, Pendiente } from "@/lib/tipos";

/** Lee de la API y vuelve a leer cada 30 s (lo que agrega el clasificador aparece solo). */
function useLeer<T>(url: string, inicial: T) {
  const [datos, setDatos] = useState<T>(inicial);
  const [cargando, setCargando] = useState(true);
  const vigente = useRef(url);
  const leer = useCallback(async () => {
    const r = await fetch(url, { cache: "no-store" });
    if (r.ok && vigente.current === url) setDatos(await r.json());
    setCargando(false);
  }, [url]);
  useEffect(() => {
    vigente.current = url;
    setCargando(true);
    leer();
    const t = setInterval(leer, 30000);
    return () => clearInterval(t);
  }, [url, leer]);
  return { datos, setDatos, cargando, leer };
}

export function useCamiones(desde: string, hasta: string) {
  const { datos, setDatos, cargando, leer } = useLeer<Camion[]>(`/api/camiones?desde=${desde}&hasta=${hasta}`, []);
  const cambiar = useCallback(async (id: string, cambios: Partial<Camion>) => {
    setDatos((cs) => cs.map((c) => (c.id === id ? { ...c, ...cambios } : c)));
    const r = await fetch(`/api/camiones/${id}`, { method: "PATCH", body: JSON.stringify(cambios) });
    if (r.ok) { const c = await r.json(); setDatos((cs) => cs.map((x) => (x.id === id ? c : x))); }
    else { leer(); alert((await r.json()).error || "No se pudo guardar"); }
  }, [setDatos, leer]);
  const crear = useCallback(async (nuevo: Partial<Camion>) => {
    const r = await fetch(`/api/camiones`, { method: "POST", body: JSON.stringify(nuevo) });
    if (!r.ok) { alert((await r.json()).error || "No se pudo agregar"); return null; }
    const c = (await r.json()) as Camion;
    setDatos((cs) => [...cs, c]);
    return c;
  }, [setDatos]);
  return { camiones: datos, cargando, cambiar, crear, leer };
}

export function usePendientes() {
  const { datos, setDatos, cargando } = useLeer<Pendiente[]>(`/api/pendientes`, []);
  const cambiar = useCallback(async (id: string, cambios: Partial<Pendiente>) => {
    setDatos((ps) => ps.map((p) => (p.id === id ? { ...p, ...cambios } : p)));
    const r = await fetch(`/api/pendientes/${id}`, { method: "PATCH", body: JSON.stringify(cambios) });
    if (r.ok) { const p = await r.json(); setDatos((ps) => ps.map((x) => (x.id === id ? p : x))); }
  }, [setDatos]);
  return { pendientes: datos, cargando, cambiar };
}
