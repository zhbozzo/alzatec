import { createHash, randomInt } from "crypto";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { guardarCodigo, leerUsuario } from "@/lib/repo";

/** Paso 1: si el correo está autorizado, le manda un código de 6 dígitos desde agente@alzatec.com. */
export async function POST(req: Request) {
  const { correo } = (await req.json()) as { correo?: string };
  const c = (correo || "").trim().toLowerCase();
  const u = c ? await leerUsuario(c) : null;
  if (u) {
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await guardarCodigo(c, createHash("sha256").update(`${c}:${codigo}:${process.env.SESSION_SECRET}`).digest("hex"));
    const smtp = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "mail.alzatec.com", port: Number(process.env.SMTP_PORT || 465), secure: true,
      auth: { user: process.env.SMTP_USER || "agente@alzatec.com", pass: process.env.SMTP_PASS },
    });
    await smtp.sendMail({
      from: `"Agenda de camiones" <${process.env.SMTP_USER || "agente@alzatec.com"}>`, to: c,
      subject: `${codigo} es tu código para la agenda de camiones`,
      text: `Hola ${u.nombre},\n\nTu código para entrar a la agenda de camiones es: ${codigo}\n\nVence en 10 minutos. Si no lo pediste, ignora este correo.\n`,
    });
  }
  // la misma respuesta haya o no usuario, para no revelar qué correos existen
  return NextResponse.json({ ok: true });
}
