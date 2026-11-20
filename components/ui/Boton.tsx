import type { ButtonHTMLAttributes } from "react";

export type VarianteBoton = "primario" | "secundario" | "peligro";

export function clasesBoton(variante: VarianteBoton = "secundario", chico = false) {
  return `btn btn-${variante}${chico ? " btn-chico" : ""}`;
}

export default function Boton({
  variante = "secundario",
  chico = false,
  cargando = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: VarianteBoton;
  chico?: boolean;
  cargando?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`${clasesBoton(variante, chico)} ${className}`}
      {...resto}
    >
      {children}
    </button>
  );
}
