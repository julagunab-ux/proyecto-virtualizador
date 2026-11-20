"use client";

import { type IntentoVista, resumenTraza } from "@/lib/trazaIA";

/**
 * Línea de tiempo vertical de los intentos de la IA: un punto por intento (rojo el fallido,
 * verde con halo el que respondió) unidos por una línea de 2 px.
 * `anidada` la muestra sin desenfoque, para cuando se repite (una por capa).
 */
export default function TrazaIA({ traza, anidada = false }: { traza?: IntentoVista[] | null; anidada?: boolean }) {
  if (!traza?.length) return null;
  const hayExito = traza.some((t) => t.ok);

  return (
    <section
      role={hayExito ? "status" : "alert"}
      className={`${anidada ? "ficha" : "tarjeta"} ${hayExito ? "" : "aviso-error"}`}
    >
      <p className="flex items-start gap-2 font-semibold">
        <span aria-hidden className={`simbolo ${hayExito ? "estado-exito" : "estado-error"}`}>
          {hayExito ? "✓" : "✕"}
        </span>
        <span className="sr-only">{hayExito ? "Respondió:" : "Falló:"}</span>
        {resumenTraza(traza)}
      </p>
      <details className="mt-2" open={!hayExito}>
        <summary className="text-[13px] font-semibold underline decoration-[1.5px] underline-offset-[3px]">
          Ver todos los intentos
        </summary>
        <ol className="mt-3">
          {traza.map((t, idx) => (
            <li key={idx} className="relative flex gap-3 pb-4 last:pb-0">
              {/* Línea que une este punto con el siguiente */}
              {idx < traza.length - 1 && (
                <span aria-hidden className="absolute left-[5px] top-4 bottom-0 w-[2px] bg-borde-fuerte" />
              )}
              <span aria-hidden className={`punto mt-1.5 w-3 h-3 ${t.ok ? "estado-exito" : "estado-error"}`} />
              <div className="min-w-0 text-[13px]">
                <p className="flex flex-wrap gap-x-2">
                  <span className={`font-semibold ${t.ok ? "estado-exito" : "estado-error"}`}>
                    {t.ok ? "✓ Respondió" : "✕ Falló"}
                  </span>
                  <span className="font-mono break-all">{t.modelo}</span>
                  <span className="text-texto-suave">· llave {t.llave}</span>
                  <span className="text-texto-suave">· estado {t.estado}</span>
                  {t.ms != null && <span className="text-texto-suave">· {(t.ms / 1000).toFixed(1)} s</span>}
                </p>
                <p className="mt-0.5">{t.explicacion}</p>
              </div>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
