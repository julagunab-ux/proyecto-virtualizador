import type { ReactNode } from "react";

export type TipoAviso = "info" | "exito" | "error" | "aviso";

/** Franja de vidrio con punto de color. Los errores usan role="alert"; el resto, role="status". */
export default function Aviso({
  tipo = "info",
  children,
  className = "",
}: {
  tipo?: TipoAviso;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`aviso ${tipo === "error" ? "aviso-error" : ""} ${className}`}>
      <span aria-hidden className={`punto estado-${tipo}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
