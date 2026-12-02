/** Fondo casi negro con dos luces suaves y grano fino: le da cuerpo al vidrio sin distraer. */
export default function Fondo() {
  const grano = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#08090c]">
      <div className="absolute -top-[30%] left-[15%] h-[75vh] w-[75vh] animate-flotar rounded-full bg-[radial-gradient(circle,rgba(91,120,255,.22),transparent_65%)]" />
      <div className="absolute -right-[15%] top-[25%] h-[70vh] w-[70vh] animate-flotar-lento rounded-full bg-[radial-gradient(circle,rgba(226,52,62,.14),transparent_65%)]" />
      <div className="absolute -bottom-[35%] left-[-10%] h-[70vh] w-[70vh] animate-flotar rounded-full bg-[radial-gradient(circle,rgba(52,211,180,.10),transparent_65%)]" />
      <div className="absolute inset-0 opacity-[0.07] mix-blend-overlay" style={{ backgroundImage: grano }} />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
    </div>
  );
}
