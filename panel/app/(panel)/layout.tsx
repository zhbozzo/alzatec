import Fondo from "@/components/Fondo";
import Menu from "@/components/Menu";
import { ProveedorSesion } from "@/components/Sesion";
import { redirect } from "next/navigation";
import { quien } from "@/lib/quien";

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const { rol, nombre, admin, superadmin, fuera } = await quien();
  if (fuera) redirect("/entrar?fuera=1");
  return (
    <ProveedorSesion rolInicial={rol} nombre={nombre} admin={admin} superadmin={superadmin}>
      <Fondo />
      <Menu />
      <main className="mx-auto min-h-screen max-w-[1560px] px-3 pb-24 pt-5 sm:px-6 md:pb-10">{children}</main>
    </ProveedorSesion>
  );
}
