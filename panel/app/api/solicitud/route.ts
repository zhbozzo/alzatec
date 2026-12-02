import { NextResponse } from "next/server";
import { guardarSolicitud, leerSolicitud, leerUsuarioDoc, listarUsuarios } from "@/lib/repo";
import { enviarCorreo, URL_PANEL } from "@/lib/correo";

/** Alguien que no está autorizado pide entrar: queda en Equipo y se avisa por correo a los superadministradores. */
export async function POST(req: Request) {
  const b = (await req.json()) as { correo?: string; nombre?: string; mensaje?: string };
  const correo = (b.correo || "").trim().toLowerCase();
  const nombre = (b.nombre || "").trim().slice(0, 80);
  const mensaje = (b.mensaje || "").trim().slice(0, 300);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || !nombre) return NextResponse.json({ error: "Escribe tu nombre y tu correo" }, { status: 400 });
  if (await leerUsuarioDoc(correo)) return NextResponse.json({ ok: true });
  const ya = await leerSolicitud(correo);
  await guardarSolicitud({ correo, nombre, mensaje, fecha: new Date().toISOString() });
  if (!ya) {
    const supers = (await listarUsuarios()).filter((u) => u.super).map((u) => u.correo);
    if (supers.length) {
      await enviarCorreo(supers, `${nombre} pidió entrar a la agenda de camiones`,
        `${nombre} (${correo}) pidió acceso a la agenda de camiones.${mensaje ? `\n\nMensaje: ${mensaje}` : ""}\n\nPara aprobarlo y darle permisos, o rechazarlo: ${URL_PANEL}/equipo\n`);
    }
  }
  return NextResponse.json({ ok: true });
}
