"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";

export default function CrearLeccionForm({
  cursoId,
  siguienteNumero,
}: {
  cursoId: string;
  siguienteNumero: number;
}) {
  const router = useRouter();
  const [titulo, setTitulo] = useState("");
  const [numero, setNumero] = useState(siguienteNumero);
  const [objetivo, setObjetivo] = useState("");
  const [duracion, setDuracion] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/lecciones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cursoId, numero: Number(numero), titulo, objetivo, duracion }),
    });
    setLoading(false);
    setTitulo("");
    setObjetivo("");
    setDuracion("");
    setNumero(numero + 1);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="tarjeta space-y-3">
      <div className="flex flex-wrap gap-3">
        <input
          type="number"
          aria-label="Número de la lección"
          value={numero}
          onChange={(e) => setNumero(Number(e.target.value))}
          className="w-20"
        />
        <input
          aria-label="Título de la lección"
          placeholder="Título de la lección"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          className="flex-1 min-w-0"
          required
        />
        <input
          aria-label="Duración"
          placeholder="Duración (ej. 2 h)"
          value={duracion}
          onChange={(e) => setDuracion(e.target.value)}
          className="w-36"
        />
      </div>
      <input
        aria-label="Objetivo de la lección"
        placeholder="Objetivo de la lección"
        value={objetivo}
        onChange={(e) => setObjetivo(e.target.value)}
        className="w-full"
      />
      <Boton type="submit" variante="secundario" disabled={loading}>
        {loading ? "Creando..." : "Agregar lección"}
      </Boton>
    </form>
  );
}
