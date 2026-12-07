import { describe, expect, it } from "vitest";
import { clasificar, resumenTraza, trazaDeError, vistaIntentos, PREFIJO_JSON_INVALIDO } from "./trazaIA";

const base = { modelo: "x/modelo", llave: 1 };

describe("clasificar", () => {
  it("402 con 'can only afford' es sin_saldo e informa los tokens", () => {
    const r = clasificar({ ...base, estado: 402, detalle: "This request requires more credits. You can only afford 3951" });
    expect(r.motivo).toBe("sin_saldo");
    expect(r.explicacion).toContain("3951");
  });

  it.each([
    [401, "llave_invalida"],
    [403, "sin_permiso"],
    [429, "limite_uso"],
    [503, "error_proveedor"],
    [408, "tiempo_agotado"],
  ] as const)("%i → %s", (estado, motivo) => {
    expect(clasificar({ ...base, estado }).motivo).toBe(motivo);
  });

  it("400 con 'not a valid model ID' es modelo_inexistente", () => {
    const r = clasificar({ ...base, estado: 400, detalle: '{"error":{"message":"x/falso is not a valid model ID"}}' });
    expect(r.motivo).toBe("modelo_inexistente");
  });

  it("404 sin mención de modelo inválido es sin_proveedor", () => {
    const r = clasificar({ ...base, estado: 404, detalle: "No endpoints found matching your data policy" });
    expect(r.motivo).toBe("sin_proveedor");
  });

  it("400 genérico es solicitud_invalida", () => {
    expect(clasificar({ ...base, estado: 400, detalle: "bad request" }).motivo).toBe("solicitud_invalida");
  });

  it("200 con 'respuesta vacía' es respuesta_vacia", () => {
    expect(clasificar({ ...base, estado: 200, detalle: "respuesta vacía" }).motivo).toBe("respuesta_vacia");
  });

  it("200 con JSON inválido no cuenta como éxito", () => {
    const r = clasificar({ ...base, estado: 200, detalle: `${PREFIJO_JSON_INVALIDO}Falta "audio"` });
    expect(r.ok).toBe(false);
    expect(r.motivo).toBe("json_invalido");
  });

  it("error 'This operation was aborted' es tiempo_agotado", () => {
    expect(clasificar({ ...base, estado: "error", detalle: "This operation was aborted" }).motivo).toBe("tiempo_agotado");
  });

  it("error 'plazo total agotado' es tiempo_agotado", () => {
    expect(clasificar({ ...base, estado: "error", detalle: "plazo total agotado" }).motivo).toBe("tiempo_agotado");
  });

  it("error de red no expone el detalle crudo", () => {
    const r = clasificar({ ...base, estado: "error", detalle: "fetch failed: getaddrinfo ENOTFOUND" });
    expect(r.motivo).toBe("otro");
    expect(r.explicacion).not.toContain("ENOTFOUND");
  });

  it("200 sin detalle es éxito", () => {
    expect(clasificar({ ...base, estado: 200 })).toEqual({ ok: true, explicacion: "Respondió correctamente." });
  });
});

describe("respuestas cortadas (finish_reason length)", () => {
  it("cortada y con JSON inválido es respuesta_cortada e indica el límite", () => {
    const r = clasificar({ ...base, estado: 200, detalle: `${PREFIJO_JSON_INVALIDO}Unexpected end`, cortada: true, maxTokens: 4000 });
    expect(r.ok).toBe(false);
    expect(r.motivo).toBe("respuesta_cortada");
    expect(r.explicacion).toContain("4000");
  });

  it("cortada pero válida sigue siendo éxito con advertencia", () => {
    const r = clasificar({ ...base, estado: 200, cortada: true, maxTokens: 6000 });
    expect(r.ok).toBe(true);
    expect(r.explicacion).toContain("límite");
  });

  it("la vista conserva la marca de cortada", () => {
    expect(vistaIntentos([{ ...base, estado: 200, cortada: true }])[0].cortada).toBe(true);
  });
});

describe("resumenTraza", () => {
  it("con ganador y fallos previos", () => {
    const vista = vistaIntentos([
      { modelo: "a/falso", llave: 1, estado: 400, detalle: "a/falso is not a valid model ID", ms: 300 },
      { modelo: "b/bueno", llave: 2, estado: 200, ms: 2500 },
    ]);
    expect(resumenTraza(vista)).toBe("Respondió b/bueno (llave 2) en 2.5 s · 1 intento(s) fallido(s) antes");
  });

  it("sin ganador", () => {
    const vista = vistaIntentos([
      { modelo: "a", llave: 1, estado: 402 },
      { modelo: "a", llave: 2, estado: 429 },
    ]);
    expect(resumenTraza(vista)).toBe("Ningún modelo respondió (2 intento(s) fallidos)");
  });

  it("solo respuestas con JSON inválido: no dice 'Respondió'", () => {
    const vista = vistaIntentos([{ modelo: "a", llave: 1, estado: 200, detalle: `${PREFIJO_JSON_INVALIDO}x` }]);
    expect(resumenTraza(vista)).toBe("Ningún modelo devolvió un resultado válido (1 intento(s) fallidos)");
  });
});

describe("trazaDeError", () => {
  it("extrae la traza de un error con intentos y nada de otros errores", () => {
    const e = Object.assign(new Error("Ningún modelo respondió"), { intentos: [{ modelo: "a", llave: 1, estado: 401 }] });
    expect(trazaDeError(e)?.[0].motivo).toBe("llave_invalida");
    expect(trazaDeError(new Error("otro"))).toBeUndefined();
  });
});
