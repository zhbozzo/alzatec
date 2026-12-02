const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const fecha = (iso: string) => new Date(iso + "T12:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Hoy en Chile (AAAA-MM-DD). */
export function hoyChile(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
}
export function sumarDias(d: string, n: number): string {
  const f = fecha(d);
  f.setUTCDate(f.getUTCDate() + n);
  return iso(f);
}
/** Lunes de la semana de esa fecha. */
export function lunesDe(d: string): string {
  const dia = fecha(d).getUTCDay();
  return sumarDias(d, dia === 0 ? -6 : 1 - dia);
}
export function diaSemana(d: string): number {
  return fecha(d).getUTCDay();
}
export function corto(d: string): string {
  if (!d) return "sin fecha";
  const f = fecha(d);
  return `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} ${MESES[f.getUTCMonth()]}`;
}
export function largo(d: string): string {
  const f = fecha(d);
  return `${DIAS_LARGOS[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES_LARGOS[f.getUTCMonth()]}`;
}
export function nombreMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES_LARGOS[m - 1]} ${a}`;
}
export function rangoSemana(lunes: string): string {
  const fin = sumarDias(lunes, 6);
  const a = fecha(lunes), b = fecha(fin);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} al ${b.getUTCDate()} de ${MESES_LARGOS[b.getUTCMonth()]}`
    : `${a.getUTCDate()} de ${MESES_LARGOS[a.getUTCMonth()]} al ${b.getUTCDate()} de ${MESES_LARGOS[b.getUTCMonth()]}`;
}
export function finDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return iso(new Date(Date.UTC(a, m, 0, 12)));
}
export function sumarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + n, 1, 12));
  return iso(f).slice(0, 7);
}
