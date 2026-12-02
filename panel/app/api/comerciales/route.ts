import { NextResponse } from "next/server";
import { borrarComercial, guardarComercial, listarComerciales } from "@/lib/repo";
import { quien } from "@/lib/quien";

export const dynamic = "force-dynamic";

/** Comerciales: todos los ven (para elegir el vendedor de un camión); solo los superadministradores los cambian. */
export async function GET() {
  if ((await quien()).fuera) return NextResponse.json({ error: "Ya no tienes acceso al panel" }, { status: 401 });
  return NextResponse.json(await listarComerciales());
}

export async function POST(req: Request) {
  if (!(await quien()).superadmin) return NextResponse.json({ error: "Solo los superadministradores" }, { status: 403 });
  const b = (await req.json()) as { codigo?: string; nombre?: string; correo?: string };
  const codigo = (b.codigo || "").trim().toUpperCase();
  const correo = (b.correo || "").trim().toLowerCase();
  if (!/^[A-ZÑ0-9]{1,6}$/.test(codigo)) return NextResponse.json({ error: "El código son hasta 6 letras, como en la pizarra (MR, MJD, PG)" }, { status: 400 });
  if (!(b.nombre || "").trim()) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return NextResponse.json({ error: "Ese correo no es válido" }, { status: 400 });
  await guardarComercial({ codigo, nombre: b.nombre!.trim(), correo });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await quien()).superadmin) return NextResponse.json({ error: "Solo los superadministradores" }, { status: 403 });
  await borrarComercial((new URL(req.url).searchParams.get("codigo") || "").toUpperCase());
  return NextResponse.json({ ok: true });
}
