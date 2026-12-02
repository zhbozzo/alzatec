import { NextResponse } from "next/server";
import { borrarUsuario, guardarUsuario, listarUsuarios } from "@/lib/repo";
import { quien } from "@/lib/quien";
import { ROLES, type Rol } from "@/lib/tipos";

export const dynamic = "force-dynamic";
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const noPuedes = () => NextResponse.json({ error: "Solo los superadministradores manejan el equipo" }, { status: 403 });

/** Quién entra al panel (solo superadministradores). */
export async function GET() {
  if (!(await quien()).superadmin) return noPuedes();
  return NextResponse.json((await listarUsuarios()).sort((a, b) => a.nombre.localeCompare(b.nombre)));
}

export async function POST(req: Request) {
  const yo = await quien();
  if (!yo.superadmin) return noPuedes();
  const b = (await req.json()) as { correo?: string; nombre?: string; rol?: string; super?: boolean };
  const correo = (b.correo || "").trim().toLowerCase();
  const nombre = (b.nombre || "").trim();
  if (!CORREO.test(correo)) return NextResponse.json({ error: "Ese correo no es válido" }, { status: 400 });
  if (!nombre) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  if (!ROLES[b.rol as Rol]) return NextResponse.json({ error: "Elige un perfil" }, { status: 400 });
  if (correo === yo.correo && !b.super) return NextResponse.json({ error: "No puedes quitarte a ti mismo el superadministrador" }, { status: 400 });
  await guardarUsuario({ correo, nombre, rol: b.rol as Rol, super: !!b.super });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const yo = await quien();
  if (!yo.superadmin) return noPuedes();
  const correo = (new URL(req.url).searchParams.get("correo") || "").toLowerCase();
  if (correo === yo.correo) return NextResponse.json({ error: "No puedes sacarte a ti mismo" }, { status: 400 });
  await borrarUsuario(correo);
  return NextResponse.json({ ok: true });
}
