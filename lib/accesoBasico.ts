// Autenticación básica (HTTP Basic) para toda la app. La usa proxy.ts.
// Nunca registra la clave ni la incluye en una respuesta.
import { createHash, timingSafeEqual } from "node:crypto";

export const REALM = "Plataforma de guiones";

export type ResultadoAcceso =
  | { permitido: true }
  | { permitido: false; estado: 401 | 503; mensaje: string; cabeceras: Record<string, string> };

type Entorno = { APP_USUARIO?: string; APP_CLAVE?: string; NODE_ENV?: string };

/** Compara en tiempo constante. El hash iguala las longitudes, así que tampoco filtra el largo. */
function iguales(a: string, b: string) {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

/** Lee "Basic base64(usuario:clave)". Devuelve null si la cabecera falta o está mal formada. */
export function leerCredenciales(cabecera: string | null): { usuario: string; clave: string } | null {
  const m = cabecera?.match(/^Basic\s+([A-Za-z0-9+/=]+)\s*$/i);
  if (!m) return null;
  let texto: string;
  try {
    texto = Buffer.from(m[1], "base64").toString("utf8");
  } catch {
    return null;
  }
  const i = texto.indexOf(":");
  if (i === -1) return null;
  return { usuario: texto.slice(0, i), clave: texto.slice(i + 1) };
}

export function verificarAcceso(cabeceraAuth: string | null, entorno: Entorno): ResultadoAcceso {
  const usuario = entorno.APP_USUARIO ?? "";
  const clave = entorno.APP_CLAVE ?? "";

  if (!usuario || !clave) {
    // En desarrollo, sin variables, se deja pasar; en producción nunca se sirve la app abierta.
    if (entorno.NODE_ENV !== "production") return { permitido: true };
    return { permitido: false, estado: 503, mensaje: "Acceso no configurado", cabeceras: {} };
  }

  const cred = leerCredenciales(cabeceraAuth);
  // Se comparan siempre las dos partes, aunque falle la primera, para no revelar cuál falló.
  const usuarioOk = iguales(cred?.usuario ?? "", usuario);
  const claveOk = iguales(cred?.clave ?? "", clave);
  if (cred && usuarioOk && claveOk) return { permitido: true };

  return {
    permitido: false,
    estado: 401,
    mensaje: "Se requiere autenticación",
    cabeceras: { "WWW-Authenticate": `Basic realm="${REALM}", charset="UTF-8"` },
  };
}
