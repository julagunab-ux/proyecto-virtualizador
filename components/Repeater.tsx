"use client";

import { ItemData, RepeaterConfig } from "@/lib/types";
import ItemCard from "./ItemCard";
import Boton from "./ui/Boton";

export default function Repeater({
  config,
  items,
  onAdd,
  onChangeItem,
  onDeleteItem,
}: {
  config: RepeaterConfig;
  items: ItemData[];
  onAdd: () => void;
  onChangeItem: (item: ItemData) => void;
  onDeleteItem: (id: string) => void;
}) {
  const propios = items
    .filter((i) => i.kind === config.kind)
    .sort((a, b) => a.orden - b.orden);

  return (
    <section className="ficha space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="etiqueta">{config.itemLabel}s</h3>
        {config.repeatable && (
          <Boton chico onClick={onAdd}>
            + Agregar {config.itemLabel.toLowerCase()}
          </Boton>
        )}
      </div>

      <div className="space-y-3">
        {propios.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            config={config}
            onChange={onChangeItem}
            onDelete={() => onDeleteItem(item.id)}
          />
        ))}
        {propios.length === 0 && (
          <p className="text-[13px]">Sin {config.itemLabel.toLowerCase()}s aún.</p>
        )}
      </div>
    </section>
  );
}