"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EstructuraIA } from "@/lib/generacion";
import type { IntentoVista } from "@/lib/trazaIA";
import TrazaIA from "@/components/TrazaIA";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Chip, { type Estado } from "@/components/ui/Chip";
import Aviso from "@/components/ui/Aviso";

type CapaVista = {
  id: string;
  numero: string;
  interaccion: string;
  generacion: string; // "" | "pendiente" | "generada" | "error"
  estado: string;
  errorGeneracion: string;
  numCitas: number;
  numAlertas: number;
};

const ETIQUETA: Record<string, string> = {
  "": "manual",
  pendiente: "pendiente",
  generando: "generando...",
  generada: "generada (borrador)",
  error: "error",
};

const ESTADO_CAPA: Record<string, { estado: Estado; simbolo?: string }> = {
  pendiente: { estado: "neutro" },
  generando: { estado: "aviso", simbolo: "…" },
  generada: { estado: "exito", simbolo: "✓" },
  error: { estado: "error", simbolo: "✕" },
};

export default function GenerarLeccion({
  leccionId,
  tieneDiapositivas,
  propuestaInicial,
  capasIniciales,
}: {
  leccionId: string;
  tieneDiapositivas: boolean;
  propuestaInicial: EstructuraIA | null;
  capasIniciales: CapaVista[];
}) {
  const router = useRouter();
  const [propuesta, setPropuesta] = useState<EstructuraIA | null>(propuestaInicial);
  const [instrucciones, setInstrucciones] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");

  const [capas, setCapas] = useState<CapaVista[]>(capasIniciales);
  const [hechas, setHechas] = useState(0);
  const [total, setTotal] = useState(0);
  const [ejecutando, setEjecutando] = useState(false);
  const detener = useRef(false);
  const [confirmando, setConfirmando] = useState<string | null>(null); // capa con "¿Reemplazar?" visible

  // Una traza por acción: la de la estructura va bajo su botón; la de cada capa, en su fila.
  const [trazaEstructura, setTrazaEstructura] = useState<IntentoVista[] | null>(null);
  const [trazasCapa, setTrazasCapa] = useState<Record<string, IntentoVista[]>>({});

  function guardarTrazaCapa(id: string, traza?: IntentoVista[]) {
    setTrazasCapa((prev) => {
      const sig = { ...prev };
      if (traza?.length) sig[id] = traza;
      else delete sig[id];
      return sig;
    });
  }

  async function proponer() {
    setTrabajando(true);
    setError("");
    setTrazaEstructura(null);
    const res = await fetch(`/api/lecciones/${leccionId}/estructura`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instrucciones }),
    });
    const data = await res.json().catch(() => ({}));
    setTrabajando(false);
    setTrazaEstructura(data.traza ?? null);
    if (!res.ok) {
      setError(data.error ?? "No se pudo proponer la estructura");
      return;
    }
    setPropuesta(data.estructura);
  }

  async function aprobar() {
    if (!window.confirm("Se crearán las diapositivas y capas de esta propuesta en la lección. ¿Continuar?")) return;
    setTrabajando(true);
    setError("");
    const res = await fetch(`/api/lecciones/${leccionId}/estructura/aprobar`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setTrabajando(false);
    if (!res.ok) {
      setError(data.error ?? "No se pudo crear la estructura");
      return;
    }
    router.refresh();
  }

  function marcar(id: string, cambios: Partial<CapaVista>) {
    setCapas((prev) => prev.map((c) => (c.id === id ? { ...c, ...cambios } : c)));
  }

  const esPendiente = (c: CapaVista) =>
    (c.generacion === "pendiente" || c.generacion === "error") && c.estado !== "aprobada";

  async function regenerar(id: string) {
    setConfirmando(null);
    setError("");
    marcar(id, { generacion: "generando", errorGeneracion: "" });
    guardarTrazaCapa(id);
    try {
      const res = await fetch(`/api/capas/${id}/generar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forzar: true }),
      });
      const data = await res.json().catch(() => ({}));
      guardarTrazaCapa(id, data.traza);
      if (res.ok) {
        marcar(id, { generacion: "generada", errorGeneracion: "", numCitas: data.numCitas ?? 0, numAlertas: data.numAlertas ?? 0 });
      } else {
        marcar(id, { generacion: "error", errorGeneracion: data.error ?? "Error" });
      }
    } catch {
      marcar(id, { generacion: "error", errorGeneracion: "No se pudo conectar con el servidor" });
    }
    router.refresh();
  }

  async function generarPendientes() {
    const cola = capas.filter(esPendiente).map((c) => c.id);
    if (cola.length === 0) return;

    setEjecutando(true);
    setError("");
    detener.current = false;
    setTotal(cola.length);
    setHechas(0);

    let erroresSeguidos = 0;

    for (const id of cola) {
      if (detener.current) break;
      marcar(id, { generacion: "generando", errorGeneracion: "" });
      guardarTrazaCapa(id);

      try {
        const res = await fetch(`/api/capas/${id}/generar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const data = await res.json().catch(() => ({}));
        guardarTrazaCapa(id, data.traza);

        if (res.ok) {
          marcar(id, { generacion: "generada", errorGeneracion: "", numCitas: data.numCitas ?? 0, numAlertas: data.numAlertas ?? 0 });
          erroresSeguidos = 0;
        } else {
          marcar(id, { generacion: "error", errorGeneracion: data.error ?? "Error" });
          erroresSeguidos++;
        }
      } catch {
        marcar(id, { generacion: "error", errorGeneracion: "No se pudo conectar con el servidor" });
        erroresSeguidos++;
      }

      setHechas((h) => h + 1);

      if (erroresSeguidos >= 3) {
        setError("Se detuvo tras 3 errores seguidos. Revisa las llaves, el crédito o los modelos y vuelve a intentar.");
        break;
      }
    }

    setEjecutando(false);
    router.refresh();
  }


  const pendientes = capas.filter(esPendiente).length;

  return (
    <div className="space-y-8">
      {error && <Aviso tipo="error">✕ {error}</Aviso>}

      {/* Etapa 1: estructura */}
      {!tieneDiapositivas && (
        <section className="tarjeta space-y-4">
          <h2 className="text-lg">Etapa 1: estructura</h2>

          <div className="space-y-3">
            <Campo etiqueta="Instrucciones adicionales para la propuesta (opcional)">
              <textarea
                value={instrucciones}
                onChange={(e) => setInstrucciones(e.target.value)}
                rows={3}
                maxLength={1500}
                placeholder="Por ejemplo: empezar con un panorama general; usar menos tarjetas y más ejemplos; separar el flujo en dos diapositivas..."
                className="w-full"
              />
            </Campo>
            <Boton variante="primario" onClick={proponer} disabled={trabajando} cargando={trabajando}>
              {trabajando ? "Trabajando..." : propuesta ? "Proponer otra estructura" : "Proponer estructura"}
            </Boton>
            <TrazaIA traza={trazaEstructura} />
          </div>

          {propuesta && (
            <div className="space-y-4">
              <ol className="space-y-3">
                {propuesta.diapositivas.map((d, i) => (
                  <li key={i} className="ficha">
                    <p className="text-sm font-bold">
                      Diapositiva {i + 1}: {d.titulo}
                    </p>
                    {d.idea && <p className="text-[13px] text-texto-suave mb-2">{d.idea}</p>}
                    <ul className="space-y-1">
                      {d.capas.map((c, j) => (
                        <li key={j} className="text-sm">
                          <span className="text-texto-suave">
                            {i + 1}.{j + 1}
                          </span>{" "}
                          <span className="font-bold">{c.interaccion}</span>
                          {c.ejemplo && (
                            <Chip estado="info" className="ml-2">
                              Ejemplo
                            </Chip>
                          )}
                          <span> — {c.resumen}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>

              <Boton variante="primario" onClick={aprobar} disabled={trabajando}>
                Aprobar y crear estructura en la lección
              </Boton>
              <p className="text-[13px] text-texto-suave">
                Después de aprobar podrás editar, borrar o agregar diapositivas y capas con las pantallas normales.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Etapa 2: contenido */}
      {tieneDiapositivas && (
        <section className="tarjeta space-y-4">
          <h2 className="text-lg">Etapa 2: contenido de las capas</h2>

          <div className="flex flex-wrap items-center gap-3">
            <Boton
              variante="primario"
             
              onClick={generarPendientes}
              disabled={ejecutando || pendientes === 0}
              cargando={ejecutando}
            >
              {ejecutando ? "Generando..." : `Generar contenido de ${pendientes} capa(s) pendiente(s)`}
            </Boton>
            {!ejecutando && pendientes === 0 && (
              <span className="text-[13px] font-semibold"><span aria-hidden className="estado-exito">✓ </span>No hay capas pendientes ni con error.</span>
            )}
            {ejecutando && (
              <button onClick={() => (detener.current = true)} className="enlace text-sm">
                Detener después de la capa actual
              </button>
            )}
          </div>

          {(ejecutando || total > 0) && (
            <div>
              <div
                role="progressbar"
                aria-label="Avance de la generación"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={hechas}
                className="h-3 overflow-hidden rounded-pildora border border-borde bg-vidrio-fuerte"
              >
                <div className="h-full rounded-pildora bg-exito" style={{ width: `${total ? (hechas / total) * 100 : 0}%` }} />
              </div>
              <p className="text-[13px] font-bold mt-1">
                {hechas} de {total}
              </p>
            </div>
          )}

          <ul className="space-y-3">
            {capas.map((c) => (
              <li key={c.id} className="ficha text-sm flex flex-wrap gap-2 items-center">
                <span className="text-texto-suave w-10">{c.numero}</span>
                <span className="font-bold">{c.interaccion}</span>
                <Chip estado={ESTADO_CAPA[c.generacion]?.estado ?? "neutro"} simbolo={ESTADO_CAPA[c.generacion]?.simbolo}>
                  {ETIQUETA[c.generacion] ?? c.generacion}
                </Chip>
                {c.estado === "aprobada" && (
                  <Chip estado="exito" simbolo="✓">
                    aprobada
                  </Chip>
                )}
                {c.generacion === "generada" && (
                  <span className={`text-[13px] ${c.numAlertas > 0 ? "font-bold" : "text-texto-suave"}`}>
                    {c.numAlertas > 0 && <span aria-hidden>! </span>}
                    {c.numCitas} cita(s) · {c.numAlertas} alerta(s)
                  </span>
                )}
                {c.generacion === "error" && c.errorGeneracion && (
                  <span className="text-[13px] w-full">✕ {c.errorGeneracion}</span>
                )}
                {(c.generacion === "generada" || c.generacion === "error") && c.estado !== "aprobada" && !ejecutando && (
                  confirmando === c.id ? (
                    <span className="flex flex-wrap gap-3">
                      <Boton chico variante="peligro" onClick={() => regenerar(c.id)}>
                        ¿Reemplazar el contenido?
                      </Boton>
                      <Boton chico onClick={() => setConfirmando(null)}>
                        Cancelar
                      </Boton>
                    </span>
                  ) : (
                    <button onClick={() => setConfirmando(c.id)} className="enlace text-[13px]">
                      Regenerar
                    </button>
                  )
                )}
                {trazasCapa[c.id] && (
                  <div className="w-full">
                    <TrazaIA traza={trazasCapa[c.id]} anidada />
                  </div>
                )}
              </li>
            ))}
          </ul>

          <p className="text-[13px] text-texto-suave">
            Todo lo generado queda como borrador. Revisa cada capa en el editor y apruébala cuando esté correcta.
            Las capas con error se pueden reintentar con el mismo botón.
          </p>
        </section>
      )}
    </div>
  );
}
