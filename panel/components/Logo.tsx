/* eslint-disable @next/next/no-img-element */
/** Logo de Alzatec (sacado de alzatec.com). Hay dos versiones: la oscura tiene "TEC" en blanco;
 *  globals.css muestra la que corresponde al tema. "sinLema" quita "Su seguridad en alto" (para tamaños chicos). */
export function Logo({ className = "", sinLema = false }: { className?: string; sinLema?: boolean }) {
  const f = sinLema ? "-sin-lema" : "";
  return (
    <span className={`inline-flex ${className}`}>
      <img src={`/logo/alzatec-claro${f}.png`} alt="Alzatec" className="logo-claro h-full w-auto select-none" draggable={false} />
      <img src={`/logo/alzatec-oscuro${f}.png`} alt="Alzatec" className="logo-oscuro h-full w-auto select-none" draggable={false} />
    </span>
  );
}
