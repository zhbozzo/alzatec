import { NextResponse } from "next/server";
import { actualizarPendiente } from "@/lib/repo";
import { quien } from "@/lib/quien";
import type { Pendiente } from "@/lib/tipos";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const yo = await quien();
  if (yo.rol === "gerencia") return NextResponse.json({ error: "Solo lectura" }, { status: 403 });
  const p = await actualizarPendiente(id, (await req.json()) as Partial<Pendiente>, yo.nombre);
  return p ? NextResponse.json(p) : NextResponse.json({ error: "No existe" }, { status: 404 });
}
