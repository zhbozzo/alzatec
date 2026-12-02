import "server-only";
import fs from "fs";
import path from "path";
import type { Camion, Correo, Nota, Pendiente } from "./tipos";

/** Datos del panel. Por ahora: un archivo con la agenda y la pizarra (datos-demo/datos.json) y los cambios en
 *  memoria; después, la base de datos. Todo pasa por estas funciones para cambiar eso en un solo lugar. */
type Datos = {
  camiones: Camion[];
  pendientes: Pendiente[];
  correos: Record<string, Correo>;
  vendedores: Record<string, string>;
};

const g = globalThis as unknown as { __datosPanel?: Datos };

function datos(): Datos {
  if (!g.__datosPanel) {
    const archivo = path.join(process.cwd(), "datos-demo", "datos.json");
    g.__datosPanel = fs.existsSync(archivo)
      ? JSON.parse(fs.readFileSync(archivo, "utf8"))
      : { camiones: [], pendientes: [], correos: {}, vendedores: {} };
  }
  return g.__datosPanel!;
}

const ahora = () =>
  new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date()).replace(",", "");

export async function listarCamiones(desde: string, hasta: string): Promise<Camion[]> {
  return datos().camiones.filter((c) => c.fecha >= desde && c.fecha <= hasta);
}

export async function crearCamion(nuevo: Partial<Camion>, quien: string): Promise<Camion> {
  const c: Camion = {
    id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    fecha: "", hora: "", horaTexto: "", bloques: 1, tipo: "Despacho", cliente: "", obra: "", cotizacion: "", oc: "",
    vendedor: "", familia: "", toneladas: null, camion: "", estado: "Agendado", nota: "", resumen: "", correo: "", uid: "",
    hilo: "", origen: "manual", ...nuevo,
    historial: [{ t: ahora(), quien, texto: "agregado a mano en el panel" }],
  };
  c.horaTexto = c.hora || "sin hora";
  datos().camiones.push(c);
  return c;
}

const CAMPOS: (keyof Camion)[] = ["fecha", "hora", "bloques", "tipo", "cliente", "obra", "cotizacion", "oc", "vendedor",
  "familia", "toneladas", "camion", "estado", "nota"];

export async function actualizarCamion(id: string, cambios: Partial<Camion>, quien: string): Promise<Camion | null> {
  const c = datos().camiones.find((x) => x.id === id);
  if (!c) return null;
  const hechos: string[] = [];
  for (const k of CAMPOS) {
    if (k in cambios && cambios[k] !== c[k]) {
      hechos.push(k === "estado" ? `marcó ${cambios.estado}` : k === "nota" ? "cambió la nota" : `cambió ${k}`);
      (c as Record<string, unknown>)[k] = cambios[k];
    }
  }
  if (cambios.hora !== undefined) c.horaTexto = c.hora || "sin hora";
  if (hechos.length) c.historial = [...c.historial, { t: ahora(), quien, texto: hechos.join(", ") } satisfies Nota];
  return c;
}

export async function listarPendientes(): Promise<Pendiente[]> {
  return datos().pendientes;
}

export async function actualizarPendiente(id: string, cambios: Partial<Pendiente>, quien: string): Promise<Pendiente | null> {
  const p = datos().pendientes.find((x) => x.id === id);
  if (!p) return null;
  if (cambios.estado) p.estado = cambios.estado;
  if (cambios.cierre !== undefined) p.cierre = cambios.estado === "cerrado" ? `${cambios.cierre} (${quien}, ${ahora()})` : "";
  return p;
}

export async function leerCorreo(uid: string): Promise<Correo | null> {
  return datos().correos[uid] || null;
}

export async function vendedores(): Promise<Record<string, string>> {
  return datos().vendedores || {};
}
