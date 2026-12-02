import { redirect } from "next/navigation";
import { quien } from "@/lib/quien";
import { inicioDe } from "@/lib/permisos";

export default async function Inicio() {
  const q = await quien();
  if (q.fuera) redirect("/entrar?fuera=1");
  redirect(inicioDe(q.acceso));
}
