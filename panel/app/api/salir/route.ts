import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/sesion";

export async function POST() {
  const r = NextResponse.json({ ok: true });
  r.cookies.delete(COOKIE);
  r.cookies.delete("rol");
  return r;
}
