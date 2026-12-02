import type { Pendiente } from "./tipos";

/** Varios correos del mismo pedido (misma cotización, o mismo cliente y obra) son un solo pendiente. */
export type Grupo = { clave: string; ultimo: Pendiente; todos: Pendiente[] };

const limpio = (t: string) => (t || "").toUpperCase().normalize("NFD").replace(/[^A-Z0-9]/g, "");

export function clavePedido(p: Pendiente) {
  const n = (p.cotizacion || "").match(/2\d{4}/g);
  if (n?.length) return `${p.tipo}:c${[...n].sort()[0]}`;
  const c = limpio(p.cliente), o = limpio(p.obra);
  return c && o ? `${p.tipo}:${c.slice(0, 8)}:${o.slice(0, 12)}` : `${p.tipo}:id${p.id}`;
}

export function agrupar(ps: Pendiente[]): Grupo[] {
  const g = new Map<string, Pendiente[]>();
  for (const p of ps) g.set(clavePedido(p), [...(g.get(clavePedido(p)) || []), p]);
  return [...g.entries()]
    .map(([clave, todos]) => {
      todos.sort((a, b) => b.fecha.localeCompare(a.fecha));
      return { clave, ultimo: todos[0], todos };
    })
    .sort((a, b) => b.ultimo.fecha.localeCompare(a.ultimo.fecha));
}
