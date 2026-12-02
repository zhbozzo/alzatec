import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      colors: {
        marca: { DEFAULT: "#e0323c", suave: "#ff6b72" },
        despacho: { DEFAULT: "#5b9dff", suave: "#a8c8ff" },
        devolucion: { DEFAULT: "#2dd4bf", suave: "#99f0e2" },
      },
      boxShadow: { vidrio: "0 8px 32px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.12)" },
      keyframes: {
        flotar: { "0%,100%": { transform: "translate(0,0) scale(1)" }, "50%": { transform: "translate(4%,-3%) scale(1.08)" } },
      },
      animation: { flotar: "flotar 22s ease-in-out infinite", "flotar-lento": "flotar 34s ease-in-out infinite reverse" },
    },
  },
  plugins: [],
} satisfies Config;
