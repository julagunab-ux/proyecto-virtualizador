import type { HTMLAttributes } from "react";

/** Superficie de vidrio. Es la única superficie con backdrop-filter; para elementos repetidos usa la clase "ficha". */
export default function Tarjeta({
  como: Etiqueta = "div",
  className = "",
  ...resto
}: HTMLAttributes<HTMLElement> & { como?: "div" | "section" | "li" | "article" }) {
  return <Etiqueta className={`tarjeta ${className}`} {...resto} />;
}
