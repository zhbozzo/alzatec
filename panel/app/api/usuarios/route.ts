import { NextResponse } from "next/server";
import { borrarSolicitud, borrarUsuario, guardarUsuario, leerUsuarioDoc, listarSolicitudes, listarUsuarios } from "@/lib/repo";
import { enviarCorreo, URL_PANEL } from "@/lib/correo";
import { quien } from "@/lib/quien";
import { TODOS, type Permiso } from "@/lib/permisos";

export const dynamic = "force-dynamic";
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const noPuedes = () => NextResponse.json({ error: "Solo los superadministradores manejan el equipo" }, { status: 403 });

/** Personas y solicitudes de acceso (solo superadministradores). */
export async function GET() {
  if (!(await quien()).superadmin) return noPuedes();
  const [personas, solicitudes] = await Promise.all([listarUsuarios(), listarSolicitudes()]);
  return NextResponse.json({ personas: personas.sort((a, b) => a.nombre.localeCompare(b.nombre)), solicitudes });
}

/** Agregar o cambiar a una persona (también aprobar una solicitud: se guarda la persona y se borra la solicitud). */
export async function POST(req: Request) {
  const yo = await quien();
  if (!yo.superadmin) return noPuedes();
  const b = (await req.json()) as { correo?: string; nombre?: string; cargo?: string; permisos?: string[]; super?: boolean };
  const correo = (b.correo || "").trim().toLowerCase();
  const nombre = (b.nombre || "").trim();
  if (!CORREO.test(correo)) return NextResponse.json({ error: "Ese correo no es válido" }, { status: 400 });
  if (!nombre) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  if (correo === yo.correo && !b.super) return NextResponse.json({ error: "No puedes quitarte a ti mismo el superadministrador" }, { status: 400 });
  const permisos = (b.permisos || []).filter((p): p is Permiso => TODOS.includes(p as Permiso));
  const nueva = !(await leerUsuarioDoc(correo));
  await guardarUsuario({ correo, nombre, cargo: (b.cargo || "").trim().slice(0, 40), permisos, super: !!b.super });
  await borrarSolicitud(correo);
  if (nueva) {
    // se avisa a la persona; si el correo falla, igual queda autorizada
    await enviarCorreo(correo, "Ya tienes acceso a la agenda de camiones",
      `Hola ${nombre},\n\nYa puedes entrar a la agenda de camiones de Alzatec: ${URL_PANEL}\n\nEscribe tu correo (${correo}); la primera vez te llega un código para crear tu clave.\n`).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}

/** Sacar a una persona (?correo=) o rechazar una solicitud (?solicitud=). */
export async function DELETE(req: Request) {
  const yo = await quien();
  if (!yo.superadmin) return noPuedes();
  const u = new URL(req.url);
  const solicitud = (u.searchParams.get("solicitud") || "").toLowerCase();
  if (solicitud) { await borrarSolicitud(solicitud); return NextResponse.json({ ok: true }); }
  const correo = (u.searchParams.get("correo") || "").toLowerCase();
  if (correo === yo.correo) return NextResponse.json({ error: "No puedes sacarte a ti mismo" }, { status: 400 });
  await borrarUsuario(correo);
  return NextResponse.json({ ok: true });
}
