"use client";

import { useState } from "react";
import type { IntentoVista } from "@/lib/trazaIA";
import TrazaIA from "@/components/TrazaIA";
import Boton from "@/components/ui/Boton";
import Aviso from "@/components/ui/Aviso";
import Tabla from "@/components/ui/Tabla";
import Chip from "@/components/ui/Chip";

type ResultadoModelo = {
  modelo: string;
  ok: boolean;
  respondio?: string;
  ms?: number;
  error?: string;
  traza: IntentoVista[];
};

type Respuesta = {
  llavesConfiguradas: number;
  modelosConfigurados: number;
  porModelo: ResultadoModelo[];
  cadena: Omit<ResultadoModelo, "modelo">;
};


export default function DiagnosticoIA() {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [datos, setDatos] = useState<Respuesta | null>(null);

  async function probar() {
    setCargando(true);
    setError("");
    try {
      const res = await fetch("/api/ia/prueba");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "No se pudo ejecutar la prueba");
      else setDatos(data);
    } catch {
      setError("No se pudo conectar con el servidor");
    }
    setCargando(false);
  }

  return (
    <div className="space-y-4">
      <Boton variante="primario" onClick={probar} disabled={cargando} cargando={cargando}>
        {cargando ? "Probando..." : "Probar ahora"}
      </Boton>
      <p className="text-[13px] text-texto-suave">
        Prueba cada modelo de AI_MODELS por separado y luego la cadena completa. Gasta pocos tokens (hasta 300 de
        salida por intento).
      </p>

      {error && <Aviso tipo="error">✕ {error}</Aviso>}

      {datos && (
        <>
          <p className="text-sm font-bold">
            {datos.llavesConfiguradas} llave(s) y {datos.modelosConfigurados} modelo(s) configurados.
          </p>

          <Tabla encabezados={["Modelo", "Resultado", "Respondió", "Tiempo", "Motivo"]}>
            {datos.porModelo.map((m) => {
              const fallos = m.traza.filter((t) => !t.ok);
              return (
                <tr key={m.modelo}>
                  <td className="font-mono break-all">{m.modelo}</td>
                  <td>
                    <Chip estado={m.ok ? "exito" : "error"} simbolo={m.ok ? "✓" : "✕"}>
                      {m.ok ? "funciona" : "falla"}
                    </Chip>
                  </td>
                  <td className="font-mono break-all">{m.respondio ?? "—"}</td>
                  <td className="whitespace-nowrap">{m.ms != null ? `${(m.ms / 1000).toFixed(1)} s` : "—"}</td>
                  <td className="min-w-[14rem]">
                    {fallos.length
                      ? fallos.map((t, i) => (
                          <p key={i}>
                            Llave {t.llave}: {t.explicacion}
                          </p>
                        ))
                      : m.ok
                      ? "—"
                      : m.error}
                  </td>
                </tr>
              );
            })}
          </Tabla>

          <h2 className="text-lg">Cadena completa (como la usa la app)</h2>
          {datos.cadena.traza.length ? (
            <TrazaIA traza={datos.cadena.traza} />
          ) : (
            <Aviso tipo="error">✕ {datos.cadena.error}</Aviso>
          )}
        </>
      )}
    </div>
  );
}
