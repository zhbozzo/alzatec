import Pendientes from "@/components/Pendientes";
import { exigir } from "@/lib/guardia";

export default async function Pagina() {
  await exigir("pendientes");
  return <Pendientes />;
}
