"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, KeyRound, Pencil, ShieldCheck, Trash2, UserPlus, X } from "lucide-react";
import Encabezado from "./Encabezado";
import { Casilla } from "./Selector";
import { useSesion } from "./Sesion";
import { Esqueleto, Modal } from "./ui";
import { PERMISOS, PLANTILLAS, type Permiso } from "@/lib/permisos";
import type { Comercial, Solicitud, Usuario } from "@/lib/tipos";

async function enviar(url: string, metodo: string, cuerpo?: unknown) {
  const r = await fetch(url, { method: metodo, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (!r.ok) { alert((await r.json().catch(() => ({}))).error || "No se pudo guardar"); return false; }
  return true;
}

type Edicion = { correo: string; nombre: string; cargo: string; permisos: Permiso[]; super: boolean; nueva: boolean };

/** Equipo (solo superadministradores): solicitudes de acceso, quién entra y con qué permisos, y los comerciales. */
export default function Equipo() {
  const [personas, setPersonas] = useState<Usuario[] | null>(null);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [comerciales, setComerciales] = useState<Comercial[]>([]);
  const [editando, setEditando] = useState<Edicion | null>(null);
  const leer = useCallback(async () => {
    const [u, c] = await Promise.all([fetch("/api/usuarios", { cache: "no-store" }), fetch("/api/comerciales", { cache: "no-store" })]);
    if (u.ok) { const d = await u.json(); setPersonas(d.personas); setSolicitudes(d.solicitudes); }
    if (c.ok) setComerciales(await c.json());
  }, []);
  useEffect(() => { leer(); }, [leer]);

  return (
    <div className="space-y-5">
      <Encabezado titulo="Equipo" sub="Quién entra al panel, qué puede hacer cada uno, y los comerciales. Solo lo ven los superadministradores.">
        <button className="boton-primario" onClick={() => setEditando({ correo: "", nombre: "", cargo: "", permisos: [], super: false, nueva: true })}>
          <UserPlus size={16} /> Agregar persona
        </button>
      </Encabezado>
      <AnimatePresence>
        {solicitudes.length > 0 && (
          <motion.section initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="vidrio !border-acento/30 p-5">
            <h2 className="text-[17px] font-semibold">Piden entrar <span className="cifra ml-1 rounded-full bg-marca px-2 py-0.5 text-[12px] font-bold text-white">{solicitudes.length}</span></h2>
            <p className="mt-0.5 text-[13px] text-tinta/55">Escribieron su correo en la entrada y nadie los había autorizado. Al aprobar, eliges qué pueden hacer y les llega un correo.</p>
            <ul className="mt-3 divide-y divide-capa/[0.07]">
              {solicitudes.map((s) => (
                <li key={s.correo} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar nombre={s.nombre} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{s.nombre}</div>
                    <div className="truncate text-[12.5px] text-tinta/50">{s.correo} · {new Date(s.fecha).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })}</div>
                    {s.mensaje && <div className="mt-1 text-[13px] text-tinta/70">“{s.mensaje}”</div>}
                  </div>
                  <button className="boton-primario !h-9" onClick={() => setEditando({ correo: s.correo, nombre: s.nombre, cargo: "", permisos: [], super: false, nueva: true })}><Check size={15} /> Aprobar</button>
                  <button className="boton !h-9" onClick={async () => { if (confirm(`¿Rechazar a ${s.nombre}?`) && await enviar(`/api/usuarios?solicitud=${encodeURIComponent(s.correo)}`, "DELETE")) leer(); }}><X size={15} /> Rechazar</button>
                </li>
              ))}
            </ul>
          </motion.section>
        )}
      </AnimatePresence>
      <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
        <Personas personas={personas} editar={(u) => setEditando({ correo: u.correo, nombre: u.nombre, cargo: u.cargo, permisos: u.permisos as Permiso[], super: u.super, nueva: false })} leer={leer} />
        <Comerciales comerciales={comerciales} leer={leer} />
      </div>
      <EditorPersona edicion={editando} cerrar={() => setEditando(null)} guardado={() => { setEditando(null); leer(); }} />
    </div>
  );
}

function Avatar({ nombre }: { nombre: string }) {
  return <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#4E98FF] to-[#2474EA] text-[13px] font-bold text-white">{(nombre || "?").slice(0, 1).toUpperCase()}</span>;
}

function Personas({ personas, editar, leer }: { personas: Usuario[] | null; editar: (u: Usuario) => void; leer: () => void }) {
  const { correo: yo } = useSesion();
  const sacar = async (u: Usuario) => {
    if (confirm(`¿Sacar a ${u.nombre} (${u.correo})? Ya no va a poder entrar al panel.`) && await enviar(`/api/usuarios?correo=${encodeURIComponent(u.correo)}`, "DELETE")) leer();
  };
  return (
    <section className="vidrio p-5">
      <h2 className="text-[17px] font-semibold">Personas</h2>
      <p className="mt-0.5 text-[13px] text-tinta/55">Entran con su correo y su clave. La primera vez les llega un código para crearla.</p>
      <ul className="mt-3 divide-y divide-capa/[0.07]">
        {personas === null && [0, 1, 2, 3].map((i) => <li key={i} className="flex items-center gap-3 py-3"><Esqueleto className="h-9 w-9 !rounded-full" /><div className="flex-1"><Esqueleto className="h-3.5 w-32" /><Esqueleto className="mt-2 h-3 w-48" /></div></li>)}
        {personas?.map((u) => (
          <li key={u.correo} className="flex items-center gap-3 py-3">
            <Avatar nombre={u.nombre} />
            <button className="min-w-0 flex-1 text-left" onClick={() => editar(u)}>
              <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                {u.nombre}
                {u.cargo && <span className="chip bg-capa/[0.06] text-tinta/60">{u.cargo}</span>}
                {u.super && <span className="chip inline-flex items-center gap-1 bg-acento/[0.13] text-acento"><ShieldCheck size={12} /> Superadmin</span>}
              </div>
              <div className="truncate text-[12.5px] text-tinta/50">{u.correo}{!u.tieneClave && <span className="text-tinta/40"> · todavía no crea su clave</span>}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {u.super ? <span className="text-[12px] text-tinta/50">Puede todo</span>
                  : u.permisos.length ? PERMISOS.filter((p) => u.permisos.includes(p.clave)).map((p) => <span key={p.clave} className="chip bg-capa/[0.045] !font-medium text-tinta/55">{p.nombre}</span>)
                    : <span className="text-[12px] text-aviso">Sin permisos</span>}
              </div>
            </button>
            <button className="boton !h-9 !w-9 !px-0 text-tinta/55" onClick={() => editar(u)} title="Editar permisos" aria-label={`Editar a ${u.nombre}`}><Pencil size={15} /></button>
            {u.correo !== yo && <button className="boton !h-9 !w-9 !px-0 text-tinta/55 hover:!text-malo" onClick={() => sacar(u)} title="Sacar del panel" aria-label={`Sacar a ${u.nombre}`}><Trash2 size={15} /></button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function EditorPersona({ edicion, cerrar, guardado }: { edicion: Edicion | null; cerrar: () => void; guardado: () => void }) {
  const [e, setE] = useState<Edicion | null>(edicion);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setE(edicion), [edicion]);
  if (!e) return <Modal abierto={false} cerrar={cerrar} titulo="">{null}</Modal>;
  const plantilla = Object.entries(PLANTILLAS).find(([, ps]) => ps.length === e.permisos.length && ps.every((p) => e.permisos.includes(p)))?.[0];
  // "sin validación" solo tiene sentido para quien anota como comercial: se va con esa casilla
  const alternar = (p: Permiso, v: boolean) => setE({ ...e, permisos: v ? [...e.permisos, p] : e.permisos.filter((x) => x !== p && !(p === "comercial" && x === "sinValidar")) });

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!e) return;
    setGuardando(true);
    if (await enviar("/api/usuarios", "POST", e)) guardado();
    setGuardando(false);
  }

  return (
    <Modal abierto={!!edicion} cerrar={cerrar} titulo={e.nueva ? (edicion?.correo ? `Aprobar a ${edicion.nombre}` : "Agregar persona") : `Permisos de ${e.nombre}`} ancho="max-w-2xl">
      <form onSubmit={guardar} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="etiqueta">Correo</label>
            <input className="campo" type="email" required disabled={!e.nueva || !!edicion?.correo} placeholder="nombre@alzatec.com" value={e.correo} onChange={(x) => setE({ ...e, correo: x.target.value })} />
          </div>
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" required placeholder="Cómo se va a ver en el panel" value={e.nombre} onChange={(x) => setE({ ...e, nombre: x.target.value })} />
          </div>
        </div>

        <div>
          <div className="etiqueta">Empezar desde</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(PLANTILLAS).map(([nombre, ps]) => (
              <button key={nombre} type="button" onClick={() => setE({ ...e, cargo: nombre, permisos: [...ps] })}
                className={`boton !h-9 text-[13px] ${plantilla === nombre ? "!border-acento/50 !bg-acento/[0.12] !text-acento" : ""}`}>{nombre}</button>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-tinta/45">Marca lo típico de ese puesto; después puedes cambiar cualquier casilla.</p>
        </div>

        <div className={`grid gap-4 sm:grid-cols-2 ${e.super ? "pointer-events-none opacity-45" : ""}`}>
          {(["Ver", "Hacer"] as const).map((g) => (
            <div key={g} className="rounded-2xl border border-capa/[0.08] bg-capa/[0.03] p-3.5">
              <div className="etiqueta">{g === "Ver" ? "Qué ve" : "Qué puede hacer"}</div>
              <div className="space-y-2.5">
                {PERMISOS.filter((p) => p.grupo === g && (p.clave !== "sinValidar" || e.permisos.includes("comercial"))).map((p) => (
                  <div key={p.clave} className={p.clave === "sinValidar" ? "ml-7 border-l-2 border-violet-400/40 pl-3" : ""}>
                    <Casilla marcada={e.super || e.permisos.includes(p.clave)} cambiar={(v) => alternar(p.clave, v)} detalle={p.detalle}>{p.nombre}</Casilla>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="etiqueta">Cargo (opcional)</label>
            <input className="campo" placeholder="Bodega, Despachos…" value={e.cargo} onChange={(x) => setE({ ...e, cargo: x.target.value })} />
          </div>
          <div className="flex items-end pb-1.5">
            <Casilla marcada={e.super} cambiar={(v) => setE({ ...e, super: v })} detalle="Puede todo, aprueba personas y da permisos">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-acento" /> Superadministrador</span>
            </Casilla>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-capa/[0.07] pt-4">
          <span className="flex items-center gap-1.5 text-[12.5px] text-tinta/45"><KeyRound size={14} /> {e.nueva ? "Le llega un correo avisándole que ya puede entrar." : "Los cambios valen de inmediato."}</span>
          <div className="flex gap-2">
            <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
            <button className="boton-primario" disabled={guardando}>{guardando ? "Guardando…" : e.nueva ? "Dar acceso" : "Guardar"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function Comerciales({ comerciales, leer }: { comerciales: Comercial[]; leer: () => void }) {
  const vacio: Comercial = { codigo: "", nombre: "", correo: "" };
  const [c, setC] = useState<Comercial>(vacio);
  const [editando, setEditando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (await enviar("/api/comerciales", "POST", c)) { setC(vacio); setEditando(false); leer(); }
  }
  const borrar = async (x: Comercial) => {
    if (confirm(`¿Borrar a ${x.nombre} (${x.codigo})? Los camiones que ya tienen ${x.codigo} lo conservan.`) && await enviar(`/api/comerciales?codigo=${x.codigo}`, "DELETE")) leer();
  };

  return (
    <section className="vidrio p-5">
      <h2 className="text-[17px] font-semibold">Comerciales</h2>
      <p className="mt-0.5 text-[13px] text-tinta/55">El código es el de la pizarra (MR, MJD, PG). Con su correo, el agente reconoce al comercial cuando va en un correo y lo anota solo en el camión.</p>

      <form onSubmit={guardar} className="mt-4 grid grid-cols-[90px_1fr] gap-3 rounded-2xl border border-capa/[0.08] bg-capa/[0.03] p-3.5">
        <div>
          <label className="etiqueta">Código</label>
          <input className="campo font-mono uppercase" required maxLength={6} placeholder="MR" value={c.codigo} disabled={editando}
            onChange={(e) => setC({ ...c, codigo: e.target.value.toUpperCase() })} />
        </div>
        <div>
          <label className="etiqueta">Nombre</label>
          <input className="campo" required placeholder="Nombre y apellido" value={c.nombre} onChange={(e) => setC({ ...c, nombre: e.target.value })} />
        </div>
        <div className="col-span-2">
          <label className="etiqueta">Correo</label>
          <input className="campo" type="email" placeholder="nombre@alzatec.com (opcional)" value={c.correo} onChange={(e) => setC({ ...c, correo: e.target.value })} />
        </div>
        <div className="col-span-2 flex justify-end gap-2">
          {editando && <button type="button" className="boton" onClick={() => { setC(vacio); setEditando(false); }}>Cancelar</button>}
          <button className="boton-primario">{editando ? "Guardar cambios" : "Agregar comercial"}</button>
        </div>
      </form>

      <ul className="mt-4 divide-y divide-capa/[0.07]">
        {comerciales.map((x) => (
          <li key={x.codigo} className="flex items-center gap-3 py-3">
            <span className="chip min-w-[46px] justify-center bg-capa/[0.06] font-mono text-[12.5px] text-tinta/70">{x.codigo}</span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{x.nombre}</div>
              <div className={`truncate text-[12.5px] ${x.correo ? "text-tinta/50" : "text-aviso"}`}>{x.correo || "Sin correo: no se reconoce solo"}</div>
            </div>
            <button className="boton !h-9 !w-9 !px-0 text-tinta/55" onClick={() => { setC({ ...x }); setEditando(true); }} title="Editar" aria-label={`Editar ${x.nombre}`}><Pencil size={15} /></button>
            <button className="boton !h-9 !w-9 !px-0 text-tinta/55 hover:!text-malo" onClick={() => borrar(x)} title="Borrar" aria-label={`Borrar ${x.nombre}`}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
