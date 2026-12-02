import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "crypto";

/** Claves del panel: se guarda solo su huella (scrypt con sal), nunca la clave. */
const derivar = (clave: string, sal: Buffer) =>
  new Promise<Buffer>((ok, mal) => scrypt(clave, sal, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? mal(e) : ok(k))));

export async function huellaDeClave(clave: string) {
  const sal = randomBytes(16);
  return ["scrypt", sal.toString("hex"), (await derivar(clave, sal)).toString("hex")].join(":");
}

export async function claveCorrecta(clave: string, huella: string | undefined) {
  const [tipo, sal, hash] = (huella || "").split(":");
  if (tipo !== "scrypt" || !sal || !hash) return false;
  const k = await derivar(clave, Buffer.from(sal, "hex"));
  const esperado = Buffer.from(hash, "hex");
  return k.length === esperado.length && timingSafeEqual(k, esperado);
}

export function problemaDeClave(clave: string): string | null {
  if (clave.length < 8) return "La clave debe tener al menos 8 caracteres";
  if (!/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(clave) || !/\d/.test(clave)) return "La clave debe tener letras y números";
  return null;
}
