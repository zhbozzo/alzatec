"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Camion, Pendiente } from "@/lib/tipos";

/** Lo último leído de cada dirección: al volver a una vista se muestra al tiro y se actualiza por detrás. */
const memoria = new Map<string, unknown>();

/** Lee de la API y vuelve a leer cada 30 s (lo que agrega el clasificador aparece solo). "cargando" es verdad solo
 *  cuando todavía no hay nada que mostrar de esa dirección (la primera vez, o al cambiar de semana o mes). */
function useLeer<T>(url: string, inicial: T) {
  const [datos, setDatosEstado] = useState<T>(() => (memoria.has(url) ? (memoria.get(url) as T) : inicial));
  const [cargando, setCargando] = useState(!memoria.has(url));
  const vigente = useRef(url);
  const setDatos = useCallback((f: T | ((x: T) => T)) => {
    setDatosEstado((x) => {
      const nuevo = typeof f === "function" ? (f as (x: T) => T)(x) : f;
      memoria.set(vigente.current, nuevo);
      return nuevo;
    });
  }, []);
  const leer = useCallback(async () => {
    if (!url) { setCargando(false); return; }
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (r.ok && vigente.current === url) {
        const d = (await r.json()) as T;
        memoria.set(url, d);
        setDatosEstado(d);
      }
    } finally {
      if (vigente.current === url) setCargando(false);
    }
  }, [url]);
  useEffect(() => {
    vigente.current = url;
    const hay = memoria.has(url);
    setDatosEstado(hay ? (memoria.get(url) as T) : inicial);
    setCargando(!hay);
    leer();
    const t = setInterval(leer, 30000);
    return () => clearInterval(t);
  }, [url, leer]);
  return { datos, setDatos, cargando, leer };
}

const VACIO_C: Camion[] = [];
const VACIO_P: Pendiente[] = [];

export function useCamiones(desde: string, hasta: string) {
  const { datos, setDatos, cargando, leer } = useLeer<Camion[]>(`/api/camiones?desde=${desde}&hasta=${hasta}`, VACIO_C);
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

/** usar = false: no lee (p. ej. el contador del menú para quien no tiene la vista Pendientes). */
export function usePendientes(usar = true) {
  const { datos, setDatos, cargando } = useLeer<Pendiente[]>(usar ? `/api/pendientes` : "", VACIO_P);
  const cambiar = useCallback(async (id: string, cambios: Partial<Pendiente>) => {
    setDatos((ps) => ps.map((p) => (p.id === id ? { ...p, ...cambios } : p)));
    const r = await fetch(`/api/pendientes/${id}`, { method: "PATCH", body: JSON.stringify(cambios) });
    if (r.ok) { const p = await r.json(); setDatos((ps) => ps.map((x) => (x.id === id ? p : x))); }
  }, [setDatos]);
  return { pendientes: datos, cargando, cambiar };
}

/** Comerciales (los maneja Equipo): código → nombre, para elegir y mostrar el vendedor. Mientras carga, la lista de siempre. */
const VENDEDORES_BASE: Record<string, string> = {}; // mientras carga se ven solo los códigos
let vendedoresCache: Record<string, string> | null = null;
export function useVendedores() {
  const [v, setV] = useState<Record<string, string>>(vendedoresCache || VENDEDORES_BASE);
  useEffect(() => {
    fetch("/api/comerciales", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((cs: { codigo: string; nombre: string }[] | null) => {
      if (cs && cs.length) { vendedoresCache = Object.fromEntries(cs.map((c) => [c.codigo, c.nombre])); setV(vendedoresCache); }
    }).catch(() => {});
  }, []);
  return v;
}
