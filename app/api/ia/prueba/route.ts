import { NextResponse } from "next/server";
import { llamarIA, configIA, ErrorIA } from "@/lib/ai";
import { vistaIntentos } from "@/lib/trazaIA";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

// Con 20 tokens los modelos de razonamiento salen vacíos y parecen rotos.
// llamarIA aplica a los gratuitos (":free", "openrouter/free") AI_TIMEOUT_INTENTO_FREE_MS y una sola llave.
const MAX_TOKENS_PRUEBA = 300;

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "No disponible en producción" }, { status: 404 });
  }

  const { llaves, modelos } = configIA();
  const mensajes = [
    { role: "user" as const, content: "Responde únicamente con la palabra: OK" },
  ];

  const porModelo = [];
  for (const modelo of modelos) {
    try {
      const r = await llamarIA(mensajes, { modelos: [modelo], maxTokens: MAX_TOKENS_PRUEBA });
      porModelo.push({ modelo, ok: true, respondio: r.modelo, respuesta: r.texto.trim().slice(0, 100), ms: r.ms, traza: vistaIntentos(r.intentos) });
    } catch (e) {
      porModelo.push({
        modelo,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        traza: e instanceof ErrorIA ? vistaIntentos(e.intentos) : [],
      });
    }
  }

  let cadena;
  try {
    const r = await llamarIA(mensajes, { maxTokens: MAX_TOKENS_PRUEBA });
    cadena = { ok: true, respondio: r.modelo, respuesta: r.texto.trim().slice(0, 100), ms: r.ms, traza: vistaIntentos(r.intentos) };
  } catch (e) {
    cadena = {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      traza: e instanceof ErrorIA ? vistaIntentos(e.intentos) : [],
    };
  }

  return NextResponse.json({
    llavesConfiguradas: llaves.length,
    modelosConfigurados: modelos.length,
    porModelo,
    cadena,
  });
}
