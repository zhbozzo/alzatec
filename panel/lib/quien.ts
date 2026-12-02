import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { COOKIE, leer } from "./sesion";
import { leerUsuario } from "./repo";
import { ROLES, type Rol } from "./tipos";

export type Quien = { nombre: string; rol: Rol; correo: string; admin: boolean; superadmin: boolean; fuera: boolean };

/** Quién está usando el panel. El perfil se lee de la base en cada pedido (no de la cookie), así un cambio hecho en
 *  Equipo vale de inmediato y a quien se saca de la lista se le cierra el panel. Lorenzo (admin) puede "ver como"
 *  otro perfil; en el modo demo (sin SESSION_SECRET) cualquiera elige con la cookie "rol". */
export const quien = cache(async (): Promise<Quien> => {
  const c = await cookies();
  const secreto = process.env.SESSION_SECRET;
  const elegido = c.get("rol")?.value as Rol | undefined;
  if (!secreto) {
    const rol = elegido && ROLES[elegido] ? elegido : "bodega";
    return { nombre: ROLES[rol].quien, rol, correo: "", admin: true, superadmin: true, fuera: false };
  }
  const s = await leer(c.get(COOKIE)?.value, secreto);
  const u = s ? await leerUsuario(s.correo) : null;
  if (!u || !ROLES[u.rol as Rol]) return { nombre: s?.nombre || "", rol: "gerencia", correo: s?.correo || "", admin: false, superadmin: false, fuera: true };
  const propio = u.rol as Rol;
  const admin = propio === "admin";
  const rol = admin && elegido && ROLES[elegido] ? elegido : propio;
  return { nombre: u.nombre, rol, correo: u.correo, admin, superadmin: u.super === true, fuera: false };
});
