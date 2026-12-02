"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Mail } from "lucide-react";

/** Entrada: el correo de Alzatec y un código de 6 dígitos que llega desde agente@alzatec.com. */
export default function Entrar() {
  const [paso, setPaso] = useState<"correo" | "codigo">("correo");
  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function pedir(e: React.FormEvent) {
    e.preventDefault(); setEnviando(true); setError("");
    await fetch("/api/entrar", { method: "POST", body: JSON.stringify({ correo }) });
    setEnviando(false); setPaso("codigo");
  }
  async function revisar(e: React.FormEvent) {
    e.preventDefault(); setEnviando(true); setError("");
    const r = await fetch("/api/entrar/codigo", { method: "POST", body: JSON.stringify({ correo, codigo }) });
    const d = await r.json();
    if (r.ok) location.href = d.inicio; else { setError(d.error); setEnviando(false); }
  }

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} className="vidrio w-full max-w-[400px] p-7">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-[13px] bg-gradient-to-b from-[#f2545d] to-[#c4242e] text-[18px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_8px_18px_-8px_rgba(226,52,62,.7)]">A</span>
          <div>
            <div className="text-[19px] font-bold leading-tight">Agenda de camiones</div>
            <div className="text-[13px] text-tinta/50">Alzatec</div>
          </div>
        </div>
        <AnimatePresence mode="wait">
          {paso === "correo" ? (
            <motion.form key="c" onSubmit={pedir} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="space-y-4">
              <div>
                <label className="etiqueta" htmlFor="correo">Tu correo</label>
                <input id="correo" type="email" required autoFocus className="campo" placeholder="nombre@alzatec.com" value={correo} onChange={(e) => setCorreo(e.target.value)} />
              </div>
              <button className="boton-primario w-full !h-11" disabled={enviando}>{enviando ? "Enviando…" : <>Recibir código <ArrowRight size={16} /></>}</button>
              <p className="text-[12.5px] text-tinta/45">Te llega un código de 6 dígitos desde agente@alzatec.com. No hay contraseñas.</p>
            </motion.form>
          ) : (
            <motion.form key="k" onSubmit={revisar} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--g-borde)] bg-capa/[0.04] p-3 text-[13.5px] text-tinta/70">
                <Mail size={16} className="mt-0.5 shrink-0 text-acento" />
                <span>Si <b className="text-tinta">{correo}</b> tiene acceso, le llegó un código. Revisa también spam.</span>
              </div>
              <div>
                <label className="etiqueta" htmlFor="codigo">Código</label>
                <input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus
                  className="campo !h-14 text-center text-[26px] font-semibold tracking-[0.5em]" value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} />
              </div>
              {error && <p className="text-[13px] font-medium text-malo">{error}</p>}
              <button className="boton-primario w-full !h-11" disabled={enviando || codigo.length < 6}>{enviando ? "Entrando…" : "Entrar"}</button>
              <button type="button" className="w-full text-[13px] font-semibold text-tinta/50 hover:text-tinta" onClick={() => { setPaso("correo"); setCodigo(""); setError(""); }}>Usar otro correo</button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </main>
  );
}
