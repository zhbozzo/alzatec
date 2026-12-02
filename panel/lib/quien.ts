import "server-only";
import { cookies } from "next/headers";
import { ROLES, type Rol } from "./tipos";

/** Quién está usando el panel. Por ahora lo elige la demo ("Ver como"); después saldrá de la sesión. */
export async function quien(): Promise<{ nombre: string; rol: Rol }> {
  const rol = ((await cookies()).get("rol")?.value || "bodega") as Rol;
  return { nombre: ROLES[rol]?.quien || "Pato", rol: ROLES[rol] ? rol : "bodega" };
}
