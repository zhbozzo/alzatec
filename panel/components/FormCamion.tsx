"use client";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useVendedores } from "./datos";
import { Modal } from "./ui";
import Selector from "./Selector";
import { useSesion } from "./Sesion";
import { HORARIOS, activo, anchoDe, columnaDe } from "@/lib/rampa";
import { FAMILIAS, type Camion, type Tipo } from "@/lib/tipos";

type Props = {
  abierto: boolean;
  cerrar: () => void;
  inicial?: Partial<Camion>;
  titulo: string;
  tiposPermitidos: Tipo[];
  otros: Camion[]; // los camiones ya agendados, para avisar si chocan
  guardar: (c: Partial<Camion>) => Promise<void>;
};

const vacio: Partial<Camion> = { tipo: "Despacho", fecha: "", hora: "", bloques: 1, cliente: "", obra: "", cotizacion: "", oc: "", vendedor: "", familia: "", toneladas: null, camion: "", nota: "" };

export default function FormCamion({ abierto, cerrar, inicial, titulo, tiposPermitidos, otros, guardar }: Props) {
  const VENDEDORES = useVendedores();
  const { puedeEditar, puede } = useSesion();
  const [c, setC] = useState<Partial<Camion>>({ ...vacio, ...inicial });
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (abierto) setC({ ...vacio, tipo: tiposPermitidos[0], ...inicial }); }, [abierto, inicial, tiposPermitidos]);
  const pon = (k: keyof Camion, v: unknown) => setC((x) => ({ ...x, [k]: v }));

  const choque = useMemo(() => {
    if (!c.fecha || !c.hora) return [];
    const col = columnaDe(c.hora), ancho = anchoDe(col, c.bloques || 1);
    return otros.filter((o) => o.id !== c.id && o.fecha === c.fecha && o.tipo === c.tipo && activo(o) && o.hora &&
      columnaDe(o.hora) < col + ancho && col < columnaDe(o.hora) + anchoDe(columnaDe(o.hora), o.bloques));
  }, [c, otros]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    await guardar({ ...c, toneladas: c.toneladas === null || c.toneladas === undefined || Number.isNaN(c.toneladas) ? null : Number(c.toneladas) });
    setGuardando(false);
  }

  return (
    <Modal abierto={abierto} cerrar={cerrar} titulo={titulo}>
      <form onSubmit={enviar} className="grid grid-cols-2 gap-3">
        {!puedeEditar((c.tipo || "Despacho") as Tipo) && puede("comercial") && (
          <p className="col-span-2 rounded-xl border border-violet-400/40 bg-violet-400/[0.1] p-3 text-[13px] text-tinta/75">
            Lo que anotas sale de otro color en la agenda hasta que lo confirme quien agenda o llegue el correo del cliente.
          </p>
        )}
        <div className="col-span-2 flex gap-2">
          {(["Despacho", "Devolución"] as Tipo[]).map((t) => (
            <button type="button" key={t} disabled={!tiposPermitidos.includes(t)} onClick={() => pon("tipo", t)}
              className={`boton flex-1 ${c.tipo === t ? (t === "Despacho" ? "!border-despacho/60 !bg-despacho/25" : "!border-devolucion/60 !bg-devolucion/25") : ""}`}>{t}</button>
          ))}
        </div>
        <div><label className="etiqueta">Fecha</label><input required type="date" className="campo" value={c.fecha || ""} onChange={(e) => pon("fecha", e.target.value)} /></div>
        <div>
          <label className="etiqueta">Hora</label>
          <Selector etiqueta="Hora" valor={c.hora || ""} cambiar={(v) => pon("hora", v)}
            opciones={[{ valor: "", nombre: "Sin hora" }, ...HORARIOS.map((h) => ({ valor: h, nombre: h })),
              ...(c.hora && !HORARIOS.includes(c.hora) ? [{ valor: c.hora, nombre: c.hora }] : [])]} />
        </div>
        <div className="col-span-2"><label className="etiqueta">Cliente</label><input required className="campo" placeholder="EBCO, INARCO…" value={c.cliente || ""} onChange={(e) => pon("cliente", e.target.value)} /></div>
        <div className="col-span-2"><label className="etiqueta">Obra</label><input className="campo" value={c.obra || ""} onChange={(e) => pon("obra", e.target.value)} /></div>
        <div><label className="etiqueta">Cotización</label><input className="campo" placeholder="28870" value={c.cotizacion || ""} onChange={(e) => pon("cotizacion", e.target.value)} /></div>
        <div><label className="etiqueta">OC / EEPP</label><input className="campo" placeholder="OC 1234, EEPP, saldo" value={c.oc || ""} onChange={(e) => pon("oc", e.target.value)} /></div>
        <div>
          <label className="etiqueta">Vendedor</label>
          <Selector etiqueta="Vendedor" valor={c.vendedor || ""} cambiar={(v) => pon("vendedor", v)} anchoMenu={240}
            opciones={[{ valor: "", nombre: "Sin vendedor" }, ...Object.entries(VENDEDORES).map(([k, v]) => ({ valor: k, nombre: v && v !== k ? `${k} · ${v}` : k })),
              ...(c.vendedor && !(c.vendedor in VENDEDORES) ? [{ valor: c.vendedor, nombre: c.vendedor }] : [])]} />
        </div>
        <div>
          <label className="etiqueta">Familia</label>
          <Selector etiqueta="Familia" valor={c.familia || ""} cambiar={(v) => pon("familia", v)}
            opciones={[{ valor: "", nombre: "Sin familia" }, ...Object.entries(FAMILIAS).map(([k, v]) => ({ valor: k, nombre: v }))]} />
        </div>
        <div><label className="etiqueta">Toneladas</label><input type="number" step="0.1" min="0" className="campo" value={c.toneladas ?? ""} onChange={(e) => pon("toneladas", e.target.value === "" ? null : Number(e.target.value))} /></div>
        <div>
          <label className="etiqueta">Tiempo de rampa</label>
          <Selector etiqueta="Tiempo de rampa" valor={c.bloques || 1} cambiar={(v) => pon("bloques", v)}
            opciones={[1, 2, 3, 4].map((n) => ({ valor: n, nombre: n === 1 ? "30 min" : `${n * 30} min (${n / 2} h)`.replace(".5 h", " h y media").replace("(1 h y media)", "(1 h y media)") }))} />
        </div>
        <div className="col-span-2"><label className="etiqueta">Camión</label><input className="campo" placeholder="camión 5 t, rampla, 3/4…" value={c.camion || ""} onChange={(e) => pon("camion", e.target.value)} /></div>
        <div className="col-span-2"><label className="etiqueta">Nota</label><input className="campo" value={c.nota || ""} onChange={(e) => pon("nota", e.target.value)} /></div>
        {choque.length > 0 && (
          <div className="col-span-2 flex items-start gap-2 rounded-xl border border-aviso/40 bg-aviso/10 p-3 text-sm text-aviso">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>A esa hora ya está {choque.map((o) => `${o.cliente} (${o.hora})`).join(", ")}.</span>
          </div>
        )}
        <div className="col-span-2 mt-1 flex justify-end gap-2">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton-primario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
      </form>
    </Modal>
  );
}
