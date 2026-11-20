import type { CSSProperties } from "react";

/** Anillo con conic-gradient; el "n/total" va siempre dentro como texto. */
export default function AnilloProgreso({ valor, total, etiqueta }: { valor: number; total: number; etiqueta: string }) {
  const avance = total > 0 ? Math.min(1, valor / total) : 0;
  return (
    <div
      role="img"
      aria-label={`${etiqueta}: ${valor} de ${total}`}
      className="anillo"
      style={{ "--avance": avance } as CSSProperties}
    >
      <span aria-hidden>
        {valor}/{total}
      </span>
    </div>
  );
}
