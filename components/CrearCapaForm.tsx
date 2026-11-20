"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";

export default function CrearCapaForm({
  diapositivaId,
  siguienteNumero,
  interacciones,
}: {
  diapositivaId: string;
  siguienteNumero: string;
  interacciones: string[];
}) {
  const router = useRouter();
  const [numero, setNumero] = useState(siguienteNumero);
  const [interaccion, setInteraccion] = useState(interacciones[0] || "");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/capas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diapositivaId, numero, interaccion }),
    });
    setLoading(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="tarjeta flex flex-wrap gap-3">
      <input aria-label="Número de la capa" value={numero} onChange={(e) => setNumero(e.target.value)} className="w-20" />
      <select aria-label="Interacción" value={interaccion} onChange={(e) => setInteraccion(e.target.value)} className="flex-1 min-w-0">
        {interacciones.map((nombre) => (
          <option key={nombre} value={nombre}>{nombre}</option>
        ))}
      </select>
      <Boton type="submit" variante="secundario" disabled={loading}>
        {loading ? "Creando..." : "Agregar capa"}
      </Boton>
    </form>
  );
}