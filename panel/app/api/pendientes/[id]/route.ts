import { NextResponse } from "next/server";
import { actualizarPendiente, leerPendiente } from "@/lib/repo";
import { tiposQueEdita } from "@/lib/permisos";
import { quien } from "@/lib/quien";
import type { Pendiente } from "@/lib/tipos";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const yo = await quien();
  const p0 = await leerPendiente(id);
  if (!p0) return NextResponse.json({ error: "No existe" }, { status: 404 });
  if (yo.fuera || !tiposQueEdita(yo.acceso).includes(p0.tipo)) return NextResponse.json({ error: "No tienes permiso para cambiar este pendiente" }, { status: 403 });
  const p = await actualizarPendiente(id, (await req.json()) as Partial<Pendiente>, yo.nombre);
  return p ? NextResponse.json(p) : NextResponse.json({ error: "No existe" }, { status: 404 });
}
