"use client";
import { useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
import { Modal } from "./ui";
import type { Correo } from "@/lib/tipos";

export default function ModalCorreo({ uid, cerrar }: { uid: string | null; cerrar: () => void }) {
  const [correo, setCorreo] = useState<Correo | null | "no">(null);
  useEffect(() => {
    if (!uid) return;
    setCorreo(null);
    fetch(`/api/correos/${uid}`).then(async (r) => setCorreo(r.ok ? await r.json() : "no"));
  }, [uid]);
  return (
    <Modal abierto={!!uid} cerrar={cerrar} titulo="Correo" ancho="max-w-3xl">
      {correo === null && <div className="py-10 text-center text-tinta/50">Cargando…</div>}
      {correo === "no" && <div className="py-10 text-center text-tinta/50">No está la copia de este correo.</div>}
      {correo && correo !== "no" && (
        <div>
          <div className="mb-3 text-base font-semibold">{correo.asunto}</div>
          <div className="mb-4 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm text-tinta/65">
            <span>De</span><span className="text-tinta/85">{correo.de}</span>
            <span>Para</span><span>{correo.para}</span>
            {correo.cc && (<><span>CC</span><span>{correo.cc}</span></>)}
            <span>Fecha</span><span>{correo.fecha}</span>
          </div>
          {correo.adjuntos && <div className="mb-3 flex items-center gap-2 text-sm text-tinta/60"><Paperclip size={14} />{correo.adjuntos}</div>}
          <pre className="whitespace-pre-wrap rounded-xl border border-capa/10 bg-capa/[0.04] p-4 font-sans text-[13.5px] leading-relaxed text-tinta/85">{correo.texto}</pre>
        </div>
      )}
    </Modal>
  );
}
