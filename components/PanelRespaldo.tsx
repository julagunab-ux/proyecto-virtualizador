"use client";

import type { Alerta, Cita } from "@/lib/revision";
import { Simbolo } from "./ui/Chip";

export default function PanelRespaldo({
  generacion,
  citas,
  alertas,
  aprobada,
  revisada,
  onRevisada,
}: {
  generacion: string;
  citas: Cita[];
  alertas: Alerta[];
  aprobada: boolean;
  revisada: boolean;
  onRevisada: (v: boolean) => void;
}) {
  if (generacion !== "generada") return null;

  return (
    <section className="tarjeta text-sm space-y-4">
      <h3 className="text-base">Respaldo y revisión (borrador generado por IA)</h3>

      <div className="ficha">
        <p className="etiqueta mb-1">Fuentes citadas</p>
        {citas.length === 0 ? (
          <p className="flex items-center gap-2">
            <Simbolo tipo="aviso" />
            La capa no cita fuentes.
          </p>
        ) : (
          <ul className="list-disc pl-5 space-y-2">
            {citas.map((c, i) => (
              <li key={i}>
                <span className="font-bold">{c.titulo}</span>
                {c.pagina !== undefined && c.pagina !== null && ` (p. ${c.pagina})`}
                <span className="block text-texto-suave">“{c.fragmento}”</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="ficha">
        <p className="etiqueta mb-1">Alertas</p>
        {alertas.length === 0 ? (
          <p className="text-texto-suave">Sin alertas automáticas. Esto no sustituye la revisión.</p>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a, i) => (
              <li key={i} className="flex items-start gap-2">
                <Simbolo tipo="aviso" />
                {a.texto}
              </li>
            ))}
          </ul>
        )}
      </div>

      {!aprobada && (
        <label className="flex items-start gap-3 font-bold min-h-[44px]">
          <input type="checkbox" checked={revisada} onChange={(e) => onRevisada(e.target.checked)} className="mt-0.5 flex-none" />
          <span>Revisé las citas y las alertas de esta capa.</span>
        </label>
      )}
    </section>
  );
}
