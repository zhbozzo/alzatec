import { NextResponse } from "next/server";
import { actualizarCamion, leerCamion } from "@/lib/repo";
import { quien } from "@/lib/quien";
import { puede, tiposQueEdita } from "@/lib/permisos";
import type { Camion } from "@/lib/tipos";

/** Cambiar un camión: quien agenda ese tipo cambia todo; quien solo marca llegadas puede cambiar el estado
 *  (Llegó, No llegó, de vuelta a Agendado) y la nota de bodega. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const yo = await quien();
  if (yo.fuera) return NextResponse.json({ error: "Ya no tienes acceso al panel" }, { status: 401 });
  const cambios = (await req.json()) as Partial<Camion>;
  const actual = await leerCamion(id);
  if (!actual) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const agenda = tiposQueEdita(yo.acceso).includes(actual.tipo);
  const soloMarca = Object.keys(cambios).every((k) => k === "estado" || k === "nota")
    && (!cambios.estado || ["Llegó", "No llegó", "Agendado"].includes(cambios.estado));
  // el comercial puede cambiar o anular lo que él mismo anotó, mientras nadie lo haya confirmado
  const suyo = actual.origen === "comercial" && !!actual.creadoPor && actual.creadoPor === yo.correo && puede(yo.acceso, "comercial")
    && (!cambios.estado || ["Agendado", "Anulado"].includes(cambios.estado)) && !("validado" in cambios); // no se valida a sí mismo
  if (!agenda && !suyo && !(soloMarca && puede(yo.acceso, "marcar")))
    return NextResponse.json({ error: "No tienes permiso para cambiar este camión" }, { status: 403 });
  return NextResponse.json(await actualizarCamion(id, cambios, yo.nombre));
}
