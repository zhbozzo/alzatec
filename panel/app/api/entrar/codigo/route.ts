import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { leerUsuario, revisarCodigo } from "@/lib/repo";
import { COOKIE, DURACION, firmar } from "@/lib/sesion";
import { ROLES, type Rol } from "@/lib/tipos";

/** Paso 2: revisa el código y deja la sesión abierta por 30 días. */
export async function POST(req: Request) {
  const { correo, codigo } = (await req.json()) as { correo?: string; codigo?: string };
  const c = (correo || "").trim().toLowerCase();
  const secreto = process.env.SESSION_SECRET!;
  const ok = c && /^\d{6}$/.test(codigo || "") && await revisarCodigo(c, createHash("sha256").update(`${c}:${codigo}:${secreto}`).digest("hex"));
  const u = ok ? await leerUsuario(c) : null;
  if (!u) return NextResponse.json({ error: "El código no es válido o venció. Pide otro." }, { status: 400 });
  const r = NextResponse.json({ ok: true, inicio: ROLES[u.rol as Rol]?.inicio || "/pizarra" });
  r.cookies.set(COOKIE, await firmar({ correo: c, nombre: u.nombre, rol: u.rol }, secreto),
    { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: DURACION });
  r.cookies.delete("rol");
  return r;
}
