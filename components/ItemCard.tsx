"use client";

import { ItemData, RepeaterConfig } from "@/lib/types";
import DynField from "./DynField";

export default function ItemCard({
  item,
  config,
  onChange,
  onDelete,
}: {
  item: ItemData;
  config: RepeaterConfig;
  onChange: (item: ItemData) => void;
  onDelete: () => void;
}) {
  function setDato(key: string, value: string) {
    onChange({ ...item, datos: { ...item.datos, [key]: value } });
  }

  return (
    <div className="ficha space-y-3">
      <div className="flex justify-between items-center">
        <span className="etiqueta">
          {config.itemLabel} #{item.orden}
        </span>
        <button onClick={onDelete} className="enlace text-[13px]">
          Eliminar
        </button>
      </div>

      {config.fields.map((campo) => (
        <DynField
          key={campo.key}
          campo={campo}
          value={item.datos[campo.key] || ""}
          onChange={(v) => setDato(campo.key, v)}
        />
      ))}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <label className="flex items-center gap-2 text-[13px] font-bold min-h-[44px]">
          <input
            type="checkbox"
            checked={item.tieneImagen}
            onChange={(e) => onChange({ ...item, tieneImagen: e.target.checked })}
          />
          Tiene imagen
        </label>
        {item.tieneImagen && (
          <input
            type="text"
            aria-label="Descripción de la imagen"
            placeholder="Descripción de la imagen"
            value={item.imagenDesc}
            onChange={(e) => onChange({ ...item, imagenDesc: e.target.value })}
            className="flex-1 min-w-[12rem]"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] font-bold min-h-[44px]">
          <input
            type="checkbox"
            checked={item.tieneAudio}
            onChange={(e) => onChange({ ...item, tieneAudio: e.target.checked })}
          />
          Tiene audio
        </label>
        {item.tieneAudio && (
          <input
            type="text"
            aria-label="Guion de audio para este ítem"
            placeholder={config.audioCtx || "Guion de audio para este ítem"}
            value={item.audioTexto}
            onChange={(e) => onChange({ ...item, audioTexto: e.target.value })}
            className="flex-1 min-w-[12rem]"
          />
        )}
      </div>
    </div>
  );
}