/** Sesión firmada en una cookie (HMAC-SHA256 con SESSION_SECRET). Sirve en el servidor y en el middleware (Web Crypto). */
export type Sesion = { correo: string; nombre: string; rol: string; exp: number };
export const COOKIE = "sesion";
export const DURACION = 30 * 24 * 3600; // 30 días

// base64url sin Buffer: el middleware corre en el runtime Edge
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const desdeB64 = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((t.length + 3) % 4)), (ch) => ch.charCodeAt(0));
const enc = new TextEncoder();

async function clave(secreto: string) {
  return crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function firmar(s: Omit<Sesion, "exp">, secreto: string): Promise<string> {
  const datos = b64(enc.encode(JSON.stringify({ ...s, exp: Math.floor(Date.now() / 1000) + DURACION })));
  const firma = await crypto.subtle.sign("HMAC", await clave(secreto), enc.encode(datos));
  return `${datos}.${b64(firma)}`;
}

export async function leer(valor: string | undefined, secreto: string): Promise<Sesion | null> {
  if (!valor || !valor.includes(".")) return null;
  const [datos, firma] = valor.split(".");
  try {
    const ok = await crypto.subtle.verify("HMAC", await clave(secreto), desdeB64(firma), enc.encode(datos));
    if (!ok) return null;
    const s = JSON.parse(new TextDecoder().decode(desdeB64(datos))) as Sesion;
    return s.exp > Date.now() / 1000 ? s : null;
  } catch { return null; }
}
