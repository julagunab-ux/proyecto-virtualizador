const URL_OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";

export type MensajeIA = { role: "system" | "user" | "assistant"; content: string };

export type Intento = {
  modelo: string;
  llave: number; // 1, 2, 3... (nunca se expone la llave en sí)
  estado: number | "error";
  detalle?: string;
  ms?: number; // duración de este intento
};

export type UsoIA = { tokensEntrada: number; tokensSalida: number };

export type ResultadoIA = {
  texto: string;
  modelo: string; // el modelo que realmente respondió
  intentos: Intento[];
  uso: UsoIA;
  ms: number; // duración total de la llamada
  cortada: boolean; // el modelo se quedó sin max_tokens
};

export class ErrorIA extends Error {
  intentos: Intento[];
  constructor(mensaje: string, intentos: Intento[]) {
    super(mensaje);
    this.name = "ErrorIA";
    this.intentos = intentos;
  }
}

function lista(valor: string | undefined) {
  return (valor ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function configIA() {
  return {
    llaves: lista(process.env.OPENROUTER_API_KEYS),
    modelos: lista(process.env.AI_MODELS),
  };
}

export async function llamarIA(
  mensajes: MensajeIA[],
  opciones: {
    temperatura?: number;
    maxTokens?: number;
    modelos?: string[];
    timeoutMs?: number;
    plazoTotalMs?: number;
  } = {}
): Promise<ResultadoIA> {
  const inicio = Date.now();
  const fin = opciones.plazoTotalMs ? inicio + opciones.plazoTotalMs : Number.POSITIVE_INFINITY;
  const { llaves, modelos: modelosPorDefecto } = configIA();
  const modelos = opciones.modelos ?? modelosPorDefecto;

  if (llaves.length === 0) throw new Error("Falta OPENROUTER_API_KEYS en .env.local");
  if (modelos.length === 0) throw new Error("Falta AI_MODELS en .env.local");

  const intentos: Intento[] = [];

  for (const modelo of modelos) {
    for (let i = 0; i < llaves.length; i++) {
      const restante = fin - Date.now();
      if (restante < 3000) {
        intentos.push({ modelo, llave: i + 1, estado: "error", detalle: "plazo total agotado" });
        throw new ErrorIA("Se agotó el tiempo total de la solicitud", intentos);
      }

      const control = new AbortController();
      const temporizador = setTimeout(() => control.abort(), Math.min(opciones.timeoutMs ?? 90_000, restante));
      const t0 = Date.now();

      try {
        const res = await fetch(URL_OPENROUTER, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${llaves[i]}`,
            "Content-Type": "application/json",
            "X-Title": "Virtualizacion Produccion",
          },
          body: JSON.stringify({
            model: modelo,
            messages: mensajes,
            temperature: opciones.temperatura ?? 0.4,
            max_tokens: opciones.maxTokens ?? 2000,
          }),
          signal: control.signal,
        });

        if (res.ok) {
          const data = await res.json();
          const texto = data?.choices?.[0]?.message?.content;
          if (typeof texto === "string" && texto.trim()) {
            intentos.push({ modelo, llave: i + 1, estado: res.status, ms: Date.now() - t0 });
            const u = data?.usage;
            return {
              texto,
              modelo: data.model ?? modelo,
              intentos,
              uso: {
                tokensEntrada: Number(u?.prompt_tokens) || 0,
                tokensSalida: Number(u?.completion_tokens) || 0,
              },
              ms: Date.now() - inicio,
              cortada: data?.choices?.[0]?.finish_reason === "length",
            };
          }
          intentos.push({ modelo, llave: i + 1, estado: res.status, detalle: "respuesta vacía", ms: Date.now() - t0 });
          console.error(`[llamarIA] modelo=${modelo} llave=#${i + 1} status=${res.status} respuesta vacía`, JSON.stringify(data).slice(0, 2000));
          break; // siguiente modelo
        }

        const cuerpo = await res.text();
        const detalle = cuerpo.slice(0, 200);
        intentos.push({ modelo, llave: i + 1, estado: res.status, detalle, ms: Date.now() - t0 });
        console.error(`[llamarIA] modelo=${modelo} llave=#${i + 1} status=${res.status}`, cuerpo.slice(0, 2000));

        // Problema de la llave (sin crédito, inválida o con límite): probar la siguiente llave
        if (res.status === 401 || res.status === 402 || res.status === 429) continue;

        // Problema del modelo: pasar al siguiente modelo
        break;
      } catch (e) {
        intentos.push({
          modelo,
          llave: i + 1,
          estado: "error",
          detalle: e instanceof Error ? e.message : String(e),
          ms: Date.now() - t0,
        });
        console.error(`[llamarIA] modelo=${modelo} llave=#${i + 1} sin respuesta HTTP:`, e instanceof Error ? e.message : String(e));
        break;
      } finally {
        clearTimeout(temporizador);
      }
    }
  }

  throw new ErrorIA("Ningún modelo respondió", intentos);
}
