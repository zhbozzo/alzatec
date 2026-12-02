import Fondo from "@/components/Fondo";
import Menu from "@/components/Menu";
import { ProveedorSesion } from "@/components/Sesion";
import { quien } from "@/lib/quien";

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const { rol, nombre, admin } = await quien();
  return (
    <ProveedorSesion rolInicial={rol} nombre={nombre} admin={admin}>
      <Fondo />
      <Menu />
      <main className="mx-auto min-h-screen max-w-[1560px] px-3 pb-24 pt-5 sm:px-6 md:pb-10">{children}</main>
    </ProveedorSesion>
  );
}
