import type { ReactNode } from "react";

export type Estado = "exito" | "error" | "aviso" | "info" | "neutro";

/** Píldora de estado: punto de color Y texto (nunca solo color). */
export default function Chip({
  estado = "neutro",
  simbolo,
  children,
  className = "",
}: {
  estado?: Estado;
  simbolo?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={`chip ${className}`}>
      <span aria-hidden className={`punto estado-${estado}`} />
      {simbolo && (
        <span aria-hidden className={`estado-${estado}`}>
          {simbolo}
        </span>
      )}
      {children}
    </span>
  );
}

/** Símbolo ✓ / ✕ / ! con color de estado. El significado va también en texto (sr-only). */
export function Simbolo({ tipo, texto }: { tipo: "ok" | "falla" | "aviso"; texto?: string }) {
  const s = {
    ok: { c: "✓", e: "exito", t: "Correcto" },
    falla: { c: "✕", e: "error", t: "Falta" },
    aviso: { c: "!", e: "aviso", t: "Aviso" },
  }[tipo];
  return (
    <>
      <span aria-hidden className={`simbolo estado-${s.e}`}>
        {s.c}
      </span>
      <span className="sr-only">{texto ?? s.t}:</span>
    </>
  );
}
