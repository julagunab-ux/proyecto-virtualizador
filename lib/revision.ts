export type Cita = { fuenteId: string; titulo: string; pagina?: number; fragmento: string };

export type Alerta = {
  codigo: "SME_PENDIENTE" | "SIN_CITAS" | "CIFRA_SIN_FUENTE";
  nivel: "aviso";
  texto: string;
};

export function contarSME(textos: string[]): number {
  return textos.reduce((n, t) => n + (t.match(/\[SME:/gi)?.length ?? 0), 0);
}

// Referencias normativas, porcentajes y unidades tributarias: lo que más daño hace si se inventa.
const REFERENCIAS =
  /(?:\b(?:ley|decreto|resoluci[oó]n|art[ií]culo|art\.)\s+\d[\d./-]*|\b\d+(?:[.,]\d+)?\s?%|\b\d+(?:[.,]\d+)?\s?(?:UVT|SMMLV|SMLMV)\b)/gi;

const plano = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/**
 * Heurística: NO es una verificación factual. Detecta referencias que la capa menciona
 * y que no aparecen en los fragmentos recuperados ni en el brief/notas. Puede dar falsos positivos.
 */
export function calcularAlertas(p: {
  textos: string[]; // todo el texto generado (explicación, visual, audio, ítems)
  citas: Cita[];
  contexto: string[]; // fragmentos recuperados + brief + objetivo + notas
}): Alerta[] {
  const alertas: Alerta[] = [];
  const sme = contarSME(p.textos);

  if (sme > 0) {
    alertas.push({
      codigo: "SME_PENDIENTE",
      nivel: "aviso",
      texto: `${sme} marcador(es) [SME] por resolver con el experto antes de producir.`,
    });
  }

  if (p.citas.length === 0 && sme === 0) {
    alertas.push({
      codigo: "SIN_CITAS",
      nivel: "aviso",
      texto: "La capa no cita ninguna fuente ni marca [SME]. Confirma que no afirma datos técnicos sin respaldo.",
    });
  }

  const base = plano(p.contexto.join(" "));
  const sinFuente = new Set<string>();
  for (const t of p.textos) {
    for (const m of t.match(REFERENCIAS) ?? []) {
      if (!base.includes(plano(m))) sinFuente.add(m.trim());
    }
  }
  if (sinFuente.size > 0) {
    alertas.push({
      codigo: "CIFRA_SIN_FUENTE",
      nivel: "aviso",
      texto: `No aparecen en las fuentes recuperadas: ${[...sinFuente].slice(0, 5).join("; ")}. Verifica contra la fuente oficial.`,
    });
  }

  return alertas;
}
