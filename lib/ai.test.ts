import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorIA, esModeloGratuito, llamarIA, MENSAJE_PLAZO_AGOTADO, tiemposIA } from "./ai";

const mensajes = [{ role: "user" as const, content: "hola" }];

function respuesta(estado: number, cuerpo: unknown = {}) {
  return new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status: estado });
}
const exito = (texto = "OK") => respuesta(200, { choices: [{ message: { content: texto }, finish_reason: "stop" }] });

/** fetch simulado que devuelve las respuestas en orden y anota modelo y llave (número) de cada llamada. */
function simularFetch(respuestas: (() => Response)[], llaves: string[]) {
  const llamadas: { modelo: string; llave: number }[] = [];
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const cuerpo = JSON.parse(String(init.body));
    const auth = (init.headers as Record<string, string>).Authorization.replace("Bearer ", "");
    llamadas.push({ modelo: cuerpo.model, llave: llaves.indexOf(auth) + 1 });
    const r = respuestas.shift();
    if (!r) throw new Error("fetch llamado más veces de lo esperado");
    return r();
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, llamadas };
}

const LLAVES = ["k-uno", "k-dos", "k-tres"];

beforeEach(() => {
  vi.stubEnv("OPENROUTER_API_KEYS", LLAVES.join(","));
  vi.stubEnv("AI_PLAZO_TOTAL_MS", "");
  vi.stubEnv("AI_TIMEOUT_INTENTO_MS", "");
  vi.stubEnv("AI_TIMEOUT_INTENTO_FREE_MS", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tiemposIA", () => {
  it("sin variables usa los respaldos", () => {
    expect(tiemposIA()).toEqual({ plazoTotalMs: 120_000, timeoutIntentoMs: 90_000, timeoutIntentoFreeMs: 40_000 });
  });

  it("acepta valores válidos", () => {
    vi.stubEnv("AI_PLAZO_TOTAL_MS", "100000");
    vi.stubEnv("AI_TIMEOUT_INTENTO_MS", "60000");
    vi.stubEnv("AI_TIMEOUT_INTENTO_FREE_MS", "30000");
    expect(tiemposIA()).toEqual({ plazoTotalMs: 100_000, timeoutIntentoMs: 60_000, timeoutIntentoFreeMs: 30_000 });
  });

  it.each(["abc", "-5", "0", "1.5"])("rechaza %s con advertencia", (v) => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("AI_TIMEOUT_INTENTO_MS", v);
    expect(tiemposIA().timeoutIntentoMs).toBe(90_000);
    expect(aviso).toHaveBeenCalled();
  });

  it("si el plazo no supera el timeout por intento, usa todos los respaldos", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("AI_PLAZO_TOTAL_MS", "50000");
    vi.stubEnv("AI_TIMEOUT_INTENTO_MS", "60000");
    expect(tiemposIA()).toEqual({ plazoTotalMs: 120_000, timeoutIntentoMs: 90_000, timeoutIntentoFreeMs: 40_000 });
    expect(aviso).toHaveBeenCalled();
  });
});

describe("esModeloGratuito", () => {
  it.each([
    ["meta/llama:free", true],
    ["openrouter/free", true],
    ["openai/gpt-4o", false],
    ["free/modelo", false],
  ] as const)("%s → %s", (modelo, esperado) => {
    expect(esModeloGratuito(modelo)).toBe(esperado);
  });
});

describe("llamarIA: plazo total", () => {
  it("no inicia un intento si quedan menos de 15 s y termina con ErrorIA y la traza", async () => {
    let ahora = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => ahora);
    const { llamadas } = simularFetch(
      [
        () => {
          ahora += 10_000; // el primer intento consume 10 s de los 20 s del plazo
          return respuesta(500, "caído");
        },
      ],
      LLAVES
    );

    const promesa = llamarIA(mensajes, { modelos: ["a/pago", "b/pago"], plazoTotalMs: 20_000 });
    await expect(promesa).rejects.toBeInstanceOf(ErrorIA);
    await expect(promesa).rejects.toThrow(MENSAJE_PLAZO_AGOTADO);
    const error = (await promesa.catch((e) => e)) as ErrorIA;
    expect(error.intentos).toHaveLength(1);
    expect(error.intentos[0]).toMatchObject({ modelo: "a/pago", estado: 500 });
    expect(llamadas.map((l) => l.modelo)).toEqual(["a/pago"]); // b/pago nunca se intentó
  });

  it("con un plazo menor al margen no llama a la IA", async () => {
    const { fetch } = simularFetch([], LLAVES);
    await expect(llamarIA(mensajes, { modelos: ["a/pago"], plazoTotalMs: 10_000 })).rejects.toThrow(MENSAJE_PLAZO_AGOTADO);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("llamarIA: modelos gratuitos", () => {
  it("usa una sola llave aunque haya varias configuradas", async () => {
    const { llamadas } = simularFetch([() => respuesta(401, "llave inválida")], LLAVES);
    await expect(llamarIA(mensajes, { modelos: ["x/modelo:free"] })).rejects.toBeInstanceOf(ErrorIA);
    expect(llamadas).toEqual([{ modelo: "x/modelo:free", llave: 1 }]);
  });

  it("con 429 pasa directo al siguiente modelo sin rotar llaves", async () => {
    const { llamadas } = simularFetch([() => respuesta(429, "rate limited"), () => exito()], LLAVES);
    const r = await llamarIA(mensajes, { modelos: ["x/modelo:free", "openrouter/free"] });
    expect(r.texto).toBe("OK");
    expect(llamadas).toEqual([
      { modelo: "x/modelo:free", llave: 1 },
      { modelo: "openrouter/free", llave: 1 },
    ]);
  });

  it.each([
    ["403", () => respuesta(403, "prohibido")],
    ["respuesta vacía", () => respuesta(200, { choices: [{ message: { content: "" } }] })],
  ])("con %s también pasa al siguiente modelo", async (_n, primera) => {
    const { llamadas } = simularFetch([primera, () => exito()], LLAVES);
    await llamarIA(mensajes, { modelos: ["x/modelo:free", "y/pago"] });
    expect(llamadas.map((l) => l.modelo)).toEqual(["x/modelo:free", "y/pago"]);
  });

  it("un modelo de pago sí rota llaves con 429", async () => {
    const { llamadas } = simularFetch([() => respuesta(429, "rate limited"), () => exito()], LLAVES);
    await llamarIA(mensajes, { modelos: ["y/pago"] });
    expect(llamadas).toEqual([
      { modelo: "y/pago", llave: 1 },
      { modelo: "y/pago", llave: 2 },
    ]);
  });
});
