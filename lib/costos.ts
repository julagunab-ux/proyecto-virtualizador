import { prisma } from "@/lib/prisma";
import type { IntentoVista } from "@/lib/trazaIA";

type Precio = { entrada: number; salida: number };

function precios(): Record<string, Precio> {
  try {
    return JSON.parse(process.env.AI_PRECIOS ?? "{}");
  } catch {
    return {};
  }
}

/** Costo estimado en USD, o null si el modelo no tiene precio configurado. */
export function estimarCosto(modelo: string, tokensEntrada: number, tokensSalida: number): number | null {
  const tabla = precios();
  const clave = Object.keys(tabla).find((k) => k === modelo || modelo.startsWith(k) || k.startsWith(modelo));
  if (!clave) return null;
  const p = tabla[clave];
  const entrada = Number(p?.entrada);
  const salida = Number(p?.salida);
  if (!Number.isFinite(entrada) || !Number.isFinite(salida)) return null;
  return (tokensEntrada * entrada + tokensSalida * salida) / 1_000_000;
}

export type DatosUso = {
  cursoId: string;
  leccionId?: string;
  capaId?: string;
  tipo: "estructura" | "capa";
  modelo?: string;
  tokensEntrada?: number;
  tokensSalida?: number;
  ms?: number;
  ok: boolean;
  error?: string;
  intentos?: IntentoVista[];
};

/** Registra el uso. Nunca lanza: un fallo aquí no debe romper la generación. */
export async function registrarUso(d: DatosUso) {
  try {
    const tin = d.tokensEntrada ?? 0;
    const tout = d.tokensSalida ?? 0;
    await prisma.registroUso.create({
      data: {
        cursoId: d.cursoId,
        leccionId: d.leccionId,
        capaId: d.capaId,
        tipo: d.tipo,
        modelo: d.modelo ?? "",
        tokensEntrada: tin,
        tokensSalida: tout,
        costoUsd: d.modelo ? estimarCosto(d.modelo, tin, tout) : null,
        ms: d.ms ?? 0,
        ok: d.ok,
        error: (d.error ?? "").slice(0, 300),
        ...(d.intentos ? { intentos: JSON.parse(JSON.stringify(d.intentos)) } : {}),
      },
    });
  } catch (e) {
    console.error("No se pudo registrar el uso de IA", e);
  }
}

/** true si el curso ya alcanzó el tope diario de tokens (AI_TOPE_TOKENS_DIA). */
export async function topeDiarioExcedido(cursoId: string): Promise<boolean> {
  const tope = Number(process.env.AI_TOPE_TOKENS_DIA ?? 0);
  if (!tope || tope <= 0) return false;
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const r = await prisma.registroUso.aggregate({
    where: { cursoId, creadoEn: { gte: desde } },
    _sum: { tokensEntrada: true, tokensSalida: true },
  });
  return (r._sum.tokensEntrada ?? 0) + (r._sum.tokensSalida ?? 0) >= tope;
}
