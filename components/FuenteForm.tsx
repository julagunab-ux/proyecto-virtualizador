"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TIPOS_FUENTE } from "@/lib/kickoff";
import Boton from "@/components/ui/Boton";

export default function FuenteForm({ cursoId }: { cursoId: string }) {
  const router = useRouter();
  const [tipo, setTipo] = useState("link");
  const [titulo, setTitulo] = useState("");
  const [url, setUrl] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [origen, setOrigen] = useState("usuario");
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const res = await fetch("/api/fuentes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cursoId, tipo, titulo, url, descripcion, origen }),
    });
    setGuardando(false);
    if (!res.ok) {
      window.alert("No se pudo guardar la fuente.");
      return;
    }
    setTitulo("");
    setUrl("");
    setDescripcion("");
    router.refresh();
  }

  return (
    <form onSubmit={enviar} className="tarjeta space-y-3">
      <div className="flex flex-wrap gap-3">
        <select aria-label="Tipo de fuente" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {TIPOS_FUENTE.map((t) => (
            <option key={t.valor} value={t.valor}>{t.label}</option>
          ))}
        </select>
        <input
          aria-label="Título de la fuente"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Título de la fuente"
          className="flex-1 min-w-0"
          required
        />
        <select aria-label="Origen" value={origen} onChange={(e) => setOrigen(e.target.value)} className="max-w-full">
          <option value="usuario">Aportada por mí</option>
          <option value="sugerida">Sugerida (pendiente de aprobación)</option>
        </select>
      </div>
      <input
        aria-label="URL o ubicación"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="URL o ubicación (link, ruta en Drive, etc.)"
        className="w-full"
      />
      <textarea
        aria-label="Descripción"
        value={descripcion}
        onChange={(e) => setDescripcion(e.target.value)}
        placeholder="Descripción: qué contiene y para qué lecciones sirve"
        rows={2}
        className="w-full"
      />
      <Boton type="submit" variante="secundario" disabled={guardando}>
        {guardando ? "Guardando..." : "Agregar fuente"}
      </Boton>
    </form>
  );
}
