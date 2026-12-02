import { redirect } from "next/navigation";
import Fondo from "@/components/Fondo";
import Menu from "@/components/Menu";
import { ProveedorSesion } from "@/components/Sesion";
import { quien } from "@/lib/quien";
import { listarSolicitudes, listarUsuarios } from "@/lib/repo";

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const q = await quien();
  if (q.fuera) redirect("/entrar?fuera=1");
  const [personas, solicitudes] = q.superadmin
    ? await Promise.all([listarUsuarios(), listarSolicitudes()])
    : [[], []];
  return (
    <ProveedorSesion nombre={q.nombre} correo={q.correo} acceso={q.acceso} superadmin={q.superadmin} viendoComo={q.viendoComo}
      personas={personas.map((u) => ({ correo: u.correo, nombre: u.nombre, cargo: u.cargo })).sort((a, b) => a.nombre.localeCompare(b.nombre))}
      solicitudes={solicitudes.length}>
      <Fondo />
      <Menu />
      <main className="mx-auto min-h-screen max-w-[1560px] px-3 pb-24 pt-5 sm:px-6 md:pb-10">{children}</main>
    </ProveedorSesion>
  );
}
