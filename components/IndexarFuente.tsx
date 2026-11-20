"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";
import Chip, { type Estado } from "@/components/ui/Chip";
import Aviso from "@/components/ui/Aviso";

const ETIQUETA_ESTADO: Record<string, string> = {
  pendiente: "Sin indexar",
  indexando: "Indexando...",
  indexada: "Indexada",
  error: "Error al indexar",
};

export default function IndexarFuente({
  fuenteId,
  tieneLink,
  estado,
  fragmentos,
  textoChars,
  indexadoDesde,
  indexadoEn,
  errorIndexado,
}: {
  fuenteId: string;
  tieneLink: boolean;
  estado: string;
  fragmentos: number;
  textoChars: number;
  indexadoDesde: string;
  indexadoEn: string;
  errorIndexado: string;
}) {
  const router = useRouter();
  const archivoRef = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  async function enviar(datos: FormData) {
    setOcupado(true);
    setMensaje(null);
    try {
      const res = await fetch(`/api/fuentes/${fuenteId}/indexar`, { method: "POST", body: datos });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensaje({ ok: false, texto: json.error ?? "No se pudo indexar." });
      } else {
        setMensaje({ ok: true, texto: `Listo: ${json.fragmentos} fragmentos indexados.` });
        setTexto("");
        if (archivoRef.current) archivoRef.current.value = "";
      }
    } catch {
      setMensaje({ ok: false, texto: "Error de conexión. Intenta de nuevo." });
    } finally {
      setOcupado(false);
      router.refresh();
    }
  }

  function desdeLink() {
    enviar(new FormData());
  }

  function desdeArchivo() {
    const archivo = archivoRef.current?.files?.[0];
    if (!archivo) {
      setMensaje({ ok: false, texto: "Elige un archivo primero." });
      return;
    }
    const datos = new FormData();
    datos.append("archivo", archivo);
    enviar(datos);
  }

  function desdeTexto() {
    if (!texto.trim()) {
      setMensaje({ ok: false, texto: "Pega el texto primero." });
      return;
    }
    const datos = new FormData();
    datos.append("texto", texto);
    enviar(datos);
  }

  const color = { indexada: "exito", error: "error", indexando: "aviso" }[estado] as Estado | undefined;
  const simbolo = { indexada: "✓", error: "✕", indexando: "…" }[estado];

  return (
    <div className="mt-2 text-[13px] space-y-2">
      <p className="flex flex-wrap items-center gap-2">
        <Chip estado={color ?? "neutro"} simbolo={simbolo}>
          {ETIQUETA_ESTADO[estado] ?? estado}
        </Chip>
        <span className="text-texto-suave">
          {estado === "indexada" &&
            `${fragmentos} fragmentos, ${textoChars.toLocaleString("es-CO")} caracteres (desde ${indexadoDesde}${
              indexadoEn ? `, ${indexadoEn}` : ""
            })`}
          {estado === "error" && errorIndexado}
        </span>
      </p>

      <details>
        <summary className="font-bold underline decoration-2 underline-offset-[3px] min-h-[44px] inline-flex items-center">
          {estado === "indexada" ? "Reindexar" : "Indexar contenido"}
        </summary>

        <div className="ficha mt-2 space-y-3">
          {tieneLink && (
            <div>
              <Boton chico onClick={desdeLink} disabled={ocupado}>
                Indexar desde el link
              </Boton>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <input ref={archivoRef} type="file" accept=".pdf,.txt,.md" aria-label="Archivo a indexar" className="max-w-full" />
            <Boton chico onClick={desdeArchivo} disabled={ocupado}>
              Indexar archivo
            </Boton>
          </div>
          <p className="text-texto-suave">PDF, TXT o MD de hasta 4 MB. Los PDF escaneados (solo imagen) no tienen texto.</p>

          <div className="space-y-2">
            <textarea
              aria-label="Texto de la fuente"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="O pega aquí el texto de la fuente"
              rows={4}
              className="w-full"
            />
            <Boton chico onClick={desdeTexto} disabled={ocupado}>
              Indexar texto pegado
            </Boton>
          </div>

          {ocupado && (
            <Aviso tipo="info">Indexando... puede tardar hasta un minuto.</Aviso>
          )}
          {mensaje && (
            <Aviso tipo={mensaje.ok ? "exito" : "error"}>
              {mensaje.ok ? "✓ " : "✕ "}
              {mensaje.texto}
            </Aviso>
          )}
        </div>
      </details>
    </div>
  );
}
