import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { COOKIE, leer } from "./sesion";
import { leerUsuarioDoc } from "./repo";
import { accesoDe, puede, tiposQueEdita, type Acceso, type Permiso } from "./permisos";
import type { Tipo } from "./tipos";

export type Quien = {
  nombre: string; correo: string;
  acceso: Acceso;          // lo que puede hacer (el suyo, o el de la persona que un superadmin está mirando)
  superadmin: boolean;     // el suyo propio: maneja Equipo y puede "ver como"
  viendoComo: { correo: string; nombre: string } | null;
  fuera: boolean;          // no está (o ya no está) en la lista de personas
};

const SIN_ACCESO: Acceso = { cargo: "", permisos: [], super: false };

/** Quién usa el panel. Se lee de la base en cada pedido (no de la cookie): un cambio en Equipo vale de inmediato y a
 *  quien se saca de la lista se le cierra el panel. Un superadministrador puede "ver como" otra persona (cookie
 *  "como"): ve y puede exactamente lo que esa persona. Sin SESSION_SECRET (modo demo) entra el primer superadmin. */
export const quien = cache(async (): Promise<Quien> => {
  const c = await cookies();
  const secreto = process.env.SESSION_SECRET;
  let correo = "";
  if (secreto) correo = (await leer(c.get(COOKIE)?.value, secreto))?.correo || "";
  else correo = c.get("demo")?.value || "lbpiphone4@gmail.com";
  const yo = correo ? await leerUsuarioDoc(correo) : null;
  if (!yo) {
    if (!secreto) return { nombre: "Demo", correo: "", acceso: { cargo: "Demo", permisos: [], super: true }, superadmin: true, viendoComo: null, fuera: false };
    return { nombre: "", correo, acceso: SIN_ACCESO, superadmin: false, viendoComo: null, fuera: true };
  }
  const propio = accesoDe(yo);
  const como = propio.super ? c.get("como")?.value : undefined;
  const otro = como && como !== yo.correo ? await leerUsuarioDoc(como) : null;
  return {
    nombre: yo.nombre, correo: yo.correo,
    acceso: otro ? accesoDe(otro) : propio,
    superadmin: propio.super,
    viendoComo: otro ? { correo: otro.correo, nombre: otro.nombre } : null,
    fuera: false,
  };
});

export const puedo = async (p: Permiso) => { const q = await quien(); return !q.fuera && puede(q.acceso, p); };
export const editoTipo = async (t: Tipo) => { const q = await quien(); return !q.fuera && tiposQueEdita(q.acceso).includes(t); };
