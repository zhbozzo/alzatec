import Reportes from "@/components/Reportes";
import { exigir } from "@/lib/guardia";

export default async function Pagina() {
  await exigir("reportes");
  return <Reportes />;
}
