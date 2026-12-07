import { afterEach, describe, expect, it, vi } from "vitest";
import { tokensCapa, tokensDeEntorno, tokensEstructura } from "./generacion";
import type { RepeaterConfig } from "./types";

const repetible = { kind: "a", itemLabel: "A", repeatable: true, fields: [], audioCtx: "" } as RepeaterConfig;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("tokensDeEntorno", () => {
  it("sin variable devuelve null y no advierte", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("AI_MAX_TOKENS_CAPA", "");
    expect(tokensDeEntorno("AI_MAX_TOKENS_CAPA")).toBeNull();
    expect(aviso).not.toHaveBeenCalled();
  });

  it.each(["512", "6000", "16000"])("acepta %s", (v) => {
    vi.stubEnv("AI_MAX_TOKENS_CAPA", v);
    expect(tokensDeEntorno("AI_MAX_TOKENS_CAPA")).toBe(Number(v));
  });

  it.each(["511", "16001", "6000.5", "mucho", "-1"])("rechaza %s con advertencia", (v) => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("AI_MAX_TOKENS_ESTRUCTURA", v);
    expect(tokensDeEntorno("AI_MAX_TOKENS_ESTRUCTURA")).toBeNull();
    expect(aviso).toHaveBeenCalledOnce();
  });
});

describe("límites de estructura y capa", () => {
  it("sin variables usan el cálculo por tamaño", () => {
    vi.stubEnv("AI_MAX_TOKENS_ESTRUCTURA", "");
    vi.stubEnv("AI_MAX_TOKENS_CAPA", "");
    expect(tokensEstructura(3)).toBe(1_500 + 3 * 700);
    expect(tokensCapa([repetible, repetible])).toBe(8_000);
  });

  it("la variable válida fija el límite", () => {
    vi.stubEnv("AI_MAX_TOKENS_ESTRUCTURA", "9000");
    vi.stubEnv("AI_MAX_TOKENS_CAPA", "6000");
    expect(tokensEstructura(3)).toBe(9_000);
    expect(tokensCapa([repetible])).toBe(6_000);
  });

  it("la variable inválida vuelve al cálculo", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("AI_MAX_TOKENS_CAPA", "99999");
    expect(tokensCapa([repetible])).toBe(6_000);
  });
});
