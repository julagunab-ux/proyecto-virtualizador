import type { ReactNode } from "react";

/** Tabla con borde grueso; en pantallas estrechas se desplaza dentro de su caja, no la página. */
export default function Tabla({
  encabezados,
  children,
  className = "",
}: {
  encabezados: string[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`tabla-caja ${className}`}>
      <table className="tabla">
        <thead>
          <tr>
            {encabezados.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
