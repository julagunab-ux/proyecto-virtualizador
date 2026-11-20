export const PASOS_LECCION = ["Definir", "Material", "Estructura", "Contenido"] as const;
export type PasoLeccion = (typeof PASOS_LECCION)[number];

/** Asistente de cuatro pasos como píldora segmentada; el activo es una píldora clara con aria-current="step". */
export default function Pasos({ actual }: { actual: PasoLeccion }) {
  return (
    <ol className="pasos mb-6" aria-label="Pasos de la lección">
      {PASOS_LECCION.map((p, i) => (
        <li key={p} className="paso" aria-current={p === actual ? "step" : undefined}>
          <span aria-hidden>{i + 1}</span>
          {p}
        </li>
      ))}
    </ol>
  );
}
