"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";

export default function DecisionForm({
  cursoId,
  lecciones,
}: {
  cursoId: string;
  lecciones: string[];
}) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [leccionRef, setLeccionRef] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const res = await fetch("/api/decisiones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cursoId, texto, leccionRef, tipo: "nota" }),
    });
    setGuardando(false);
    if (!res.ok) {
      window.alert("No se pudo guardar la nota.");
      return;
    }
    setTexto("");
    router.refresh();
  }

  return (
    <form onSubmit={enviar} className="tarjeta space-y-3">
      <textarea
        aria-label="Decisión o cambio de criterio"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Decisión o cambio de criterio (ej. En la Lección 3 Uifcito sí será protagonista)"
        rows={2}
        className="w-full"
        required
      />
      <div className="flex flex-wrap gap-3 items-center">
        <select
          aria-label="A qué aplica"
          value={leccionRef}
          onChange={(e) => setLeccionRef(e.target.value)}
          className="max-w-full"
        >
          <option value="">Aplica a todo el curso</option>
          {lecciones.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <Boton type="submit" variante="secundario" disabled={guardando}>
          {guardando ? "Guardando..." : "Agregar a la bitácora"}
        </Boton>
      </div>
    </form>
  );
}
