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
      <main className="mx-auto min-h-screen max-w-[1720px] px-3 pb-24 pt-3 sm:px-5 lg:pb-8 lg:pl-[260px] lg:pr-6">{children}</main>
    </ProveedorSesion>
  );
}
