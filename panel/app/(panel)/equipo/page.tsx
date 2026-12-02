import { redirect } from "next/navigation";
import Equipo from "@/components/Equipo";
import { quien } from "@/lib/quien";

export default async function PaginaEquipo() {
  if (!(await quien()).superadmin) redirect("/");
  return <Equipo />;
}
