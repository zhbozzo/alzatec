import "server-only";
import fs from "fs";
import path from "path";
import { base } from "./firestore";
import type { Camion, Comercial, Correo, Nota, Pendiente, Rol, Usuario } from "./tipos";

/** Datos del panel. Con PANEL_SA_KEY, la base Firestore (lo que también escribe el clasificador); sin ella, el archivo
 *  de demo datos-demo/datos.json con los cambios en memoria. Todo el panel pasa por estas funciones. */
type Demo = { camiones: Camion[]; pendientes: Pendiente[]; correos: Record<string, Correo>; vendedores: Record<string, string>;
  usuarios?: Usuario[]; comerciales?: Comercial[] };
const g = globalThis as unknown as { __demo?: Demo };
function demo(): Demo {
  if (!g.__demo) {
    const archivo = path.join(process.cwd(), "datos-demo", "datos.json");
    g.__demo = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, "utf8")) : { camiones: [], pendientes: [], correos: {}, vendedores: {} };
  }
  return g.__demo!;
}

const ahora = () =>
  new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date()).replace(",", "");

const CAMPOS: (keyof Camion)[] = ["fecha", "hora", "bloques", "tipo", "cliente", "obra", "cotizacion", "oc", "vendedor",
  "familia", "toneladas", "camion", "estado", "nota"];

function nuevoCamion(nuevo: Partial<Camion>, quien: string): Camion {
  const c: Camion = {
    id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    fecha: "", hora: "", horaTexto: "", bloques: 1, tipo: "Despacho", cliente: "", obra: "", cotizacion: "", oc: "",
    vendedor: "", familia: "", toneladas: null, camion: "", estado: "Agendado", nota: "", resumen: "", correo: "", uid: "",
    hilo: "", origen: "manual", aviso: "",
    ...Object.fromEntries(CAMPOS.filter((k) => k in nuevo).map((k) => [k, nuevo[k]])),
    historial: [{ t: ahora(), quien, texto: "agregado a mano en el panel" }],
  } as Camion;
  c.horaTexto = c.hora || "sin hora";
  return c;
}

function aplicar(c: Camion, cambios: Partial<Camion>, quien: string): string[] {
  const hechos: string[] = [];
  for (const k of CAMPOS) {
    if (k in cambios && cambios[k] !== c[k]) {
      hechos.push(k === "estado" ? `marcó ${cambios.estado}` : k === "nota" ? "cambió la nota" : `cambió ${k}`);
      (c as Record<string, unknown>)[k] = cambios[k];
    }
  }
  if (cambios.hora !== undefined) c.horaTexto = c.hora || "sin hora";
  if (hechos.length) c.historial = [...(c.historial || []), { t: ahora(), quien, texto: hechos.join(", ") } satisfies Nota];
  return hechos;
}

export async function listarCamiones(desde: string, hasta: string): Promise<Camion[]> {
  const db = base();
  if (!db) return demo().camiones.filter((c) => c.fecha >= desde && c.fecha <= hasta);
  const r = await db.collection("camiones").where("fecha", ">=", desde).where("fecha", "<=", hasta).get();
  return r.docs.map((d) => ({ ...(d.data() as Camion), id: d.id }));
}

export async function leerCamion(id: string): Promise<Camion | null> {
  const db = base();
  if (!db) return demo().camiones.find((c) => c.id === id) || null;
  const d = await db.collection("camiones").doc(id).get();
  return d.exists ? ({ ...(d.data() as Camion), id: d.id }) : null;
}

export async function crearCamion(nuevo: Partial<Camion>, quien: string): Promise<Camion> {
  const c = nuevoCamion(nuevo, quien);
  const db = base();
  if (!db) demo().camiones.push(c);
  else await db.collection("camiones").doc(c.id).set(c);
  return c;
}

export async function actualizarCamion(id: string, cambios: Partial<Camion>, quien: string): Promise<Camion | null> {
  const db = base();
  if (!db) {
    const c = demo().camiones.find((x) => x.id === id);
    if (c) aplicar(c, cambios, quien);
    return c || null;
  }
  // escritura optimista: se lee, se cambia y se guarda solo si nadie escribió entremedio (si no, se reintenta).
  // (Sin transacciones: el transporte web de Firestore, que sirve detrás de proxies, falla con ellas.)
  const ref = db.collection("camiones").doc(id);
  for (let intento = 0; intento < 4; intento++) {
    const d = await ref.get();
    if (!d.exists) return null;
    const c = { ...(d.data() as Camion), id };
    // si alguien lo marcó "No llegó", el clasificador manda el aviso y anota en "aviso"; cambiar el estado lo reinicia
    if (cambios.estado && cambios.estado !== c.estado) c.aviso = "";
    if (!aplicar(c, cambios, quien).length) return c;
    try {
      await ref.update({ ...c }, { lastUpdateTime: d.updateTime! });
      return c;
    } catch (e) {
      if ((e as { code?: number }).code !== 9 && (e as { code?: number }).code !== 10) throw e; // 9/10: alguien escribió antes
    }
  }
  throw new Error("No se pudo guardar: otra persona estaba cambiando el mismo camión. Prueba de nuevo.");
}

export async function listarPendientes(): Promise<Pendiente[]> {
  const db = base();
  if (!db) return demo().pendientes;
  const desde = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const r = await db.collection("pendientes").where("fecha", ">=", desde).get();
  return r.docs.map((d) => ({ ...(d.data() as Pendiente), id: d.id }));
}

export async function actualizarPendiente(id: string, cambios: Partial<Pendiente>, quien: string): Promise<Pendiente | null> {
  const db = base();
  const cierre = (p: Pendiente) => {
    if (cambios.estado) p.estado = cambios.estado;
    if (cambios.cierre !== undefined) p.cierre = cambios.estado === "cerrado" ? `${cambios.cierre} (${quien}, ${ahora()})` : "";
    return p;
  };
  if (!db) {
    const p = demo().pendientes.find((x) => x.id === id);
    return p ? cierre(p) : null;
  }
  const ref = db.collection("pendientes").doc(id);
  const d = await ref.get();
  if (!d.exists) return null;
  const p = cierre({ ...(d.data() as Pendiente), id });
  await ref.set(p);
  return p;
}

export async function leerCorreo(uid: string): Promise<Correo | null> {
  const db = base();
  if (!db) return demo().correos[uid] || null;
  const d = await db.collection("correos").doc(uid).get();
  return d.exists ? (d.data() as Correo) : null;
}

export async function leerUsuario(correo: string): Promise<Usuario | null> {
  const db = base();
  if (!db) return null;
  const d = await db.collection("usuarios").doc(correo.toLowerCase()).get();
  return d.exists ? ({ ...(d.data() as Omit<Usuario, "correo">), correo: d.id }) : null;
}

/** Equipo (solo superadministradores): quién entra al panel y con qué perfil, y la lista de comerciales. */
export async function listarUsuarios(): Promise<Usuario[]> {
  const db = base();
  if (!db) return demo().usuarios || [];
  const r = await db.collection("usuarios").get();
  return r.docs.map((d) => ({ ...(d.data() as Omit<Usuario, "correo">), correo: d.id }));
}
export async function guardarUsuario(u: { correo: string; nombre: string; rol: Rol; super: boolean }) {
  const db = base();
  const limpio = { nombre: u.nombre, rol: u.rol, super: u.super };
  if (!db) { const d = demo(); d.usuarios = [...(d.usuarios || []).filter((x) => x.correo !== u.correo), { ...limpio, correo: u.correo }]; return; }
  await db.collection("usuarios").doc(u.correo).set(limpio);
}
export async function borrarUsuario(correo: string) {
  const db = base();
  if (!db) { const d = demo(); d.usuarios = (d.usuarios || []).filter((x) => x.correo !== correo); return; }
  await db.collection("usuarios").doc(correo).delete();
}
export async function listarComerciales(): Promise<Comercial[]> {
  const db = base();
  if (!db) return demo().comerciales || Object.entries(demo().vendedores || {}).map(([codigo, nombre]) => ({ codigo, nombre, correo: "" }));
  const r = await db.collection("comerciales").get();
  return r.docs.map((d) => ({ ...(d.data() as Omit<Comercial, "codigo">), codigo: d.id })).sort((a, b) => a.codigo.localeCompare(b.codigo));
}
export async function guardarComercial(c: Comercial) {
  const db = base();
  if (!db) { const d = demo(); d.comerciales = [...(d.comerciales || []).filter((x) => x.codigo !== c.codigo), c]; return; }
  await db.collection("comerciales").doc(c.codigo).set({ nombre: c.nombre, correo: c.correo });
}
export async function borrarComercial(codigo: string) {
  const db = base();
  if (!db) { const d = demo(); d.comerciales = (d.comerciales || []).filter((x) => x.codigo !== codigo); return; }
  await db.collection("comerciales").doc(codigo).delete();
}

/** Códigos de entrada: se guarda solo su huella, vencen a los 10 minutos y aguantan 5 intentos. */
export async function guardarCodigo(correo: string, huella: string) {
  await base()!.collection("codigos").doc(correo).set({ huella, vence: Date.now() + 10 * 60e3, intentos: 0 });
}
export async function revisarCodigo(correo: string, huella: string): Promise<boolean> {
  const ref = base()!.collection("codigos").doc(correo);
  const d = await ref.get();
  if (!d.exists) return false;
  const c = d.data() as { huella: string; vence: number; intentos: number };
  try {
    if (c.vence < Date.now() || c.intentos >= 5) { await ref.delete(); return false; }
    if (c.huella !== huella) { await ref.update({ intentos: c.intentos + 1 }, { lastUpdateTime: d.updateTime! }); return false; }
    await ref.delete({ lastUpdateTime: d.updateTime! }); // se usa una sola vez
    return true;
  } catch {
    return false;
  }
}
