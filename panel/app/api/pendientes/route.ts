import { NextResponse } from "next/server";
import { puedo } from "@/lib/quien";
import { listarPendientes } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await puedo("pendientes"))) return NextResponse.json({ error: "Ya no tienes acceso al panel" }, { status: 401 });
  return NextResponse.json(await listarPendientes());
}
