const URL_OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";

export type MensajeIA = { role: "system" | "user" | "assistant"; content: string };

export type Intento = {
  modelo: string;
  llave: number; // 1, 2, 3... (nunca se expone la llave en sí)
  estado: number | "error";
  detalle?: string;
  ms?: number; // duración de este intento
  cortada?: boolean; // finish_reason "length": se quedó sin max_tokens
  maxTokens?: number; // límite con el que se pidió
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

/* ---------- Tiempos (configurables por entorno) ---------- */

export const RESPALDO_PLAZO_TOTAL_MS = 120_000;
export const RESPALDO_TIMEOUT_INTENTO_MS = 90_000;
export const RESPALDO_TIMEOUT_INTENTO_FREE_MS = 40_000;
/** Si queda menos que esto del plazo total, no se inicia otro intento. */
export const MARGEN_MINIMO_INTENTO_MS = 15_000;
export const MENSAJE_PLAZO_AGOTADO = "Se agotó el tiempo total de generación";

const advertidos = new Set<string>(); // una advertencia por variable y valor, no una por llamada
function advertir(mensaje: string) {
  if (advertidos.has(mensaje)) return;
  advertidos.add(mensaje);
  console.warn(`[ai] ${mensaje}`);
}

function enteroPositivo(nombre: string, respaldo: number): number {
  const crudo = process.env[nombre]?.trim();
  if (!crudo) return respaldo;
  const n = Number(crudo);
  if (Number.isInteger(n) && n > 0) return n;
  advertir(`${nombre}="${crudo}" no es un entero positivo; se usa ${respaldo}.`);
  return respaldo;
}

/** Plazo total de una generación y timeout por intento (normal y para modelos gratuitos), en ms. */
export function tiemposIA() {
  let plazoTotalMs = enteroPositivo("AI_PLAZO_TOTAL_MS", RESPALDO_PLAZO_TOTAL_MS);
  let timeoutIntentoMs = enteroPositivo("AI_TIMEOUT_INTENTO_MS", RESPALDO_TIMEOUT_INTENTO_MS);
  let timeoutIntentoFreeMs = enteroPositivo("AI_TIMEOUT_INTENTO_FREE_MS", RESPALDO_TIMEOUT_INTENTO_FREE_MS);
  if (plazoTotalMs <= timeoutIntentoMs || plazoTotalMs <= timeoutIntentoFreeMs) {
    advertir(
      `AI_PLAZO_TOTAL_MS (${plazoTotalMs}) debe ser mayor que AI_TIMEOUT_INTENTO_MS (${timeoutIntentoMs}) y AI_TIMEOUT_INTENTO_FREE_MS (${timeoutIntentoFreeMs}); se usan los respaldos (${RESPALDO_PLAZO_TOTAL_MS}, ${RESPALDO_TIMEOUT_INTENTO_MS} y ${RESPALDO_TIMEOUT_INTENTO_FREE_MS}).`
    );
    plazoTotalMs = RESPALDO_PLAZO_TOTAL_MS;
    timeoutIntentoMs = RESPALDO_TIMEOUT_INTENTO_MS;
    timeoutIntentoFreeMs = RESPALDO_TIMEOUT_INTENTO_FREE_MS;
  }
  return { plazoTotalMs, timeoutIntentoMs, timeoutIntentoFreeMs };
}

/** Modelos gratuitos de OpenRouter: id que termina en ":free" o el enrutador "openrouter/free". */
export function esModeloGratuito(modelo: string) {
  return modelo.endsWith(":free") || modelo === "openrouter/free";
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
  const tiempos = tiemposIA();
  const fin = inicio + (opciones.plazoTotalMs ?? tiempos.plazoTotalMs);
  const { llaves, modelos: modelosPorDefecto } = configIA();
  const modelos = opciones.modelos ?? modelosPorDefecto;
  const limite = opciones.maxTokens ?? 10000;

  if (llaves.length === 0) throw new Error("Falta OPENROUTER_API_KEYS en .env.local");
  if (modelos.length === 0) throw new Error("Falta AI_MODELS en .env.local");

  const intentos: Intento[] = [];

  for (const modelo of modelos) {
    // Los gratuitos comparten límites por cuenta: rotar llaves no ayuda, solo se usa la primera.
    const gratuito = esModeloGratuito(modelo);
    const llavesDelModelo = gratuito ? 1 : llaves.length;
    const timeoutIntento = gratuito ? tiempos.timeoutIntentoFreeMs : (opciones.timeoutMs ?? tiempos.timeoutIntentoMs);

    for (let i = 0; i < llavesDelModelo; i++) {
      const restante = fin - Date.now();
      if (restante < MARGEN_MINIMO_INTENTO_MS) throw new ErrorIA(MENSAJE_PLAZO_AGOTADO, intentos);

      const control = new AbortController();
      const temporizador = setTimeout(() => control.abort(), Math.min(timeoutIntento, restante));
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
            max_tokens: limite,
          }),
          signal: control.signal,
        });

        if (res.ok) {
          const data = await res.json();
          const texto = data?.choices?.[0]?.message?.content;
          const cortada = data?.choices?.[0]?.finish_reason === "length";
          if (typeof texto === "string" && texto.trim()) {
            intentos.push({
              modelo,
              llave: i + 1,
              estado: res.status,
              ms: Date.now() - t0,
              ...(cortada ? { cortada, maxTokens: limite } : {}),
            });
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
              cortada,
            };
          }
          intentos.push({
            modelo,
            llave: i + 1,
            estado: res.status,
            detalle: "respuesta vacía",
            ms: Date.now() - t0,
            ...(cortada ? { cortada, maxTokens: limite } : {}),
          });
          console.error(`[llamarIA] modelo=${modelo} llave=#${i + 1} status=${res.status} respuesta vacía`, JSON.stringify(data).slice(0, 2000));
          break; // siguiente modelo
        }

        const cuerpo = await res.text();
        const detalle = cuerpo.slice(0, 200);
        intentos.push({ modelo, llave: i + 1, estado: res.status, detalle, ms: Date.now() - t0 });
        console.error(`[llamarIA] modelo=${modelo} llave=#${i + 1} status=${res.status}`, cuerpo.slice(0, 2000));

        // Problema de la llave (sin crédito, inválida o con límite): probar la siguiente llave.
        // En un gratuito no hay siguiente llave: 429/403 pasan directo al siguiente modelo.
        if (!gratuito && (res.status === 401 || res.status === 402 || res.status === 429)) continue;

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
