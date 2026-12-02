import type { Config } from "tailwindcss";

const v = (n: string) => `rgb(var(--${n}) / <alpha-value>)`;

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font-barlow)", "Segoe UI", "system-ui", "sans-serif"] },
      colors: {
        tinta: v("tinta"), capa: v("capa"), ok: v("ok"), malo: v("malo"), aviso: v("aviso"), acento: v("acento"),
        marca: { DEFAULT: "#e2343e" },
        despacho: { DEFAULT: v("despacho"), tinta: v("despacho-tinta") },
        devolucion: { DEFAULT: v("devolucion"), tinta: v("devolucion-tinta") },
      },
    },
  },
  plugins: [],
} satisfies Config;
