import Fondo from "@/components/Fondo";
import Menu from "@/components/Menu";
import { ProveedorSesion } from "@/components/Sesion";
import { quien } from "@/lib/quien";

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const { rol } = await quien();
  return (
    <ProveedorSesion rolInicial={rol}>
      <Fondo />
      <Menu />
      <main className="min-h-screen px-3 pb-24 pt-4 sm:px-5 lg:pl-[17.5rem] lg:pr-5 lg:pb-6">{children}</main>
    </ProveedorSesion>
  );
}
