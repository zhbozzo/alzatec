"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarPlus, CheckCheck, ChevronDown, Mail } from "lucide-react";
import Encabezado from "./Encabezado";
import FormCamion from "./FormCamion";
import Segmento, { TIPOS_OPCIONES } from "./Segmento";
import ModalCorreo from "./ModalCorreo";
import ConfirmarCliente, { type ParaConfirmar } from "./ConfirmarCliente";
import { useCamiones, usePendientes } from "./datos";
import { useSesion } from "./Sesion";
import { Modal, TarjetasCargando, TipoChip, Vacio } from "./ui";
import { hoyChile, sumarDias } from "@/lib/fechas";
import { FALTA, type Camion, type Pendiente, type Tipo } from "@/lib/tipos";
import { agrupar, type Grupo } from "@/lib/grupos";

const MOTIVOS = ["Se confirmó por teléfono o WhatsApp", "Ya estaba en la agenda", "El cliente no lo va a retirar", "Otro"];

/** Lo que el cliente pidió y todavía nadie confirmó. Se cierra al agendarlo o a mano. */
export default function Pendientes() {
  const { tiposEdita, tipoInicial, puedeEditar } = useSesion();
  const { pendientes, cambiar, cargando } = usePendientes();
  const hoy = hoyChile();
  const { camiones, crear } = useCamiones(sumarDias(hoy, -7), sumarDias(hoy, 60));
  const [ver, setVer] = useState<"abierto" | "cerrado">("abierto");
  const [tipo, setTipo] = useState<Tipo | "Todos">(tipoInicial);
  const [agendar, setAgendar] = useState<Grupo | null>(null);
  const [cerrar, setCerrar] = useState<Grupo | null>(null);
  const [verViejos, setVerViejos] = useState(false);
  const [verMuyViejos, setVerMuyViejos] = useState(false);
  const [confirmar, setConfirmar] = useState<{ camion: ParaConfirmar; uid: string } | null>(null);
  const [correo, setCorreo] = useState<string | null>(null);

  const grupos = useMemo(() => agrupar(pendientes.filter((p) => p.estado === ver && (tipo === "Todos" || p.tipo === tipo))), [pendientes, ver, tipo]);
  const dosSemanas = sumarDias(hoy, -14), unMes = sumarDias(hoy, -30);
  const recientes = grupos.filter((g) => g.ultimo.fecha.slice(0, 10) >= dosSemanas);
  const viejos = grupos.filter((g) => g.ultimo.fecha.slice(0, 10) < dosSemanas && g.ultimo.fecha.slice(0, 10) >= unMes);
  const muyViejos = grupos.filter((g) => g.ultimo.fecha.slice(0, 10) < unMes);
  const abiertos = agrupar(pendientes.filter((p) => p.estado === "abierto" && (tipo === "Todos" || p.tipo === tipo))).length;
  // agendar o cerrar un pedido cierra todos sus correos
  const cerrarGrupo = async (g: Grupo, cierre: string) => { for (const p of g.todos) await cambiar(p.id, { estado: "cerrado", cierre }); };

  return (
    <div className="space-y-4">
      <Encabezado titulo="Pendientes por confirmar" sub={<><span className="cifra text-tinta/70">{abiertos}</span> pedidos abiertos: el cliente pidió un despacho o devolución y todavía no tiene día y hora confirmados. Los correos del mismo pedido van juntos.</>}>
        <Segmento opciones={TIPOS_OPCIONES} valor={tipo} cambiar={setTipo} />
        <Segmento opciones={[{ valor: "abierto" as const, nombre: "Abiertos" }, { valor: "cerrado" as const, nombre: "Cerrados" }]} valor={ver} cambiar={setVer} />
      </Encabezado>

      {cargando && !grupos.length && <TarjetasCargando n={6} alto="h-[170px]" />}
      {!cargando && !grupos.length && <Vacio>{ver === "abierto" ? "No hay pendientes abiertos." : "No hay pendientes cerrados."}</Vacio>}
      <Lista grupos={recientes} edita={puedeEditar} setAgendar={setAgendar} setCerrar={setCerrar} setCorreo={setCorreo} reabrir={(g) => g.todos.forEach((p) => cambiar(p.id, { estado: "abierto", cierre: "" }))} />
      {viejos.length > 0 && (
        <>
          <button className="boton w-full justify-center" onClick={() => setVerViejos(!verViejos)}>
            <ChevronDown size={15} className={`transition-transform ${verViejos ? "rotate-180" : ""}`} />
            {verViejos ? "Ocultar" : "Ver"} {viejos.length} {viejos.length === 1 ? "pedido" : "pedidos"} de hace más de 2 semanas
          </button>
          {verViejos && <Lista grupos={viejos} edita={puedeEditar} setAgendar={setAgendar} setCerrar={setCerrar} setCorreo={setCorreo} reabrir={(g) => g.todos.forEach((p) => cambiar(p.id, { estado: "abierto", cierre: "" }))} />}
        </>
      )}
      {muyViejos.length > 0 && (
        <>
          <button className="boton w-full justify-center" onClick={() => setVerMuyViejos(!verMuyViejos)}>
            <ChevronDown size={15} className={`transition-transform ${verMuyViejos ? "rotate-180" : ""}`} />
            {verMuyViejos ? "Ocultar" : "Ver"} {muyViejos.length} {muyViejos.length === 1 ? "pedido" : "pedidos"} sin resolver hace más de un mes
          </button>
          {verMuyViejos && <Lista grupos={muyViejos} edita={puedeEditar} setAgendar={setAgendar} setCerrar={setCerrar} setCorreo={setCorreo} reabrir={(g) => g.todos.forEach((p) => cambiar(p.id, { estado: "abierto", cierre: "" }))} />}
        </>
      )}

      <FormCamion abierto={!!agendar} cerrar={() => setAgendar(null)} titulo="Agendar pendiente" otros={camiones}
        tiposPermitidos={tiposEdita.length ? tiposEdita : ["Despacho"]}
        inicial={agendar ? { tipo: agendar.ultimo.tipo, cliente: agendar.ultimo.cliente, obra: agendar.ultimo.obra, cotizacion: agendar.ultimo.cotizacion, fecha: fechaDe(agendar.ultimo.fechaPropuesta), hora: horaDe(agendar.ultimo.fechaPropuesta) } : undefined}
        guardar={async (c: Partial<Camion>) => {
          const nuevo = await crear(c);
          if (nuevo && agendar) await cerrarGrupo(agendar, `agendado para el ${nuevo.fecha}${nuevo.hora ? " a las " + nuevo.hora : ""}`);
          if (nuevo && agendar) setConfirmar({ camion: nuevo, uid: agendar.ultimo.uid });
          setAgendar(null);
        }} />
      <Modal abierto={!!cerrar} cerrar={() => setCerrar(null)} titulo="Cerrar pendiente">
        <p className="mb-3 text-sm text-tinta/65">¿Por qué se cierra sin agendarlo aquí?</p>
        <div className="grid gap-2">
          {MOTIVOS.map((m) => <button key={m} className="boton justify-start" onClick={async () => { if (cerrar) await cerrarGrupo(cerrar, m); setCerrar(null); }}>{m}</button>)}
        </div>
      </Modal>
      <ModalCorreo uid={correo} cerrar={() => setCorreo(null)} />
      <ConfirmarCliente camion={confirmar?.camion || null} uidCorreo={confirmar?.uid} cerrar={() => setConfirmar(null)} />
    </div>
  );
}

type PropsLista = { grupos: Grupo[]; edita: (t: Tipo) => boolean; setAgendar: (g: Grupo) => void; setCerrar: (g: Grupo) => void; setCorreo: (uid: string) => void; reabrir: (g: Grupo) => void };

function Lista({ grupos, edita, setAgendar, setCerrar, setCorreo, reabrir }: PropsLista) {
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <AnimatePresence initial={false}>
        {grupos.slice(0, 150).map((g) => <Tarjeta key={g.clave} g={g} edita={edita} setAgendar={setAgendar} setCerrar={setCerrar} setCorreo={setCorreo} reabrir={reabrir} />)}
      </AnimatePresence>
    </div>
  );
}

function Tarjeta({ g, edita, setAgendar, setCerrar, setCorreo, reabrir }: Omit<PropsLista, "grupos"> & { g: Grupo }) {
  const [abierto, setAbierto] = useState(false);
  const p = g.ultimo;
  const puede = edita(p.tipo);
  const falta = [...new Set(g.todos.flatMap((x) => x.falta))];
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} className="vidrio p-4 transition-colors hover:border-capa/[0.12]">
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-tinta/40">
        <TipoChip tipo={p.tipo} />
        <span>{p.fecha.replace("T", " ")}</span>
        {p.cotizacion && <span>· cot. {p.cotizacion}</span>}
      </div>
      <div className="text-[15px] font-semibold tracking-tight">{p.cliente || p.asunto}{p.obra && <span className="font-normal text-tinta/45"> · {p.obra}</span>}</div>
      <div className="my-1.5 flex flex-wrap gap-1">
        {p.falta.map((f) => <span key={f} className="chip bg-aviso/[0.12] text-aviso">{FALTA[f] || f}</span>)}
        {p.fechaPropuesta && <span className="chip bg-capa/[0.06] text-tinta/60">propuesto: {p.fechaPropuesta}</span>}
      </div>
      <p className="line-clamp-3 text-[13px] leading-relaxed text-tinta/60">{p.resumen}</p>
      {p.estado === "cerrado" && <p className="mt-2 text-xs text-ok">Cerrado: {p.cierre}</p>}
      {g.todos.length > 1 && (
        <div className="mt-2">
          <button className="flex items-center gap-1 text-[12.5px] font-medium text-despacho-tinta" onClick={() => setAbierto(!abierto)}>
            <ChevronDown size={14} className={`transition-transform ${abierto ? "rotate-180" : ""}`} />
            {g.todos.length - 1} {g.todos.length === 2 ? "correo anterior" : "correos anteriores"} del mismo pedido{falta.length > p.falta.length ? " (antes también faltaba algo más)" : ""}
          </button>
          {abierto && (
            <ul className="mt-2 space-y-2 border-l-2 border-capa/[0.08] pl-3">
              {g.todos.slice(1).map((x) => (
                <li key={x.id} className="text-[12.5px] text-tinta/60">
                  <span className="text-tinta/40">{x.fecha.replace("T", " ")}</span> · {x.resumen}
                  {x.uid && <button className="ml-1.5 font-medium text-despacho-tinta" onClick={() => setCorreo(x.uid)}>ver correo</button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {puede && p.estado === "abierto" && <button className="boton-primario" onClick={() => setAgendar(g)}><CalendarPlus size={15} />Agendar y confirmar</button>}
        {puede && p.estado === "abierto" && <button className="boton" onClick={() => setCerrar(g)}><CheckCheck size={15} />Cerrar</button>}
        {puede && p.estado === "cerrado" && <button className="boton" onClick={() => reabrir(g)}>Reabrir</button>}
        {p.uid && <button className="boton" onClick={() => setCorreo(p.uid)}><Mail size={15} />Ver correo</button>}
      </div>
    </motion.div>
  );
}

function fechaDe(texto: string) {
  const m = texto.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (!m) return "";
  const a = m[3].length === 2 ? "20" + m[3] : m[3];
  return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}
function horaDe(texto: string) {
  const m = texto.match(/(\d{1,2})[:.](\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}
