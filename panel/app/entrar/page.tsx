"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Mail, UserPlus } from "lucide-react";

type Paso = "correo" | "clave" | "codigo" | "solicitud" | "pedida";

/** Entrada: correo y clave. La primera vez (o con "olvidé mi clave") llega un código a su correo para crear la clave.
 *  Un correo que nadie autorizó puede pedir acceso: les llega a los superadministradores. */
export default function Entrar() {
  const [paso, setPaso] = useState<Paso>("correo");
  const [correo, setCorreo] = useState("");
  const [nombre, setNombre] = useState("");
  const [clave, setClave] = useState("");
  const [codigo, setCodigo] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [nueva, setNueva] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("fuera")) setAviso("Tu acceso al panel ya no está activo. Si crees que es un error, pide acceso de nuevo.");
  }, []);

  async function llamar(url: string, cuerpo: object) {
    setEnviando(true); setError("");
    try {
      const r = await fetch(url, { method: "POST", body: JSON.stringify(cuerpo) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || "Algo falló. Prueba de nuevo."); return null; }
      return d;
    } catch {
      setError("No hay conexión. Prueba de nuevo.");
      return null;
    } finally { setEnviando(false); }
  }
  const ir = (p: Paso) => { setPaso(p); setError(""); setClave(""); setCodigo(""); setVer(false); };

  async function seguir(e: React.FormEvent, olvide = false) {
    e.preventDefault();
    const d = await llamar("/api/entrar", { correo, olvide });
    if (!d) return;
    setNombre(d.nombre || "");
    if (d.paso === "codigo") { setNueva(!!d.nueva); ir("codigo"); }
    else if (d.paso === "solicitud") ir(d.yaPedida ? "pedida" : "solicitud");
    else ir(d.paso);
  }
  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const d = await llamar("/api/entrar/clave", { correo, clave });
    if (d) location.href = d.inicio;
  }
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const d = await llamar("/api/entrar/codigo", { correo, codigo, clave });
    if (d) location.href = d.inicio;
  }
  async function pedir(e: React.FormEvent) {
    e.preventDefault();
    if (await llamar("/api/solicitud", { correo, nombre, mensaje })) ir("pedida");
  }

  const campoClave = (etiqueta: string, auto: string) => (
    <div>
      <label className="etiqueta" htmlFor="clave">{etiqueta}</label>
      <div className="relative">
        <input id="clave" type={ver ? "text" : "password"} required autoComplete={auto} className="campo !pr-11" value={clave}
          autoFocus={paso === "clave"} onChange={(e) => setClave(e.target.value)} />
        <button type="button" onClick={() => setVer(!ver)} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-tinta/45 hover:text-tinta"
          aria-label={ver ? "Ocultar clave" : "Mostrar clave"}>{ver ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      </div>
    </div>
  );
  const volver = (
    <button type="button" className="flex w-full items-center justify-center gap-1.5 text-[13px] font-semibold text-tinta/50 hover:text-tinta" onClick={() => ir("correo")}>
      <ArrowLeft size={14} /> Usar otro correo
    </button>
  );
  const anim = { initial: { opacity: 0, x: 12 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -12 }, transition: { duration: 0.2 } };

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} className="vidrio w-full max-w-[410px] p-7">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-[13px] bg-gradient-to-b from-[#f2545d] to-[#c4242e] text-[18px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_8px_18px_-8px_rgba(226,52,62,.7)]">A</span>
          <div>
            <div className="text-[19px] font-bold leading-tight">Agenda de camiones</div>
            <div className="text-[13px] text-tinta/50">Alzatec</div>
          </div>
        </div>
        {aviso && paso === "correo" && <p className="mb-4 rounded-[12px] border border-aviso/30 bg-aviso/10 p-3 text-[13px] text-aviso">{aviso}</p>}
        <AnimatePresence mode="wait">
          {paso === "correo" && (
            <motion.form key="correo" {...anim} onSubmit={(e) => seguir(e)} className="space-y-4">
              <div>
                <label className="etiqueta" htmlFor="correo">Tu correo</label>
                <input id="correo" type="email" required autoFocus autoComplete="username" className="campo" placeholder="nombre@alzatec.com" value={correo} onChange={(e) => setCorreo(e.target.value)} />
              </div>
              {error && <p className="text-[13px] font-medium text-malo">{error}</p>}
              <button className="boton-primario w-full !h-11" disabled={enviando}>{enviando ? "Revisando…" : <>Seguir <ArrowRight size={16} /></>}</button>
            </motion.form>
          )}

          {paso === "clave" && (
            <motion.form key="clave" {...anim} onSubmit={entrar} className="space-y-4">
              <p className="text-[14px] text-tinta/70">Hola{nombre ? `, ${nombre}` : ""}. Escribe tu clave.</p>
              <input type="email" autoComplete="username" value={correo} readOnly hidden />
              {campoClave("Clave", "current-password")}
              {error && <p className="text-[13px] font-medium text-malo">{error}</p>}
              <button className="boton-primario w-full !h-11" disabled={enviando || !clave}>{enviando ? "Entrando…" : "Entrar"}</button>
              <button type="button" className="w-full text-[13px] font-semibold text-acento hover:underline" onClick={(e) => seguir(e, true)} disabled={enviando}>Olvidé mi clave</button>
              {volver}
            </motion.form>
          )}

          {paso === "codigo" && (
            <motion.form key="codigo" {...anim} onSubmit={crear} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--g-borde)] bg-capa/[0.04] p-3 text-[13.5px] text-tinta/70">
                <Mail size={16} className="mt-0.5 shrink-0 text-acento" />
                <span>{nueva ? "Es tu primera vez: " : ""}te mandamos un código a <b className="text-tinta">{correo}</b> desde agente@alzatec.com. Revisa también spam.</span>
              </div>
              <div>
                <label className="etiqueta" htmlFor="codigo">Código</label>
                <input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus
                  className="campo !h-14 text-center text-[26px] font-semibold tracking-[0.5em]" value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} />
              </div>
              <input type="email" autoComplete="username" value={correo} readOnly hidden />
              {campoClave(nueva ? "Crea tu clave" : "Tu clave nueva", "new-password")}
              <p className="-mt-2 text-[12px] text-tinta/45">Al menos 8 caracteres, con letras y números. Desde ahora entras solo con tu correo y esta clave.</p>
              {error && <p className="text-[13px] font-medium text-malo">{error}</p>}
              <button className="boton-primario w-full !h-11" disabled={enviando || codigo.length < 6 || !clave}>{enviando ? "Guardando…" : "Guardar clave y entrar"}</button>
              {volver}
            </motion.form>
          )}

          {paso === "solicitud" && (
            <motion.form key="solicitud" {...anim} onSubmit={pedir} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--g-borde)] bg-capa/[0.04] p-3 text-[13.5px] text-tinta/70">
                <UserPlus size={16} className="mt-0.5 shrink-0 text-acento" />
                <span><b className="text-tinta">{correo}</b> todavía no tiene acceso. Pídelo y te avisamos por correo cuando lo aprueben.</span>
              </div>
              <div>
                <label className="etiqueta" htmlFor="nombre">Tu nombre</label>
                <input id="nombre" required autoFocus className="campo" placeholder="Nombre y apellido" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </div>
              <div>
                <label className="etiqueta" htmlFor="mensaje">Para qué lo necesitas (opcional)</label>
                <textarea id="mensaje" className="campo min-h-[70px]" placeholder="Ej.: soy de bodega y marco las llegadas" value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
              </div>
              {error && <p className="text-[13px] font-medium text-malo">{error}</p>}
              <button className="boton-primario w-full !h-11" disabled={enviando || !nombre.trim()}>{enviando ? "Enviando…" : "Pedir acceso"}</button>
              {volver}
            </motion.form>
          )}

          {paso === "pedida" && (
            <motion.div key="pedida" {...anim} className="space-y-4 text-center">
              <CheckCircle2 size={40} className="mx-auto text-ok" />
              <p className="text-[15px] font-semibold">Solicitud enviada</p>
              <p className="text-[13.5px] text-tinta/60">Cuando un administrador apruebe a <b className="text-tinta">{correo}</b>, entra con tu correo y te llegará un código para crear tu clave.</p>
              {volver}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </main>
  );
}
