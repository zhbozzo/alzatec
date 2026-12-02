import { NextResponse } from "next/server";
import { cambiarDatosDeEntrada, leerUsuarioDoc } from "@/lib/repo";
import { claveCorrecta } from "@/lib/clave";
import { conSesion } from "@/lib/entrada";

const INTENTOS = 5, ESPERA = 15 * 60e3;

/** Entrada con correo y clave. A los 5 intentos fallidos se bloquea 15 minutos (o se usa "olvidé mi clave"). */
export async function POST(req: Request) {
  const { correo, clave } = (await req.json()) as { correo?: string; clave?: string };
  const c = (correo || "").trim().toLowerCase();
  const u = c ? await leerUsuarioDoc(c) : null;
  if (!u || !u.clave) return NextResponse.json({ error: "Correo o clave incorrectos" }, { status: 400 });
  if ((u.bloqueadoHasta || 0) > Date.now()) {
    const min = Math.ceil(((u.bloqueadoHasta || 0) - Date.now()) / 60e3);
    return NextResponse.json({ error: `Demasiados intentos. Prueba en ${min} min o usa "Olvidé mi clave".` }, { status: 429 });
  }
  if (!(await claveCorrecta(clave || "", u.clave))) {
    const fallos = (u.fallos || 0) + 1;
    await cambiarDatosDeEntrada(c, fallos >= INTENTOS ? { fallos: 0, bloqueadoHasta: Date.now() + ESPERA } : { fallos });
    return NextResponse.json({ error: fallos >= INTENTOS ? `Demasiados intentos. Prueba en 15 min o usa "Olvidé mi clave".` : "Correo o clave incorrectos" }, { status: 400 });
  }
  if (u.fallos) await cambiarDatosDeEntrada(c, { fallos: 0 });
  return conSesion(c, u.nombre);
}
