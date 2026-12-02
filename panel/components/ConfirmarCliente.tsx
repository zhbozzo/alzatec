"use client";
import { useEffect, useState } from "react";
import { Copy, Mail, Send } from "lucide-react";
import { Modal } from "./ui";
import { useSesion } from "./Sesion";
import { largo } from "@/lib/fechas";
import type { Camion, Comercial, Correo } from "@/lib/tipos";

const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const nuestro = (c: string) => c.toLowerCase().endsWith("@alzatec.com");

/** Correo de confirmación al cliente (día, hora, obra, cotización). Por ahora se abre ya escrito en el correo de quien
 *  agenda (Outlook) para que lo revise y lo envíe; al enviarlo, la copia llega a agente@ y el camión queda confirmado.
 *  Cuando exista una casilla de confirmaciones, este mismo botón lo podrá enviar solo. */
export default function ConfirmarCliente({ camion, uidCorreo, cerrar }: { camion: Camion | null; uidCorreo?: string; cerrar: () => void }) {
  const { quien } = useSesion();
  const [para, setPara] = useState("");
  const [cc, setCc] = useState("");
  const [asunto, setAsunto] = useState("");
  const [texto, setTexto] = useState("");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!camion) return;
    setCopiado(false);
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
        ? `Confirmamos el despacho de la cotización${cot || ""} de ${camion.cliente || "su empresa"}:`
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

  return (
    <Modal abierto={!!camion} cerrar={cerrar} titulo="Confirmar al cliente" ancho="max-w-2xl">
      <div className="space-y-3">
        <p className="flex items-start gap-2 rounded-[12px] border border-[var(--g-borde)] bg-capa/[0.04] p-3 text-[13px] text-tinta/65">
          <Mail size={15} className="mt-0.5 shrink-0 text-acento" />
          Se abre ya escrito en tu correo para que lo revises y lo envíes tú. Al enviarlo, el agente lo registra solo.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="etiqueta">Para</label><input className="campo" placeholder="correo del cliente" value={para} onChange={(e) => setPara(e.target.value)} /></div>
          <div><label className="etiqueta">CC</label><input className="campo" placeholder="comercial (opcional)" value={cc} onChange={(e) => setCc(e.target.value)} /></div>
        </div>
        <div><label className="etiqueta">Asunto</label><input className="campo" value={asunto} onChange={(e) => setAsunto(e.target.value)} /></div>
        <div><label className="etiqueta">Mensaje</label><textarea className="campo min-h-[230px] font-[inherit] leading-relaxed" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        {!para && <p className="text-[12.5px] text-aviso">No encontré el correo del cliente: escríbelo en "Para".</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" className="boton" onClick={copiar}><Copy size={15} />{copiado ? "Copiado" : "Copiar texto"}</button>
          <a className={`boton-primario ${para ? "" : "pointer-events-none opacity-50"}`} href={mailto} onClick={() => setTimeout(cerrar, 300)}><Send size={15} />Abrir en mi correo</a>
        </div>
      </div>
    </Modal>
  );
}
