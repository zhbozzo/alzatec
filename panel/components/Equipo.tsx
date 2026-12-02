"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import Encabezado from "./Encabezado";
import { useSesion } from "./Sesion";
import { ROLES, type Comercial, type Rol, type Usuario } from "@/lib/tipos";

const QUE_HACE: Record<Rol, string> = {
  bodega: "Pizarra completa: agrega camiones y marca si llegaron",
  despachos: "Sus pendientes de despacho y agenda despachos",
  devoluciones: "Sus pendientes de devolución y agenda devoluciones",
  gerencia: "Ve todo y los reportes, no cambia nada",
  admin: "Cambia todo y puede ver como otro perfil",
};
const ROLES_LISTA = Object.keys(ROLES) as Rol[];

async function enviar(url: string, metodo: string, cuerpo?: unknown) {
  const r = await fetch(url, { method: metodo, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (!r.ok) { alert((await r.json().catch(() => ({}))).error || "No se pudo guardar"); return false; }
  return true;
}

/** Equipo (solo superadministradores): quién entra al panel con qué perfil, y los comerciales de la pizarra. */
export default function Equipo() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [comerciales, setComerciales] = useState<Comercial[]>([]);
  const leer = useCallback(async () => {
    const [u, c] = await Promise.all([fetch("/api/usuarios", { cache: "no-store" }), fetch("/api/comerciales", { cache: "no-store" })]);
    if (u.ok) setUsuarios(await u.json());
    if (c.ok) setComerciales(await c.json());
  }, []);
  useEffect(() => { leer(); }, [leer]);

  return (
    <div className="space-y-5">
      <Encabezado titulo="Equipo" sub="Quién entra al panel y los comerciales de la pizarra. Solo lo ven los superadministradores." />
      <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
        <Personas usuarios={usuarios} leer={leer} />
        <Comerciales comerciales={comerciales} leer={leer} />
      </div>
    </div>
  );
}

function Personas({ usuarios, leer }: { usuarios: Usuario[]; leer: () => void }) {
  const { superadmin } = useSesion();
  const vacio = { correo: "", nombre: "", rol: "despachos" as Rol, super: false };
  const [nuevo, setNuevo] = useState(vacio);
  const [guardando, setGuardando] = useState(false);

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    if (await enviar("/api/usuarios", "POST", nuevo)) { setNuevo(vacio); leer(); }
    setGuardando(false);
  }
  const cambiar = async (u: Usuario, cambios: Partial<Usuario>) => {
    if (await enviar("/api/usuarios", "POST", { ...u, super: !!u.super, ...cambios })) leer();
  };
  const sacar = async (u: Usuario) => {
    if (confirm(`¿Sacar a ${u.nombre} (${u.correo})? Ya no va a poder entrar al panel.`) && await enviar(`/api/usuarios?correo=${encodeURIComponent(u.correo)}`, "DELETE")) leer();
  };

  return (
    <section className="vidrio p-5">
      <h2 className="text-[17px] font-semibold">Personas</h2>
      <p className="mt-0.5 text-[13px] text-tinta/55">Entran con su correo y un código que les llega desde agente@alzatec.com.</p>

      <form onSubmit={agregar} className="mt-4 grid gap-3 rounded-2xl border border-capa/[0.08] bg-capa/[0.03] p-3.5 sm:grid-cols-2">
        <div>
          <label className="etiqueta">Correo</label>
          <input className="campo" type="email" required placeholder="nombre@alzatec.com" value={nuevo.correo} onChange={(e) => setNuevo({ ...nuevo, correo: e.target.value })} />
        </div>
        <div>
          <label className="etiqueta">Nombre</label>
          <input className="campo" required placeholder="Cómo se va a ver en el panel" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="etiqueta">Perfil</label>
          <select className="campo" value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as Rol })}>
            {ROLES_LISTA.map((r) => <option key={r} value={r}>{ROLES[r].nombre}: {QUE_HACE[r]}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 text-[13.5px] text-tinta/75">
          <input type="checkbox" checked={nuevo.super} onChange={(e) => setNuevo({ ...nuevo, super: e.target.checked })} className="h-4 w-4 accent-[#2474EA]" />
          Superadministrador (puede manejar el equipo)
        </label>
        <button className="boton-primario justify-self-end" disabled={guardando}><UserPlus size={16} /> {guardando ? "Agregando…" : "Agregar persona"}</button>
      </form>

      <ul className="mt-4 divide-y divide-capa/[0.07]">
        <AnimatePresence initial={false}>
          {usuarios.map((u) => (
            <motion.li key={u.correo} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#4E98FF] to-[#2474EA] text-[13px] font-bold text-white">{u.nombre.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  {u.nombre}
                  {u.super && <span className="chip inline-flex items-center gap-1 bg-[#2474EA]/[0.12] text-[#1d5fc4] dark:text-[#8db8ff]"><ShieldCheck size={12} /> Superadmin</span>}
                </div>
                <div className="truncate text-[12.5px] text-tinta/50">{u.correo}</div>
              </div>
              <select aria-label={`Perfil de ${u.nombre}`} className="campo !h-9 !w-auto !py-0 text-[13px]" value={u.rol} title={QUE_HACE[u.rol]}
                onChange={(e) => cambiar(u, { rol: e.target.value as Rol })}>
                {ROLES_LISTA.map((r) => <option key={r} value={r}>{ROLES[r].nombre}</option>)}
              </select>
              {superadmin && (
                <button className="boton !h-9 !px-2.5 text-[12.5px]" onClick={() => cambiar(u, { super: !u.super })}
                  title={u.super ? "Quitar superadministrador" : "Hacer superadministrador"}>
                  <ShieldCheck size={15} /> {u.super ? "Quitar super" : "Hacer super"}
                </button>
              )}
              <button className="boton !h-9 !w-9 !px-0 text-tinta/55 hover:!text-malo" onClick={() => sacar(u)} title="Sacar del panel" aria-label={`Sacar a ${u.nombre}`}><Trash2 size={15} /></button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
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
          <input className="campo" required placeholder="Magaly Rojas" value={c.nombre} onChange={(e) => setC({ ...c, nombre: e.target.value })} />
        </div>
        <div className="col-span-2">
          <label className="etiqueta">Correo</label>
          <input className="campo" type="email" placeholder="mrojas@alzatec.com (opcional)" value={c.correo} onChange={(e) => setC({ ...c, correo: e.target.value })} />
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
