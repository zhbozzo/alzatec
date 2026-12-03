import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, leer } from "./lib/sesion";

/** Sin sesión no se ve nada (salvo la página de entrada). Sin SESSION_SECRET el panel está en modo demo, abierto. */
export async function middleware(req: NextRequest) {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto) return NextResponse.next();
  const s = await leer(req.cookies.get(COOKIE)?.value, secreto);
  if (s) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Tienes que entrar de nuevo" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/entrar";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!entrar|api/entrar|api/solicitud|_next/|favicon|icon|apple-icon|logo/).*)"] };
