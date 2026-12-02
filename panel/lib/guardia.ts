import "server-only";
import { redirect } from "next/navigation";
import { quien } from "./quien";
import { inicioDe, puede, type Permiso } from "./permisos";

/** Cada vista pide su permiso; sin él, a la primera vista que la persona sí tenga. */
export async function exigir(p: Permiso) {
  const q = await quien();
  if (!puede(q.acceso, p)) redirect(inicioDe(q.acceso));
}
