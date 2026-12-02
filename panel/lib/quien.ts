import "server-only";
import { cookies } from "next/headers";
import { COOKIE, leer } from "./sesion";
import { ROLES, type Rol } from "./tipos";

/** Quién está usando el panel: sale de la sesión. Lorenzo (admin) puede "ver como" otro perfil; en el modo demo
 *  (sin SESSION_SECRET) cualquiera elige con la cookie "rol". */
export async function quien(): Promise<{ nombre: string; rol: Rol; correo: string; admin: boolean }> {
  const c = await cookies();
  const secreto = process.env.SESSION_SECRET;
  const elegido = c.get("rol")?.value as Rol | undefined;
  if (!secreto) {
    const rol = elegido && ROLES[elegido] ? elegido : "bodega";
    return { nombre: ROLES[rol].quien, rol, correo: "", admin: true };
  }
  const s = await leer(c.get(COOKIE)?.value, secreto);
  const propio = (s && ROLES[s.rol as Rol] ? s.rol : "gerencia") as Rol;
  const admin = propio === "admin";
  const rol = admin && elegido && ROLES[elegido] ? elegido : propio;
  return { nombre: s?.nombre || "", rol, correo: s?.correo || "", admin };
}
