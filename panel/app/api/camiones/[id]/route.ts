import { NextResponse } from "next/server";
import { actualizarCamion, listarCamiones } from "@/lib/repo";
import { quien } from "@/lib/quien";
import { ROLES, type Camion } from "@/lib/tipos";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const yo = await quien();
  const cambios = (await req.json()) as Partial<Camion>;
  const actual = (await listarCamiones("0000", "9999")).find((c) => c.id === id);
  if (!actual) return NextResponse.json({ error: "No existe" }, { status: 404 });
  if (!ROLES[yo.rol].edita.includes(actual.tipo))
    return NextResponse.json({ error: "No puedes cambiar este camión" }, { status: 403 });
  return NextResponse.json(await actualizarCamion(id, cambios, yo.nombre));
}
