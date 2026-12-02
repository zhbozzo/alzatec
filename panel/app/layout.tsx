import type { Metadata, Viewport } from "next";
import { Barlow } from "next/font/google";
import "./globals.css";

const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-barlow", display: "swap" });

export const metadata: Metadata = {
  title: "Agenda de camiones · Alzatec",
  description: "Despachos y devoluciones de Alzatec: pizarra, hoy, pendientes y reportes.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// el tema elegido se aplica antes de pintar, para que no parpadee
const tema = `try{var t=localStorage.getItem("tema");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={barlow.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: tema }} /></head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
