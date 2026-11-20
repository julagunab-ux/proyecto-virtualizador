"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Chip from "@/components/ui/Chip";

type FuenteVista = {
  id: string;
  titulo: string;
  consultable: boolean;
  motivo: string; // "" si es consultable
};

export default function EspecificacionesForm({
  leccionId,
  numInicial,
  notasIniciales,
  asignadasIniciales,
  fuentes,
}: {
  leccionId: string;
  numInicial: number | null;
  notasIniciales: string;
  asignadasIniciales: string[];
  fuentes: FuenteVista[];
}) {
  const router = useRouter();
  const [num, setNum] = useState(numInicial === null ? "" : String(numInicial));
  const [notas, setNotas] = useState(notasIniciales);
  const [sel, setSel] = useState<Set<string>>(new Set(asignadasIniciales));
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  function alternar(id: string) {
    setSel((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  }

  function asignarTodas() {
    setSel(new Set([...sel, ...fuentes.filter((f) => f.consultable).map((f) => f.id)]));
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje("");

    const res = await fetch(`/api/lecciones/${leccionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        numDiapositivas: num.trim() === "" ? null : Number(num),
        notas,
        fuentesIds: [...sel],
      }),
    });

    setGuardando(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMensaje(data.error ?? "No se pudo guardar");
      return;
    }

    setMensaje("Guardado");
    router.refresh();
  }

  return (
    <form onSubmit={guardar} className="tarjeta space-y-6">
      <Campo
        etiqueta="Número de diapositivas (confirmado por ti)"
        ayuda="Déjalo vacío si todavía no lo defines. Si lo llenas, queda confirmado y se anota en la bitácora."
      >
        <input
          type="number"
          min={1}
          max={100}
          value={num}
          onChange={(e) => setNum(e.target.value)}
          className="max-w-[10rem]"
        />
      </Campo>

      <fieldset className="space-y-2">
        <legend className="etiqueta">Fuentes de esta lección</legend>
        <button type="button" onClick={asignarTodas} className="enlace text-[13px]">
          Asignar todas las consultables
        </button>
        {fuentes.length === 0 && (
          <p className="text-sm text-texto-suave">El curso aún no tiene fuentes. Agrégalas en la pantalla de Fuentes.</p>
        )}
        <ul className="space-y-2">
          {fuentes.map((f) => (
            <li key={f.id}>
              <label className="flex items-start gap-3 text-sm min-h-[44px]">
                <input
                  type="checkbox"
                  checked={sel.has(f.id)}
                  disabled={!f.consultable && !sel.has(f.id)}
                  onChange={() => alternar(f.id)}
                  className="mt-0.5 flex-none"
                />
                <span>
                  {f.titulo}
                  {!f.consultable && (
                    <span className="ml-2">
                      <Chip estado="aviso" simbolo="!">{f.motivo}</Chip>
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <Campo etiqueta="Notas para esta lección">
        <textarea
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={5}
          maxLength={4000}
          placeholder="Enfoque, qué enfatizar, qué evitar, nivel de detalle, ejemplos que sí o no deben usarse..."
          className="w-full"
        />
      </Campo>

      <div className="flex flex-wrap items-center gap-3">
        <Boton type="submit" variante="primario" disabled={guardando}>
          {guardando ? "Guardando..." : "Guardar especificaciones"}
        </Boton>
        {mensaje && (
          <span role="status">
            <Chip estado={mensaje === "Guardado" ? "exito" : "error"} simbolo={mensaje === "Guardado" ? "✓" : "✕"}>
              {mensaje}
            </Chip>
          </span>
        )}
      </div>
    </form>
  );
}
