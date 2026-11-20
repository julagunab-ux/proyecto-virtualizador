"use client";

import { Campo } from "@/lib/types";
import CampoUI from "./ui/Campo";

export default function DynField({
  campo,
  value,
  onChange,
}: {
  campo: Campo;
  value: string;
  onChange: (value: string) => void;
}) {
  let control;

  if (campo.type === "largo") {
    control = <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} />;
  } else if (campo.type === "numero") {
    control = <input type="number" value={value} onChange={(e) => onChange(e.target.value)} />;
  } else if (campo.type === "imagen") {
    control = (
      <input
        type="text"
        placeholder="[Insertar captura de pantalla real de: ...]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else if (campo.type === "lista") {
    control = (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Selecciona...</option>
        {(campo.opciones || []).map((op) => (
          <option key={op} value={op}>{op}</option>
        ))}
      </select>
    );
  } else {
    // "corto" por defecto
    control = <input type="text" value={value} onChange={(e) => onChange(e.target.value)} />;
  }

  return <CampoUI etiqueta={campo.label}>{control}</CampoUI>;
}
