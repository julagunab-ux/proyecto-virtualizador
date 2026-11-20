import { cloneElement, isValidElement, useId, type ReactElement } from "react";

/**
 * Etiqueta + control (input, textarea o select) + ayuda o error asociados con aria-describedby.
 * El control se pasa como hijo; Campo le pone id y aria-describedby.
 */
export default function Campo({
  etiqueta,
  ayuda,
  error,
  className = "",
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  className?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const describe = [ayuda ? idAyuda : "", error ? idError : ""].filter(Boolean).join(" ") || undefined;

  const control = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id ?? id,
        "aria-describedby": describe,
        "aria-invalid": error ? true : undefined,
      })
    : children;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={children.props.id ?? id} className="etiqueta">
        {etiqueta}
      </label>
      {control}
      {ayuda && (
        <p id={idAyuda} className="text-[13px] text-texto-suave">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="text-[13px] text-error">
          ✕ {error}
        </p>
      )}
    </div>
  );
}
