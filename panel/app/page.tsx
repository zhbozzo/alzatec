import { redirect } from "next/navigation";
import { quien } from "@/lib/quien";
import { ROLES } from "@/lib/tipos";

export default async function Inicio() {
  redirect(ROLES[(await quien()).rol].inicio);
}
