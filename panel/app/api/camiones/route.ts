import { NextResponse } from "next/server";
import { crearCamion, listarCamiones } from "@/lib/repo";
import { quien } from "@/lib/quien";
import { tiposQueEdita } from "@/lib/permisos";
import type { Camion } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if ((await quien()).fuera) return NextResponse.json({ error: "Ya no tienes acceso al panel" }, { status: 401 });
  const u = new URL(req.url);
  const desde = u.searchParams.get("desde") || "0000-00-00";
  const hasta = u.searchParams.get("hasta") || "9999-99-99";
  return NextResponse.json(await listarCamiones(desde, hasta));
}

export async function POST(req: Request) {
  const yo = await quien();
  const nuevo = (await req.json()) as Partial<Camion>;
  if (yo.fuera || !tiposQueEdita(yo.acceso).includes(nuevo.tipo || "Despacho"))
    return NextResponse.json({ error: "No tienes permiso para agregar este tipo de camión" }, { status: 403 });
  if (!nuevo.fecha || !nuevo.cliente) return NextResponse.json({ error: "Falta la fecha o el cliente" }, { status: 400 });
  return NextResponse.json(await crearCamion(nuevo, yo.nombre));
}
