import "server-only";
import nodemailer from "nodemailer";

/** Correos del panel (códigos de entrada y avisos internos), desde agente@alzatec.com. Nunca a clientes. */
export async function enviarCorreo(para: string | string[], asunto: string, texto: string) {
  if (!process.env.SMTP_PASS) { console.log("[sin SMTP_PASS, no se envía]", asunto); return; } // modo demo
  const smtp = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "mail.alzatec.com", port: Number(process.env.SMTP_PORT || 465), secure: true,
    auth: { user: process.env.SMTP_USER || "agente@alzatec.com", pass: process.env.SMTP_PASS },
  });
  await smtp.sendMail({ from: `"Agenda de camiones" <${process.env.SMTP_USER || "agente@alzatec.com"}>`, to: para, subject: asunto, text: texto });
}

export const URL_PANEL = "https://alzatec-agenda.vercel.app";
