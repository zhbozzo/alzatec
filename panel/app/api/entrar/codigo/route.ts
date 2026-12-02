import { NextResponse } from "next/server";
import { cambiarDatosDeEntrada, leerUsuarioDoc, revisarCodigo } from "@/lib/repo";
import { huellaDeClave, problemaDeClave } from "@/lib/clave";
import { conSesion, huellaCodigo } from "@/lib/entrada";

/** Paso 2 (primera vez u "olvidé mi clave"): el código que llegó por correo + la clave nueva. */
export async function POST(req: Request) {
  const { correo, codigo, clave } = (await req.json()) as { correo?: string; codigo?: string; clave?: string };
  const c = (correo || "").trim().toLowerCase();
  const problema = problemaDeClave(clave || "");
  if (problema) return NextResponse.json({ error: problema }, { status: 400 });
  const ok = /^\d{6}$/.test(codigo || "") && await revisarCodigo(c, huellaCodigo(c, codigo!));
  const u = ok ? await leerUsuarioDoc(c) : null;
  if (!u) return NextResponse.json({ error: "El código no es válido o venció. Pide otro." }, { status: 400 });
  await cambiarDatosDeEntrada(c, { clave: await huellaDeClave(clave!), fallos: 0, bloqueadoHasta: 0 });
  return conSesion(c, u.nombre);
}
