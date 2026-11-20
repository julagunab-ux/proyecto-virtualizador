"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LINEAS, NIVELES, OPC_EJEMPLO, OPC_FUENTES, OPC_HERRAMIENTA } from "@/lib/kickoff";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";

export default function KickoffForm() {
  const router = useRouter();
  const [lineaSel, setLineaSel] = useState(LINEAS[0].codigo);
  const [lineaOtra, setLineaOtra] = useState("");
  const [titulo, setTitulo] = useState("");
  const [nivel, setNivel] = useState("FUN");
  const [periodo, setPeriodo] = useState("2026-2");
  const [herramienta, setHerramienta] = useState("storyline");
  const [ejemploIntegrador, setEjemploIntegrador] = useState("no");
  const [ejemploDesc, setEjemploDesc] = useState("");
  const [duracionObjetivo, setDuracionObjetivo] = useState("2 h de parte práctica");
  const [fuentesEstado, setFuentesEstado] = useState("pendiente");
  const [temario, setTemario] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);

    const linea = lineaSel === "OTRA" ? lineaOtra.trim().toUpperCase() : lineaSel;

    const res = await fetch("/api/cursos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        linea,
        titulo: titulo.trim(),
        nivel,
        periodo: periodo.trim(),
        herramienta,
        ejemploIntegrador,
        ejemploDesc: ejemploIntegrador === "no" ? "" : ejemploDesc,
        duracionObjetivo,
        fuentesEstado,
        temario,
      }),
    });

    setEnviando(false);

    if (!res.ok) {
      window.alert("No se pudo crear el curso. Revisa los campos.");
      return;
    }

    const curso = await res.json();
    router.push(fuentesEstado === "pendiente" ? `/cursos/${curso.id}` : `/cursos/${curso.id}/fuentes`);
  }

  return (
    <form onSubmit={enviar} className="tarjeta space-y-5">
      <div className="space-y-2">
        <Campo etiqueta="1. Línea del curso">
          <select value={lineaSel} onChange={(e) => setLineaSel(e.target.value)} className="w-full">
            {LINEAS.map((l) => (
              <option key={l.codigo} value={l.codigo}>
                {l.codigo} — {l.nombre}
              </option>
            ))}
            <option value="OTRA">Otra (definir código nuevo)</option>
          </select>
        </Campo>
        {lineaSel === "OTRA" && (
          <input
            aria-label="Código de la línea nueva"
            value={lineaOtra}
            onChange={(e) => setLineaOtra(e.target.value)}
            placeholder="Código corto de 3 letras, ej. ADM"
            maxLength={5}
            className="w-full"
            required
          />
        )}
      </div>

      <Campo etiqueta="2. Título del curso (se usa tal cual en la nomenclatura de archivos)">
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className="w-full" required />
      </Campo>

      <Campo etiqueta="3. Fuentes del contenido">
        <select value={fuentesEstado} onChange={(e) => setFuentesEstado(e.target.value)} className="w-full">
          {OPC_FUENTES.map((o) => (
            <option key={o.valor} value={o.valor}>{o.label}</option>
          ))}
        </select>
      </Campo>

      <div className="space-y-2">
        <Campo etiqueta="4. ¿El curso tendrá un ejemplo integrador?">
          <select value={ejemploIntegrador} onChange={(e) => setEjemploIntegrador(e.target.value)} className="w-full">
            {OPC_EJEMPLO.map((o) => (
              <option key={o.valor} value={o.valor}>{o.label}</option>
            ))}
          </select>
        </Campo>
        {ejemploIntegrador !== "no" && (
          <textarea
            aria-label="Descripción del ejemplo integrador"
            value={ejemploDesc}
            onChange={(e) => setEjemploDesc(e.target.value)}
            placeholder={
              ejemploIntegrador === "curso"
                ? "Describe el caso (empresa, dataset, problema) que se desarrollará a lo largo del curso"
                : "Describe el caso. Las lecciones donde aparece se marcan después, en el botón Editar de cada lección"
            }
            rows={2}
            className="w-full"
          />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Campo etiqueta="5. Nivel">
          <select value={nivel} onChange={(e) => setNivel(e.target.value)} className="w-full">
            {NIVELES.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="6. Periodo / cohorte (Año-Semestre)">
          <input value={periodo} onChange={(e) => setPeriodo(e.target.value)} className="w-full" required />
        </Campo>
      </div>

      <Campo etiqueta="7. Herramienta de destino">
        <select value={herramienta} onChange={(e) => setHerramienta(e.target.value)} className="w-full">
          {OPC_HERRAMIENTA.map((o) => (
            <option key={o.valor} value={o.valor}>{o.label}</option>
          ))}
        </select>
      </Campo>

      <Campo etiqueta="Duración objetivo por lección (se confirma aquí, no se asume)">
        <input value={duracionObjetivo} onChange={(e) => setDuracionObjetivo(e.target.value)} className="w-full" />
      </Campo>

      <Campo etiqueta="Temario (pégalo tal cual; es la base para proponer la arquitectura)">
        <textarea value={temario} onChange={(e) => setTemario(e.target.value)} rows={8} className="w-full" />
      </Campo>

      <Boton type="submit" variante="primario" disabled={enviando}>
        {enviando ? "Creando..." : "Crear curso"}
      </Boton>
    </form>
  );
}
