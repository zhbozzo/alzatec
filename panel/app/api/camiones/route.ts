import { NextResponse } from "next/server";
import { crearCamion, listarCamiones, listarComerciales } from "@/lib/repo";
import { quien } from "@/lib/quien";
import { anotaComoComercial, puede, tiposQueAgrega } from "@/lib/permisos";
import type { Camion } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if ((await quien()).fuera) return NextResponse.json({ error: "Ya no tienes acceso al panel" }, { status: 401 });
  const u = new URL(req.url);
  const desde = u.searchParams.get("desde") || "0000-00-00";
  const hasta = u.searchParams.get("hasta") || "9999-99-99";
  return NextResponse.json(await listarCamiones(desde, hasta));
}

/** Agregar un camión. Si lo agrega un comercial (no agenda ese tipo), queda con origen "comercial" (otro color) y
 *  con su código de vendedor si su correo está en la lista de comerciales. */
export async function POST(req: Request) {
  const yo = await quien();
  const nuevo = (await req.json()) as Partial<Camion>;
  const tipo = nuevo.tipo || "Despacho";
  if (yo.fuera || !tiposQueAgrega(yo.acceso).includes(tipo))
    return NextResponse.json({ error: "No tienes permiso para agregar este tipo de camión" }, { status: 403 });
  if (!nuevo.fecha || !nuevo.cliente) return NextResponse.json({ error: "Falta la fecha o el cliente" }, { status: 400 });
  if (anotaComoComercial(yo.acceso, tipo)) {
    const suyo = (await listarComerciales()).find((c) => c.correo && c.correo === yo.correo)?.codigo;
    const { validado: _v, ...datos } = nuevo; // eslint-disable-line @typescript-eslint/no-unused-vars
    return NextResponse.json(await crearCamion({ ...datos, estado: "Agendado", vendedor: nuevo.vendedor || suyo || "" }, yo.nombre,
      { origen: "comercial", creadoPor: yo.correo, validado: puede(yo.acceso, "sinValidar") }));
  }
  return NextResponse.json(await crearCamion(nuevo, yo.nombre, { creadoPor: yo.correo }));
}
