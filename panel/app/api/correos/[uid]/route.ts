import { NextResponse } from "next/server";
import { leerCorreo } from "@/lib/repo";

export async function GET(_req: Request, { params }: { params: Promise<{ uid: string }> }) {
  const c = await leerCorreo((await params).uid);
  return c ? NextResponse.json(c) : NextResponse.json({ error: "No está la copia de este correo" }, { status: 404 });
}
