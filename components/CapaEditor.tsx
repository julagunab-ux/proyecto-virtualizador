"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { CapaData, InteraccionCatalogoData, ItemData } from "@/lib/types";
import Repeater from "./Repeater";
import BotonEliminar from "./BotonEliminar";
import PanelRespaldo from "./PanelRespaldo";
import Boton from "./ui/Boton";
import Campo from "./ui/Campo";
import Chip from "./ui/Chip";
import Aviso from "./ui/Aviso";

export default function CapaEditor({ id }: { id: string }) {
  const router = useRouter();
  const [capa, setCapa] = useState<CapaData | null>(null);
  const [catalogo, setCatalogo] = useState<InteraccionCatalogoData | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [revisada, setRevisada] = useState(false);

  // Carga inicial: la capa (con items) + su definición de interacción
  useEffect(() => {
    async function cargar() {
      const resCapa = await fetch(`/api/capas/${id}`);
      const dataCapa: CapaData = await resCapa.json();
      setCapa(dataCapa);
      setRevisada(!!dataCapa.revisadaEn);

      const resCat = await fetch(`/api/interacciones`);
      const todas: InteraccionCatalogoData[] = await resCat.json();
      const encontrada = todas.find((c) => c.nombre === dataCapa.interaccion) || null;
      setCatalogo(encontrada);
    }
    cargar();
  }, [id]);

  // Autosave con debounce de los campos simples de la capa
  const guardarCapa = useCallback(
    async (cambios: Partial<CapaData>) => {
      setGuardando(true);
      await fetch(`/api/capas/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cambios),
      });
      setGuardando(false);
    },
    [id]
  );

  function actualizarCampo<K extends keyof CapaData>(campo: K, valor: CapaData[K]) {
    if (!capa) return;
    const actualizada = { ...capa, [campo]: valor };
    setCapa(actualizada);

    // debounce simple de 600ms por campo
    const timeoutId = setTimeout(() => guardarCapa({ [campo]: valor }), 600);
    return () => clearTimeout(timeoutId);
  }

  async function agregarItem(kind: string) {
    if (!capa) return;
    const orden = capa.items.filter((i) => i.kind === kind).length + 1;

    const res = await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        capaId: capa.id,
        kind,
        orden,
        datos: {},
        tieneImagen: false,
        imagenDesc: "",
        tieneAudio: false,
        audioTexto: "",
      }),
    });
    const nuevo: ItemData = await res.json();
    setCapa({ ...capa, items: [...capa.items, nuevo] });
  }

  async function actualizarItem(item: ItemData) {
    if (!capa) return;
    setCapa({
      ...capa,
      items: capa.items.map((i) => (i.id === item.id ? item : i)),
    });
    await fetch(`/api/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
  }

  async function eliminarItem(itemId: string) {
    if (!capa) return;
    setCapa({ ...capa, items: capa.items.filter((i) => i.id !== itemId) });
    await fetch(`/api/items/${itemId}`, { method: "DELETE" });
  }

  function validar(): string[] {
    if (!capa || !catalogo) return ["Cargando..."];
    const problemas: string[] = [];

    if (!capa.explicacion.trim()) problemas.push("Falta la explicación general.");
    if (!capa.visual.trim()) problemas.push("Falta el campo Visual.");
    if (!capa.audio.trim()) problemas.push("Falta el guion de Audio.");

    for (const config of catalogo.campos) {
      const propios = capa.items.filter((i) => i.kind === config.kind);
      if (config.repeatable && propios.length === 0) {
        problemas.push(`Debes agregar al menos un(a) ${config.itemLabel.toLowerCase()}.`);
      }
    }

    // Cruce elementos ↔ categorías (clasificación / matriz comparativa)
    const kinds = catalogo.campos.map((c) => c.kind);
    if (kinds.includes("elementos") && kinds.includes("categorias")) {
      const categorias = capa.items
        .filter((i) => i.kind === "categorias")
        .map((i) => i.datos["nombre"] || i.datos["texto"] || "");
      const elementos = capa.items.filter((i) => i.kind === "elementos");
      for (const el of elementos) {
        const categoriaAsignada = el.datos["categoria"];
        if (!categoriaAsignada) {
          problemas.push(`El elemento #${el.orden} no tiene categoría asignada.`);
        } else if (!categorias.includes(categoriaAsignada)) {
          problemas.push(
            `El elemento #${el.orden} está asignado a una categoría que no existe: "${categoriaAsignada}".`
          );
        }
      }
    }

    return problemas;
  }

  async function aprobar() {
    const problemas = validar();
    setErrores(problemas);
    if (problemas.length > 0) return;

    setGuardando(true);
    const res = await fetch(`/api/capas/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado: "aprobada", revisada }),
    });
    const data = await res.json().catch(() => ({}));
    setGuardando(false);
    if (!res.ok) {
      setErrores([data.error ?? "No se pudo aprobar la capa."]);
      return;
    }
    setCapa((prev) => (prev ? { ...prev, estado: "aprobada", revisadaEn: data.revisadaEn ?? prev.revisadaEn } : prev));
  }

  // El brief se guarda al salir del campo: el servidor decide si la capa pasa a "pendiente" de generación.
  async function guardarBrief() {
    if (!capa) return;
    setGuardando(true);
    const res = await fetch(`/api/capas/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: capa.brief }),
    });
    const data = await res.json().catch(() => ({}));
    setGuardando(false);
    if (res.ok) setCapa((prev) => (prev ? { ...prev, brief: data.brief, generacion: data.generacion } : prev));
  }

  const requiereRevision = capa?.generacion === "generada" && capa.estado !== "aprobada" && !revisada;

  if (!capa || !catalogo) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-6" role="status">
        Cargando capa...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-16 px-6 space-y-6">
      <button onClick={() => router.back()} className="enlace text-sm">
        &larr; Volver
      </button>

      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="min-w-0 break-words">
          Capa {capa.numero} — {capa.interaccion}
        </h1>
        <Chip estado={capa.estado === "aprobada" ? "exito" : "aviso"} simbolo={capa.estado === "aprobada" ? "✓" : "!"}>
          {capa.estado}
        </Chip>
      </div>

      <section className="tarjeta space-y-4">
        <Campo etiqueta="Explicación general">
          <textarea
            value={capa.explicacion}
            onChange={(e) => actualizarCampo("explicacion", e.target.value)}
            rows={3}
          />
        </Campo>

        <Campo etiqueta="Visual">
          <textarea
            value={capa.visual}
            onChange={(e) => actualizarCampo("visual", e.target.value)}
            rows={3}
          />
        </Campo>

        <Campo etiqueta="Audio (guion de locución)">
          <textarea
            value={capa.audio}
            onChange={(e) => actualizarCampo("audio", e.target.value)}
            rows={4}
          />
        </Campo>

        <div className="flex flex-wrap gap-4">
          <Campo etiqueta="Duración estimada">
            <input
              type="text"
              value={capa.duracion}
              onChange={(e) => actualizarCampo("duracion", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Nombre de archivo de audio" className="flex-1 min-w-[14rem]">
            <input
              type="text"
              value={capa.nombreArchivo}
              onChange={(e) => actualizarCampo("nombreArchivo", e.target.value)}
            />
          </Campo>
        </div>
      </section>

      <section className="tarjeta">
        <Campo
          etiqueta="Brief para la IA (opcional)"
          ayuda={
            capa.generacion === "pendiente" && capa.estado !== "aprobada"
              ? "Esta capa está pendiente de generación: podrás generarla desde la pantalla Generar con IA de la lección."
              : undefined
          }
        >
          <textarea
            value={capa.brief}
            onChange={(e) => setCapa({ ...capa, brief: e.target.value })}
            onBlur={guardarBrief}
            rows={2}
            maxLength={600}
            placeholder="Qué debe cubrir esta capa. Se usa al generar su contenido con IA."
          />
        </Campo>
      </section>

      {catalogo.campos.map((config) => (
        <Repeater
          key={config.kind || "default"}
          config={config}
          items={capa.items}
          onAdd={() => agregarItem(config.kind)}
          onChangeItem={actualizarItem}
          onDeleteItem={eliminarItem}
        />
      ))}

      {errores.length > 0 && (
        <Aviso tipo="error">
          <p className="font-bold mb-1">✕ Falta completar:</p>
          <ul className="list-disc list-inside">
            {errores.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </Aviso>
      )}

      <PanelRespaldo
        generacion={capa.generacion}
        citas={capa.citas ?? []}
        alertas={capa.alertas ?? []}
        aprobada={capa.estado === "aprobada"}
        revisada={revisada}
        onRevisada={setRevisada}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="primario" onClick={aprobar} disabled={requiereRevision} aria-describedby="razon-aprobar">
          Aprobar capa
        </Boton>
        {requiereRevision && (
          <span id="razon-aprobar" className="text-[13px] font-semibold">
            <span aria-hidden className="estado-error">✕ </span>Marca primero la revisión de citas y alertas
          </span>
        )}
        {guardando && (
          <span role="status" className="text-[13px] text-texto-suave">
            Guardando...
          </span>
        )}
        <div className="flex-1" />
        <BotonEliminar
          url={`/api/capas/${capa.id}`}
          mensaje={`¿Eliminar la capa ${capa.numero}? Esta acción no se puede deshacer.`}
          redirigirA={`/diapositivas/${capa.diapositivaId}`}
          texto="Eliminar capa"
        />
      </div>
    </div>
  );
}