import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { guardarCodigo, leerSolicitud, leerUsuarioDoc } from "@/lib/repo";
import { enviarCorreo } from "@/lib/correo";
import { huellaCodigo } from "@/lib/entrada";

/** Paso 1 de la entrada: según el correo, pedir la clave, mandar un código (primera vez u "olvidé mi clave") o
 *  ofrecer pedir acceso (si nadie lo ha autorizado). */
export async function POST(req: Request) {
  const { correo, olvide } = (await req.json()) as { correo?: string; olvide?: boolean };
  const c = (correo || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return NextResponse.json({ error: "Escribe un correo válido" }, { status: 400 });
  const u = await leerUsuarioDoc(c);
  if (!u) return NextResponse.json({ paso: "solicitud", yaPedida: !!(await leerSolicitud(c)) });
  if (u.clave && !olvide) return NextResponse.json({ paso: "clave", nombre: u.nombre });
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await guardarCodigo(c, huellaCodigo(c, codigo));
  await enviarCorreo(c, `${codigo} es tu código para la agenda de camiones`,
    `Hola ${u.nombre},\n\nTu código para ${u.clave ? "crear una clave nueva" : "entrar por primera vez y crear tu clave"} en la agenda de camiones es: ${codigo}\n\nVence en 10 minutos. Si no lo pediste, ignora este correo.\n`);
  return NextResponse.json({ paso: "codigo", nueva: !u.clave, nombre: u.nombre });
}
