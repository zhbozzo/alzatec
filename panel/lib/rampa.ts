import type { Camion } from "./tipos";

/** Los horarios de la pizarra de Pato (medias horas, sin la hora de almuerzo). */
export const HORARIOS = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "14:00", "14:30", "15:00", "16:00"];

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

/** Columna de la pizarra para una hora: la última que empieza antes (13:00 cae en 12:00). -1 = sin hora. */
export function columnaDe(hora: string): number {
  if (!/^\d{1,2}:\d{2}$/.test(hora)) return -1;
  const m = minutos(hora.padStart(5, "0"));
  let k = -1;
  HORARIOS.forEach((h, i) => { if (minutos(h) <= m) k = i; });
  return k === -1 ? 0 : k;
}

/** Medias horas que ocupa desde esa columna, sin pasar por la hora de almuerzo (12:00 → 14:00) ni el final. */
export function anchoDe(col: number, bloques: number): number {
  const fin = col < 9 ? 9 : HORARIOS.length;
  return Math.max(1, Math.min(bloques || 1, fin - col));
}

export const activo = (c: Camion) => c.estado !== "Anulado" && c.estado !== "Reagendado";

export type Ubicado = { camion: Camion; col: number; ancho: number; carril: number; choque: boolean };

/** Ubica los camiones de un día en carriles; marca los que comparten horario (choque). */
export function ubicar(camiones: Camion[]): { conHora: Ubicado[]; sinHora: Camion[]; carriles: number } {
  const conHora: Ubicado[] = [];
  const sinHora: Camion[] = [];
  const ordenados = [...camiones].sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.cliente.localeCompare(b.cliente));
  const ocupado: number[][] = [];
  for (const c of ordenados) {
    const col = columnaDe(c.hora);
    if (col < 0) { sinHora.push(c); continue; }
    const ancho = anchoDe(col, c.bloques);
    let carril = 0;
    while ((ocupado[carril] || []).some((x) => x >= col && x < col + ancho)) carril++;
    ocupado[carril] = [...(ocupado[carril] || []), ...Array.from({ length: ancho }, (_, i) => col + i)];
    conHora.push({ camion: c, col, ancho, carril, choque: false });
  }
  for (const u of conHora) {
    if (!activo(u.camion)) continue;
    u.choque = conHora.some((o) => o !== u && activo(o.camion) && o.camion.tipo === u.camion.tipo &&
      o.col < u.col + u.ancho && u.col < o.col + o.ancho);
  }
  return { conHora, sinHora, carriles: Math.max(1, ocupado.length) };
}
