"use client";
import { useEffect, useState } from "react";
import { Construction, Send } from "lucide-react";
import { Modal } from "./ui";
import { useSesion } from "./Sesion";
import { largo } from "@/lib/fechas";
import type { Camion, Comercial, Correo } from "@/lib/tipos";

const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const nuestro = (c: string) => c.toLowerCase().endsWith("@alzatec.com");

/** El envío directo necesita una casilla propia para confirmaciones (todavía no existe). Mientras tanto, "Enviar"
 *  avisa que falta y ofrece abrir el correo ya escrito en el correo de quien agenda o copiar el texto. */
const ENVIO_ACTIVO = false;

export type ParaConfirmar = Pick<Camion, "tipo" | "cliente" | "obra" | "cotizacion" | "fecha" | "hora" | "uid"> & Partial<Camion>;

/** "Enviar confirmación por correo": el correo del cliente y el mensaje con día, hora, obra, cotización y toneladas. */
export default function ConfirmarCliente({ camion, uidCorreo, cerrar }: { camion: ParaConfirmar | null; uidCorreo?: string; cerrar: () => void }) {
  const { quien } = useSesion();
  const [para, setPara] = useState("");
  const [cc, setCc] = useState("");
  const [asunto, setAsunto] = useState("");
  const [texto, setTexto] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [aviso, setAviso] = useState(false);

  useEffect(() => {
    if (!camion) return;
    setCopiado(false); setAviso(false);
    const uid = uidCorreo || camion.uid;
    const despacho = camion.tipo === "Despacho";
    const cot = camion.cotizacion ? ` N° ${camion.cotizacion}` : "";
    setAsunto(`Confirmación de ${despacho ? "despacho" : "devolución"} – ${[camion.cliente, camion.obra].filter(Boolean).join(" – ")}${cot ? ` – Cotización${cot}` : ""}`);
    const lineas = [
      `Día: ${camion.fecha ? largo(camion.fecha) : "por confirmar"}`,
      `Hora: ${camion.hora || "por confirmar"}`,
      ...(camion.toneladas ? [`Carga: ${camion.toneladas.toLocaleString("es-CL")} t aprox.`] : []),
      ...(camion.obra ? [`Obra: ${camion.obra}`] : []),
    ];
    setTexto([
      "Estimados:", "",
      despacho
        ? `Confirmamos el despacho ${cot ? `de la cotización${cot} ` : ""}de ${camion.cliente || "su empresa"}:`
        : `Confirmamos la recepción en nuestra bodega de la devolución de ${camion.cliente || "su empresa"}${cot ? ` (cotización${cot})` : ""}:`,
      "", ...lineas.map((l) => `  ${l}`), "",
      "Si hay algún cambio, por favor avísennos respondiendo este correo.", "",
      "Saludos,", quien, "Alzatec",
    ].join("\n"));
    setPara(""); setCc("");
    Promise.all([
      uid ? fetch(`/api/correos/${uid}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
      fetch("/api/comerciales").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]).then(([c, comerciales]: [Correo | null, Comercial[]]) => {
      if (c) {
        const clientes = [...new Set([c.de, c.para, c.cc].join(" ").match(CORREO) || [])].map((x) => x.toLowerCase()).filter((x) => !nuestro(x));
        setPara(clientes.join(", "));
      }
      const v = comerciales.find((x) => x.codigo === camion.vendedor)?.correo;
      if (v) setCc(v);
    });
  }, [camion, uidCorreo, quien]);

  const mailto = `mailto:${encodeURIComponent(para).replace(/%2C/g, ",").replace(/%20/g, "")}?${[cc && `cc=${encodeURIComponent(cc)}`, `subject=${encodeURIComponent(asunto)}`, `body=${encodeURIComponent(texto)}`].filter(Boolean).join("&")}`;

  async function copiar() {
    try { await navigator.clipboard.writeText(`Para: ${para}\n${cc ? `CC: ${cc}\n` : ""}Asunto: ${asunto}\n\n${texto}`); setCopiado(true); } catch { /* sin permiso de portapapeles */ }
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!ENVIO_ACTIVO) setAviso(true);
  }

  return (
    <Modal abierto={!!camion} cerrar={cerrar} titulo="Enviar confirmación por correo" ancho="max-w-2xl">
      <form onSubmit={enviar} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="etiqueta">Correo del cliente</label><input className="campo" required placeholder="cliente@empresa.cl" value={para} onChange={(e) => setPara(e.target.value)} /></div>
          <div><label className="etiqueta">Copia (opcional)</label><input className="campo" placeholder="comercial" value={cc} onChange={(e) => setCc(e.target.value)} /></div>
        </div>
        {!para && <p className="-mt-1 text-[12.5px] text-tinta/50">No encontré el correo del cliente en el correo original: escríbelo.</p>}
        <div><label className="etiqueta">Asunto</label><input className="campo" value={asunto} onChange={(e) => setAsunto(e.target.value)} /></div>
        <div><label className="etiqueta">Mensaje</label><textarea className="campo min-h-[210px] font-[inherit] leading-relaxed" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        {aviso && (
          <div className="flex items-start gap-2.5 rounded-[14px] border border-aviso/40 bg-aviso/[0.12] p-3 text-[13.5px] text-tinta/80">
            <Construction size={17} className="mt-0.5 shrink-0 text-aviso" />
            <div>
              <b className="text-aviso">Todavía no se puede usar: Lorenzo lo está desarrollando.</b>
              <div className="mt-1 text-tinta/65">Mientras tanto puedes{" "}
                <a className="font-semibold text-acento underline underline-offset-2" href={mailto}>abrirlo ya escrito en tu correo</a>{" "}o{" "}
                <button type="button" className="font-semibold text-acento underline underline-offset-2" onClick={copiar}>{copiado ? "copiado ✓" : "copiar el texto"}</button>.
              </div>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton-primario"><Send size={15} />Enviar</button>
        </div>
      </form>
    </Modal>
  );
}
