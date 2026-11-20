"use client";

import { useState } from "react";
import type { RespuestaBusqueda } from "@/lib/busqueda";
import Boton from "@/components/ui/Boton";
import Aviso from "@/components/ui/Aviso";

export default function BusquedaFuentes({ cursoId }: { cursoId: string }) {
  const [consulta, setConsulta] = useState("");
  const [k, setK] = useState(6);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [respuesta, setRespuesta] = useState<RespuestaBusqueda | null>(null);

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (!consulta.trim()) return;
    setCargando(true);
    setError("");
    setRespuesta(null);

    try {
      const res = await fetch("/api/busqueda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cursoId, consulta, k }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Error en la búsqueda");
      else setRespuesta(data);
    } catch {
      setError("No se pudo conectar con el servidor");
    }
    setCargando(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={buscar} className="space-y-3">
        <textarea
          aria-label="Consulta"
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Escribe una pregunta o un tema, por ejemplo: ¿Cómo se registra una factura de venta?"
          className="w-full"
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="etiqueta flex items-center gap-2">
            Resultados:{" "}
            <select value={k} onChange={(e) => setK(Number(e.target.value))}>
              {[3, 6, 10].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <Boton type="submit" variante="primario" disabled={cargando || !consulta.trim()}>
            {cargando ? "Buscando..." : "Buscar"}
          </Boton>
          {!cargando && !consulta.trim() && (
            <span className="text-[13px] text-texto-suave"><span aria-hidden className="estado-error">✕ </span>Escribe una consulta para buscar.</span>
          )}
        </div>
      </form>

      {error && <Aviso tipo="error">✕ {error}</Aviso>}

      {respuesta?.aviso && <Aviso tipo="aviso">! {respuesta.aviso}</Aviso>}

      {respuesta && !respuesta.aviso && (
        <p className="text-[13px] text-texto-suave">
          Se consultaron {respuesta.fuentesConsultadas} fuente(s) aprobada(s). {respuesta.resultados.length} resultado(s).
        </p>
      )}

      <ul className="space-y-4">
        {respuesta?.resultados.map((r) => (
          <li key={r.id} className="ficha">
            <div className="flex flex-wrap justify-between gap-3 text-[13px] text-texto-suave mb-1">
              <span>
                {r.titulo}
                {r.pagina !== undefined && ` — pág. ${r.pagina}`}
              </span>
              <span>similitud {r.puntaje.toFixed(2)}</span>
            </div>
            <p className="text-sm whitespace-pre-wrap">{r.texto}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
