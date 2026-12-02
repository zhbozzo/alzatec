/** Fondo con manchas de color que se mueven lento detrás del vidrio. */
export default function Fondo() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#152040_0%,#070b16_60%)]" />
      <div className="absolute -left-[10%] -top-[15%] h-[60vh] w-[60vh] animate-flotar rounded-full bg-[#3b5bff]/45 blur-[110px]" />
      <div className="absolute -right-[8%] top-[20%] h-[55vh] w-[55vh] animate-flotar-lento rounded-full bg-[#e0323c]/35 blur-[120px]" />
      <div className="absolute bottom-[-20%] left-[30%] h-[60vh] w-[60vh] animate-flotar rounded-full bg-[#14b8a6]/35 blur-[130px]" />
      <div className="absolute left-[55%] top-[55%] h-[40vh] w-[40vh] animate-flotar-lento rounded-full bg-[#8b5cf6]/25 blur-[120px]" />
      <div className="absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:48px_48px]" />
    </div>
  );
}
