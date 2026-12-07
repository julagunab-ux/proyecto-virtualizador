// Convierte los intentos crudos de llamarIA() en algo que una persona entiende.
// Nunca incluye llaves: solo su número. Tampoco devuelve el cuerpo crudo de OpenRouter.

export type MotivoFallo =
  | "sin_saldo"
  | "llave_invalida"
  | "limite_uso"
  | "modelo_inexistente"
  | "sin_proveedor"
  | "sin_permiso"
  | "solicitud_invalida"
  | "respuesta_vacia"
  | "json_invalido"
  | "respuesta_cortada"
  | "tiempo_agotado"
  | "error_proveedor"
  | "otro";

export type IntentoCrudo = {
  modelo: string;
  llave: number;
  estado: number | "error";
  detalle?: string;
  ms?: number;
  cortada?: boolean;
  maxTokens?: number;
};

export type IntentoVista = {
  modelo: string;
  llave: number;
  estado: number | "error";
  ms?: number;
  cortada?: boolean; // finish_reason "length"
  ok: boolean;
  motivo?: MotivoFallo;
  explicacion: string;
};

/** Prefijo que pedirJSON pone en `detalle` cuando el modelo respondió pero el JSON no validó. */
export const PREFIJO_JSON_INVALIDO = "json inválido: ";

function tokensDisponibles(detalle?: string): number | null {
  const m = detalle?.match(/can only afford (\d+)/i);
  return m ? Number(m[1]) : null;
}

export function clasificar(i: IntentoCrudo): { ok: boolean; motivo?: MotivoFallo; explicacion: string } {
  const d = (i.detalle ?? "").toLowerCase();
  const limite = i.maxTokens ? `${i.maxTokens} tokens` : "tokens";
  const subir = "Sube AI_MAX_TOKENS_ESTRUCTURA o AI_MAX_TOKENS_CAPA (máximo 16000) o usa un modelo que razone menos.";

  if (i.cortada) {
    if (i.estado === 200 && !i.detalle) {
      return {
        ok: true,
        explicacion: `Respondió, pero llegó al límite de ${limite}: revisa que el contenido no haya quedado incompleto.`,
      };
    }
    return {
      ok: false,
      motivo: "respuesta_cortada",
      explicacion: `La respuesta se cortó al llegar al límite de ${limite} y quedó incompleta. ${subir}`,
    };
  }

  if (i.estado === 200 && !i.detalle) {
    return { ok: true, explicacion: "Respondió correctamente." };
  }
  if (i.estado === 200 && d.startsWith(PREFIJO_JSON_INVALIDO)) {
    return {
      ok: false,
      motivo: "json_invalido",
      explicacion: `Respondió, pero el resultado no tenía el formato esperado (${i.detalle!.slice(PREFIJO_JSON_INVALIDO.length, 160)}).`,
    };
  }
  if (i.estado === 200 && d.includes("vac")) {
    return {
      ok: false,
      motivo: "respuesta_vacia",
      explicacion:
        "El modelo respondió sin texto. Suele pasar con modelos de razonamiento que gastan los tokens pensando: prueba subir maxTokens o usa otro modelo.",
    };
  }
  if (i.estado === "error" || i.estado === 408) {
    if (d.includes("abort") || d.includes("plazo") || d.includes("timeout") || i.estado === 408) {
      return { ok: false, motivo: "tiempo_agotado", explicacion: "Se agotó el tiempo de espera antes de recibir respuesta." };
    }
    return { ok: false, motivo: "otro", explicacion: "No se pudo conectar con OpenRouter (red, DNS o proxy)." };
  }
  if (i.estado === 402) {
    const n = tokensDisponibles(i.detalle);
    return {
      ok: false,
      motivo: "sin_saldo",
      explicacion: n
        ? `Sin saldo suficiente: la petición pedía más tokens de los que alcanza el saldo (solo alcanza para ${n}). Recarga en openrouter.ai/settings/credits o baja maxTokens.`
        : "Sin saldo suficiente en esta llave. Recarga en openrouter.ai/settings/credits.",
    };
  }
  if (i.estado === 401) {
    return { ok: false, motivo: "llave_invalida", explicacion: "La llave es inválida o fue revocada." };
  }
  if (i.estado === 403) {
    return { ok: false, motivo: "sin_permiso", explicacion: "Sin permiso para usar este modelo con esta llave (política del modelo o de la cuenta)." };
  }
  // OpenRouter responde 400 (no 404) cuando el ID del modelo no existe.
  if ((i.estado === 400 || i.estado === 404) && /not a valid model|invalid model|model.*(not found|does not exist)/.test(d)) {
    return { ok: false, motivo: "modelo_inexistente", explicacion: "El ID del modelo no existe o fue retirado. Revísalo en openrouter.ai/models." };
  }
  if (i.estado === 404) {
    return {
      ok: false,
      motivo: "sin_proveedor",
      explicacion:
        "El modelo existe pero ningún proveedor lo atiende con tu configuración (suele ser la política de privacidad/datos en openrouter.ai/settings/privacy). Prueba otro modelo.",
    };
  }
  if (i.estado === 400) {
    if (d.includes("context")) {
      return { ok: false, motivo: "solicitud_invalida", explicacion: "La petición supera el contexto máximo del modelo: usa menos fragmentos o un modelo con más contexto." };
    }
    return { ok: false, motivo: "solicitud_invalida", explicacion: "OpenRouter rechazó la petición (parámetros no aceptados por este modelo)." };
  }
  if (i.estado === 429) {
    return { ok: false, motivo: "limite_uso", explicacion: "Límite de uso alcanzado (común en modelos gratuitos). Reintenta más tarde o usa otro modelo." };
  }
  if (typeof i.estado === "number" && i.estado >= 500) {
    return { ok: false, motivo: "error_proveedor", explicacion: "Error del proveedor del modelo (no es de tu configuración)." };
  }
  return { ok: false, motivo: "otro", explicacion: `Respuesta inesperada (estado ${i.estado}).` };
}

export function vistaIntentos(intentos: IntentoCrudo[]): IntentoVista[] {
  return intentos.map((i) => ({
    modelo: i.modelo,
    llave: i.llave,
    estado: i.estado,
    ms: i.ms,
    ...(i.cortada ? { cortada: true } : {}),
    ...clasificar(i),
  }));
}

/** Traza de un error de IA (ErrorIA o ErrorJSON traen `intentos`); undefined para cualquier otro error. */
export function trazaDeError(e: unknown): IntentoVista[] | undefined {
  const intentos = (e as { intentos?: unknown } | null)?.intentos;
  return Array.isArray(intentos) ? vistaIntentos(intentos as IntentoCrudo[]) : undefined;
}

/** Frase corta para mostrar arriba de todo. Solo cuenta como éxito un intento cuyo resultado se usó. */
export function resumenTraza(vista: IntentoVista[]): string {
  const ganador = [...vista].reverse().find((v) => v.ok);
  const fallos = vista.filter((v) => !v.ok).length;
  if (ganador) {
    const seg = ganador.ms != null ? ` en ${(ganador.ms / 1000).toFixed(1)} s` : "";
    const extra = fallos ? ` · ${fallos} intento(s) fallido(s) antes` : "";
    return `Respondió ${ganador.modelo} (llave ${ganador.llave})${seg}${extra}`;
  }
  if (vista.some((v) => v.motivo === "json_invalido")) {
    return `Ningún modelo devolvió un resultado válido (${fallos} intento(s) fallidos)`;
  }
  return `Ningún modelo respondió (${fallos} intento(s) fallidos)`;
}
