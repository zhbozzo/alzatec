import "server-only";
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { COOKIE, DURACION, firmar } from "./sesion";

/** Huella de un código de entrada (se guarda solo esto, nunca el código). */
export const huellaCodigo = (correo: string, codigo: string) =>
  createHash("sha256").update(`${correo}:${codigo}:${process.env.SESSION_SECRET}`).digest("hex");

/** Deja la sesión abierta por 30 días y manda a la persona al inicio. */
export async function conSesion(correo: string, nombre: string) {
  const r = NextResponse.json({ ok: true, inicio: "/" });
  r.cookies.set(COOKIE, await firmar({ correo, nombre, rol: "" }, process.env.SESSION_SECRET!),
    { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: DURACION });
  r.cookies.delete("como");
  return r;
}
