"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Modal from "@/components/ui/Modal";

export type Opcion = string | { valor: string; label: string };

export type CampoEditable = {
  key: string;
  label: string;
  type?: "text" | "number" | "select" | "largo";
  opciones?: Opcion[];
  opcional?: boolean;
};

function valorOpcion(o: Opcion) {
  return typeof o === "string" ? o : o.valor;
}
function labelOpcion(o: Opcion) {
  return typeof o === "string" ? o : o.label;
}

export default function BotonEditar({
  url,
  titulo,
  campos,
  valores,
  ayuda,
  texto = "Editar",
}: {
  url: string;
  titulo: string;
  campos: CampoEditable[];
  valores: Record<string, string | number>;
  ayuda?: string;
  texto?: string;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState<Record<string, string | number>>(valores);
  const [guardando, setGuardando] = useState(false);

  function abrir(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setForm(valores);
    setAbierto(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);

    const body: Record<string, string | number> = {};
    for (const c of campos) {
      const v = form[c.key];
      body[c.key] = c.type === "number" ? Number(v) : String(v ?? "");
    }

    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setGuardando(false);

    if (!res.ok) {
      window.alert("No se pudo guardar. Intenta de nuevo.");
      return;
    }

    setAbierto(false);
    router.refresh();
  }

  return (
    <>
      <button onClick={abrir} className="enlace text-[13px] whitespace-nowrap">
        {texto}
      </button>

      {abierto && (
        <Modal titulo={titulo} onCerrar={() => setAbierto(false)}>
          <form onSubmit={guardar} className="space-y-3">
            <h2 className="text-lg">{titulo}</h2>

            {campos.map((c) => (
              <Campo key={c.key} etiqueta={c.label}>
                {c.type === "select" ? (
                  <select
                    value={String(form[c.key] ?? "")}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                  >
                    {(c.opciones || []).map((op) => (
                      <option key={valorOpcion(op)} value={valorOpcion(op)}>
                        {labelOpcion(op)}
                      </option>
                    ))}
                  </select>
                ) : c.type === "largo" ? (
                  <textarea
                    value={String(form[c.key] ?? "")}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                    rows={5}
                    required={!c.opcional}
                  />
                ) : (
                  <input
                    type={c.type === "number" ? "number" : "text"}
                    value={form[c.key] ?? ""}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                    required={!c.opcional}
                  />
                )}
              </Campo>
            ))}

            {ayuda && <p className="text-[13px] text-texto-suave">{ayuda}</p>}

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Boton onClick={() => setAbierto(false)}>Cancelar</Boton>
              <Boton type="submit" variante="primario" disabled={guardando}>
                {guardando ? "Guardando..." : "Guardar"}
              </Boton>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
