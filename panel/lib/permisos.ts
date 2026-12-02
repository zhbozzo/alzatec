import type { Tipo } from "./tipos";

/** Lo que cada persona puede hacer en el panel. Lo marcan los superadministradores en Equipo; las plantillas solo
 *  sirven para marcar de una vez lo típico de cada puesto. Un superadministrador puede todo. */
export type Permiso = "pizarra" | "hoy" | "pendientes" | "reportes" | "marcar" | "despachos" | "devoluciones" | "comercial" | "sinValidar";

export const PERMISOS: { clave: Permiso; nombre: string; detalle: string; grupo: "Ver" | "Hacer" }[] = [
  { clave: "pizarra", nombre: "Pizarra", detalle: "La semana por día y horario", grupo: "Ver" },
  { clave: "hoy", nombre: "Hoy", detalle: "Los camiones del día", grupo: "Ver" },
  { clave: "pendientes", nombre: "Pendientes", detalle: "Lo que el cliente pidió y falta confirmar", grupo: "Ver" },
  { clave: "reportes", nombre: "Reportes", detalle: "No asiste, sin hora, toneladas", grupo: "Ver" },
  { clave: "despachos", nombre: "Agendar despachos", detalle: "Agregar, cambiar y confirmar despachos y sus pendientes", grupo: "Hacer" },
  { clave: "devoluciones", nombre: "Agendar devoluciones", detalle: "Agregar, cambiar y confirmar devoluciones y sus pendientes", grupo: "Hacer" },
  { clave: "marcar", nombre: "Marcar llegadas", detalle: "Marcar si el camión llegó o no llegó", grupo: "Hacer" },
  { clave: "comercial", nombre: "Anotar como comercial", detalle: "Anotar camiones acordados por teléfono; salen de otro color hasta que quien agenda los valide", grupo: "Hacer" },
  { clave: "sinValidar", nombre: "Sus camiones no necesitan validación", detalle: "Lo que anota como comercial queda agendado al tiro (igual se ve que lo anotó un comercial)", grupo: "Hacer" },
];
export const TODOS: Permiso[] = PERMISOS.map((p) => p.clave);

export const PLANTILLAS: Record<string, Permiso[]> = {
  Bodega: ["pizarra", "hoy", "pendientes", "reportes", "despachos", "devoluciones", "marcar"],
  Despachos: ["pizarra", "hoy", "pendientes", "despachos"],
  Devoluciones: ["pizarra", "hoy", "pendientes", "devoluciones"],
  Gerencia: ["pizarra", "hoy", "pendientes", "reportes"],
  Comercial: ["pizarra", "hoy", "comercial"],
};

// los perfiles fijos de antes (campo "rol") pasan a sus permisos
const DE_ROL: Record<string, { cargo: string; permisos: Permiso[] }> = {
  bodega: { cargo: "Bodega", permisos: PLANTILLAS.Bodega },
  despachos: { cargo: "Despachos", permisos: PLANTILLAS.Despachos },
  devoluciones: { cargo: "Devoluciones", permisos: PLANTILLAS.Devoluciones },
  gerencia: { cargo: "Gerencia", permisos: PLANTILLAS.Gerencia },
  admin: { cargo: "Administración", permisos: TODOS },
};

export type Acceso = { cargo: string; permisos: Permiso[]; super: boolean };

export function accesoDe(u: { cargo?: string; permisos?: string[]; rol?: string; super?: boolean }): Acceso {
  const viejo = DE_ROL[u.rol || ""];
  const permisos = (Array.isArray(u.permisos) ? u.permisos : viejo?.permisos || []).filter((p): p is Permiso => TODOS.includes(p as Permiso));
  return { cargo: u.cargo || viejo?.cargo || "", permisos: u.super ? TODOS : permisos, super: !!u.super };
}

export const puede = (a: Acceso, p: Permiso) => a.super || a.permisos.includes(p);
export const tiposQueEdita = (a: Acceso): Tipo[] => [
  ...(puede(a, "despachos") ? (["Despacho"] as Tipo[]) : []),
  ...(puede(a, "devoluciones") ? (["Devolución"] as Tipo[]) : []),
];
/** Lo que puede agregar: lo que agenda, o (si solo anota como comercial) despachos y devoluciones, que salen de otro color. */
export const tiposQueAgrega = (a: Acceso): Tipo[] => {
  const t = tiposQueEdita(a);
  return t.length ? t : puede(a, "comercial") ? ["Despacho", "Devolución"] : [];
};
/** Anota como comercial: lo que agrega queda marcado como del comercial (no es quien agenda ese tipo). */
export const anotaComoComercial = (a: Acceso, t: Tipo) => !tiposQueEdita(a).includes(t) && puede(a, "comercial");

/** Qué tipo ve primero: el único que agenda; si agenda los dos o ninguno, despachos (lo de bodega). */
export const tipoInicial = (a: Acceso): Tipo | "Todos" => {
  const t = tiposQueEdita(a);
  return t.length === 1 ? t[0] : "Despacho";
};
export const VISTAS: { permiso: Permiso; href: string }[] = [
  { permiso: "pizarra", href: "/pizarra" }, { permiso: "hoy", href: "/hoy" },
  { permiso: "pendientes", href: "/pendientes" }, { permiso: "reportes", href: "/reportes" },
];
/** Donde entra: pendientes si agenda solo un tipo (Andrea, Javier); si no, la primera vista que tenga. */
export function inicioDe(a: Acceso) {
  if (tiposQueEdita(a).length === 1 && puede(a, "pendientes")) return "/pendientes";
  return VISTAS.find((v) => puede(a, v.permiso))?.href || (a.super ? "/equipo" : "/sin-permisos");
}
