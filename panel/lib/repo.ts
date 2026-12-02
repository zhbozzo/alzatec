import "server-only";
import fs from "fs";
import path from "path";
import { base } from "./firestore";
import { FieldValue } from "@google-cloud/firestore";
import { accesoDe } from "./permisos";
import type { Camion, Comercial, Correo, Nota, Pendiente, Solicitud, Usuario } from "./tipos";

/** Datos del panel. Con PANEL_SA_KEY, la base Firestore (lo que también escribe el clasificador); sin ella, el archivo
 *  de demo datos-demo/datos.json con los cambios en memoria. Todo el panel pasa por estas funciones. */
type Demo = { camiones: Camion[]; pendientes: Pendiente[]; correos: Record<string, Correo>; vendedores: Record<string, string>;
  usuarios?: (UsuarioDoc & { correo: string })[]; comerciales?: Comercial[]; solicitudes?: Solicitud[] };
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
  "familia", "toneladas", "camion", "estado", "nota", "validado"];

function nuevoCamion(nuevo: Partial<Camion>, quien: string, extra: { origen?: string; creadoPor?: string; validado?: boolean } = {}): Camion {
  const c: Camion = {
    id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    fecha: "", hora: "", horaTexto: "", bloques: 1, tipo: "Despacho", cliente: "", obra: "", cotizacion: "", oc: "",
    vendedor: "", familia: "", toneladas: null, camion: "", estado: "Agendado", nota: "", resumen: "", correo: "", uid: "",
    hilo: "", origen: extra.origen || "manual", creadoPor: extra.creadoPor || "", aviso: "",
    ...(extra.origen === "comercial" ? { validado: !!extra.validado } : {}),
    ...Object.fromEntries(CAMPOS.filter((k) => k in nuevo).map((k) => [k, nuevo[k]])),
    historial: [{ t: ahora(), quien, texto: extra.origen !== "comercial" ? "agregado a mano en el panel" : extra.validado ? "anotado por el comercial (agendado sin validación)" : "anotado por el comercial (falta que lo valide quien agenda)" }],
  } as Camion;
  c.horaTexto = c.hora || "sin hora";
  return c;
}

function aplicar(c: Camion, cambios: Partial<Camion>, quien: string): string[] {
  const hechos: string[] = [];
  for (const k of CAMPOS) {
    if (k in cambios && cambios[k] !== c[k]) {
      hechos.push(k === "estado" ? `marcó ${cambios.estado}` : k === "nota" ? "cambió la nota" : k === "validado" ? (cambios.validado ? "lo validó" : "quitó la validación") : `cambió ${k}`);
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

export async function crearCamion(nuevo: Partial<Camion>, quien: string, extra: { origen?: string; creadoPor?: string; validado?: boolean } = {}): Promise<Camion> {
  const c = nuevoCamion(nuevo, quien, extra);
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
  // los abiertos todos (aunque sean antiguos, siguen sin resolver) y los cerrados del último mes
  const desde = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const [abiertos, recientes] = await Promise.all([
    db.collection("pendientes").where("estado", "==", "abierto").get(),
    db.collection("pendientes").where("fecha", ">=", desde).get(),
  ]);
  const todos = new Map<string, Pendiente>();
  for (const d of [...abiertos.docs, ...recientes.docs]) todos.set(d.id, { ...(d.data() as Pendiente), id: d.id });
  return [...todos.values()];
}

export async function leerPendiente(id: string): Promise<Pendiente | null> {
  const db = base();
  if (!db) return demo().pendientes.find((p) => p.id === id) || null;
  const d = await db.collection("pendientes").doc(id).get();
  return d.exists ? ({ ...(d.data() as Pendiente), id: d.id }) : null;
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

/** Lo que se guarda de cada persona. "clave" es la huella (lib/clave.ts); "rol" es del formato anterior a los permisos. */
export type UsuarioDoc = { nombre: string; cargo?: string; permisos?: string[]; super?: boolean; rol?: string;
  clave?: string; fallos?: number; bloqueadoHasta?: number };

export async function leerUsuarioDoc(correo: string): Promise<(UsuarioDoc & { correo: string }) | null> {
  const db = base();
  const c = correo.toLowerCase();
  if (!db) { const u = (demo().usuarios || []).find((x) => x.correo === c); return u ? { ...u } : null; }
  const d = await db.collection("usuarios").doc(c).get();
  return d.exists ? ({ ...(d.data() as UsuarioDoc), correo: d.id }) : null;
}

function publico(correo: string, d: UsuarioDoc): Usuario {
  const a = accesoDe(d);
  return { correo, nombre: d.nombre, cargo: a.cargo, permisos: a.permisos, super: a.super, tieneClave: !!d.clave };
}

/** Equipo (solo superadministradores): quién entra al panel, con qué permisos, y la lista de comerciales. */
export async function listarUsuarios(): Promise<Usuario[]> {
  const db = base();
  if (!db) return (demo().usuarios || []).map((u) => publico(u.correo, u));
  const r = await db.collection("usuarios").get();
  return r.docs.map((d) => publico(d.id, d.data() as UsuarioDoc));
}
export async function guardarUsuario(u: { correo: string; nombre: string; cargo: string; permisos: string[]; super: boolean }) {
  const db = base();
  const datos = { nombre: u.nombre, cargo: u.cargo, permisos: u.permisos, super: u.super };
  if (!db) {
    const d = demo(); const antes = (d.usuarios || []).find((x) => x.correo === u.correo);
    d.usuarios = [...(d.usuarios || []).filter((x) => x.correo !== u.correo), { ...antes, ...datos, correo: u.correo }];
    return;
  }
  // merge: no se toca la clave; el campo "rol" del formato anterior se borra
  await db.collection("usuarios").doc(u.correo).set({ ...datos, rol: FieldValue.delete() }, { merge: true });
}
export async function cambiarDatosDeEntrada(correo: string, campos: Partial<Pick<UsuarioDoc, "clave" | "fallos" | "bloqueadoHasta">>) {
  const db = base();
  if (!db) { const u = (demo().usuarios || []).find((x) => x.correo === correo); if (u) Object.assign(u, campos); return; }
  await db.collection("usuarios").doc(correo).set(campos, { merge: true });
}
export async function borrarUsuario(correo: string) {
  const db = base();
  if (!db) { const d = demo(); d.usuarios = (d.usuarios || []).filter((x) => x.correo !== correo); return; }
  await db.collection("usuarios").doc(correo).delete();
}

/** Solicitudes de acceso: un correo que nadie autorizó pide entrar; lo aprueba o rechaza un superadministrador. */
export async function leerSolicitud(correo: string): Promise<Solicitud | null> {
  const db = base();
  if (!db) return (demo().solicitudes || []).find((x) => x.correo === correo) || null;
  const d = await db.collection("solicitudes").doc(correo).get();
  return d.exists ? ({ ...(d.data() as Omit<Solicitud, "correo">), correo: d.id }) : null;
}
export async function guardarSolicitud(s: Solicitud) {
  const db = base();
  if (!db) { const d = demo(); d.solicitudes = [...(d.solicitudes || []).filter((x) => x.correo !== s.correo), s]; return; }
  await db.collection("solicitudes").doc(s.correo).set({ nombre: s.nombre, mensaje: s.mensaje, fecha: s.fecha });
}
export async function listarSolicitudes(): Promise<Solicitud[]> {
  const db = base();
  if (!db) return demo().solicitudes || [];
  const r = await db.collection("solicitudes").get();
  return r.docs.map((d) => ({ ...(d.data() as Omit<Solicitud, "correo">), correo: d.id })).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
export async function borrarSolicitud(correo: string) {
  const db = base();
  if (!db) { const d = demo(); d.solicitudes = (d.solicitudes || []).filter((x) => x.correo !== correo); return; }
  await db.collection("solicitudes").doc(correo).delete();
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
