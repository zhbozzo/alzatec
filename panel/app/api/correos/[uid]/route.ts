import { NextResponse } from "next/server";
import { quien } from "@/lib/quien";
import { leerCorreo } from "@/lib/repo";

export async function GET(_req: Request, { params }: { params: Promise<{ uid: string }> }) {
  if ((await quien()).fuera) return NextResponse.json({ error: "Ya no tienes acceso al panel" }, { status: 401 });
  const c = await leerCorreo((await params).uid);
  return c ? NextResponse.json(c) : NextResponse.json({ error: "No está la copia de este correo" }, { status: 404 });
}
