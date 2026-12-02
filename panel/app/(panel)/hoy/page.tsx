import Hoy from "@/components/Hoy";
import { exigir } from "@/lib/guardia";

export default async function Pagina() {
  await exigir("hoy");
  return <Hoy />;
}
