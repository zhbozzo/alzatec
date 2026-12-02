import Pizarra from "@/components/Pizarra";
import { exigir } from "@/lib/guardia";

export default async function Pagina() {
  await exigir("pizarra");
  return <Pizarra />;
}
