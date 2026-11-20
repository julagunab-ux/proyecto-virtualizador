"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";

export default function CrearDiapositivaForm({ leccionId, siguienteNumero }: { leccionId: string; siguienteNumero: number }) {
  const router = useRouter();
  const [titulo, setTitulo] = useState("");
  const [numero, setNumero] = useState(siguienteNumero);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/diapositivas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leccionId, numero: Number(numero), titulo }),
    });
    setLoading(false);
    setTitulo("");
    setNumero(numero + 1);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="tarjeta flex flex-wrap gap-3">
      <input type="number" aria-label="Número de la diapositiva" value={numero} onChange={(e) => setNumero(Number(e.target.value))} className="w-20" />
      <input aria-label="Título de la diapositiva" placeholder="Título de la diapositiva" value={titulo} onChange={(e) => setTitulo(e.target.value)} className="flex-1 min-w-0" required />
      <Boton type="submit" variante="secundario" disabled={loading}>
        {loading ? "Creando..." : "Agregar diapositiva"}
      </Boton>
    </form>
  );
}