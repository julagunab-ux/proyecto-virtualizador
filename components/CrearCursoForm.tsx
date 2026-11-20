"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";

export default function CrearCursoForm() {
  const router = useRouter();
  const [linea, setLinea] = useState("");
  const [titulo, setTitulo] = useState("");
  const [nivel, setNivel] = useState("FUN");
  const [periodo, setPeriodo] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/cursos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linea, titulo, nivel, periodo }),
    });
    setLoading(false);
    setLinea(""); setTitulo(""); setPeriodo("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="tarjeta flex flex-wrap gap-3">
      <input aria-label="Línea" placeholder="Línea (ej. CON)" value={linea} onChange={(e) => setLinea(e.target.value)} required />
      <input aria-label="Título del curso" placeholder="Título del curso" value={titulo} onChange={(e) => setTitulo(e.target.value)} className="flex-1" required />
      <select aria-label="Nivel" value={nivel} onChange={(e) => setNivel(e.target.value)}>
        <option value="FUN">FUN</option>
        <option value="INT">INT</option>
        <option value="AVA">AVA</option>
      </select>
      <input aria-label="Periodo" placeholder="Periodo (ej. 2026-2)" value={periodo} onChange={(e) => setPeriodo(e.target.value)} required />
      <Boton type="submit" variante="primario" disabled={loading}>
        {loading ? "Creando..." : "Crear curso"}
      </Boton>
    </form>
  );
}