# HANDOFF — Observabilidad de la IA (qué modelo respondió y por qué fallaron los otros)

Para aplicar con Claude Code sobre el proyecto real. No toques `.env` ni `.env.local`, y nunca imprimas ni registres llaves de API (solo el número de llave: 1, 2, 3).

**Objetivo:** que en la propia plataforma se vea, en lenguaje claro, (a) qué modelo respondió, con qué llave y en cuánto tiempo, y (b) por qué falló cada intento anterior (sin saldo, llave inválida, límite de uso, modelo inexistente, respuesta vacía, tiempo agotado…).

**Antes de empezar, revisa el código actual.** El paso 7 reescribió `lib/ai.ts` (`UsoIA`, `ms`, `cortada`, `plazoTotalMs`) y `pedirJSON`. Adapta los parches de abajo a lo que realmente hay, sin duplicar campos que ya existan.

---

## 1. `lib/trazaIA.ts` (nuevo)

```ts
// Convierte los intentos crudos de llamarIA() en algo que una persona entiende.
// Nunca incluye llaves: solo su número.

export type MotivoFallo =
  | "sin_saldo"
  | "llave_invalida"
  | "limite_uso"
  | "modelo_inexistente"
  | "sin_permiso"
  | "respuesta_vacia"
  | "tiempo_agotado"
  | "error_proveedor"
  | "otro";

export type IntentoCrudo = {
  modelo: string;
  llave: number;
  estado: number | "error";
  detalle?: string;
  ms?: number;
};

export type IntentoVista = {
  modelo: string;
  llave: number;
  estado: number | "error";
  ms?: number;
  ok: boolean;
  motivo?: MotivoFallo;
  explicacion: string;
};

function tokensDisponibles(detalle?: string): number | null {
  const m = detalle?.match(/can only afford (\d+)/i);
  return m ? Number(m[1]) : null;
}

export function clasificar(i: IntentoCrudo): { ok: boolean; motivo?: MotivoFallo; explicacion: string } {
  const d = (i.detalle ?? "").toLowerCase();

  if (i.estado === 200 && !i.detalle) {
    return { ok: true, explicacion: "Respondió correctamente." };
  }
  if (i.estado === 200 && d.includes("vac")) {
    return {
      ok: false,
      motivo: "respuesta_vacia",
      explicacion:
        "El modelo respondió sin texto. Suele pasar con modelos de razonamiento que gastan los tokens pensando: prueba subir maxTokens o usa otro modelo.",
    };
  }
  if (i.estado === "error") {
    if (d.includes("abort")) {
      return { ok: false, motivo: "tiempo_agotado", explicacion: "Se agotó el tiempo de espera antes de recibir respuesta." };
    }
    return { ok: false, motivo: "otro", explicacion: `Error de conexión: ${i.detalle ?? "sin detalle"}` };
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
  if (i.estado === 404) {
    return { ok: false, motivo: "modelo_inexistente", explicacion: "El ID del modelo no existe o fue retirado. Revísalo en openrouter.ai/models." };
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
    ...clasificar(i),
  }));
}

/** Frase corta para mostrar arriba de todo. */
export function resumenTraza(vista: IntentoVista[]): string {
  const ganador = vista.find((v) => v.ok);
  const fallos = vista.filter((v) => !v.ok).length;
  if (ganador) {
    const seg = ganador.ms ? ` en ${(ganador.ms / 1000).toFixed(1)} s` : "";
    const extra = fallos ? ` · ${fallos} intento(s) fallido(s) antes` : "";
    return `Respondió ${ganador.modelo} (llave ${ganador.llave})${seg}${extra}`;
  }
  return `Ningún modelo respondió (${fallos} intento(s) fallidos)`;
}
```

## 2. `lib/ai.ts` — medir el tiempo de cada intento

- En el tipo `Intento`, agrega `ms?: number`.
- En `llamarIA()`, toma `const t0 = Date.now()` justo antes de cada `fetch` y agrega `ms: Date.now() - t0` en **todos** los `intentos.push(...)` (éxito, respuesta vacía, error HTTP y catch).
- No cambies la lógica del respaldo. El tipo `Intento` debe seguir siendo compatible con `IntentoCrudo`.
- Si el paso 7 ya guarda `ms` por llamada completa en `UsoIA`, conserva ese campo; el nuevo `ms` es por intento.

## 3. Devolver la traza desde las rutas de generación

En las rutas que llaman a la IA (`app/api/lecciones/[id]/estructura/route.ts`, `app/api/capas/[id]/generar/route.ts`, y cualquier otra que use `pedirJSON`/`llamarIA`):

- **Éxito:** agrega a la respuesta JSON `modelo` y `traza: vistaIntentos(intentos)`. Si `pedirJSON` reintenta, concatena los intentos de todos los reintentos en orden.
- **Fallo con `ErrorIA`:** en el `catch`, si `e instanceof ErrorIA`, responde con status 502 y `{ error: e.message, traza: vistaIntentos(e.intentos) }`. No devuelvas el cuerpo crudo de OpenRouter al navegador.
- Si `pedirJSON` hoy descarta los intentos, haz que los devuelva (por ejemplo `{ data, modelo, intentos }`) con el cambio mínimo.

## 4. `components/TrazaIA.tsx` (nuevo)

```tsx
"use client";
import { type IntentoVista, resumenTraza } from "@/lib/trazaIA";

export default function TrazaIA({ traza }: { traza: IntentoVista[] }) {
  if (!traza?.length) return null;
  const hayExito = traza.some((t) => t.ok);

  return (
    <div
      className={`rounded-lg border p-3 text-sm ${
        hayExito ? "border-green-300 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-900"
      }`}
    >
      <p className="font-medium">{resumenTraza(traza)}</p>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs underline">Ver todos los intentos</summary>
        <ul className="mt-2 space-y-1">
          {traza.map((t, idx) => (
            <li key={idx} className="flex flex-wrap items-baseline gap-x-2 text-xs">
              <span aria-hidden>{t.ok ? "✓" : "✕"}</span>
              <span className="font-mono">{t.modelo}</span>
              <span>· llave {t.llave}</span>
              <span>· estado {t.estado}</span>
              {t.ms != null && <span>· {(t.ms / 1000).toFixed(1)} s</span>}
              <span className="w-full pl-4 opacity-80">{t.explicacion}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
```

Muestra el estado con texto y símbolo (✓/✕), no solo con color.

## 5. Mostrarla en la interfaz

- En `components/GenerarLeccion.tsx`: guarda `traza` en el estado cuando llegue la respuesta de la estructura y de cada capa (también cuando llegue con error), y renderiza `<TrazaIA traza={traza} />` justo debajo del botón que disparó la generación. Reemplaza el mensaje genérico "Ningún modelo respondió" por `resumenTraza` + la lista.
- Una traza por acción: la de la capa se muestra en la capa, no en la cabecera de la lección.

## 6. Pantalla de diagnóstico: `app/diagnostico-ia/page.tsx` (nuevo, solo desarrollo)

- Modifica `app/api/ia/prueba/route.ts`: sube `maxTokens` a 300 (con 20 los modelos de razonamiento salen vacíos y parecen rotos) y agrega `traza: vistaIntentos(...)` en cada modelo y en `cadena`.
- La página (cliente) tiene un botón "Probar ahora" que llama a `/api/ia/prueba` y muestra una tabla: **Modelo | Resultado (✓/✕) | Respondió | Tiempo | Motivo**, más una línea con el número de llaves y modelos configurados. Reutiliza `TrazaIA` para el detalle de la cadena.
- Si `NODE_ENV === "production"`, la página muestra "No disponible en producción", igual que la ruta.
- Agrega un enlace "Diagnóstico de IA" en la navegación solo en desarrollo.

## 7. Guardar el historial (opcional, recomendado)

- En `prisma/schema.prisma`, `RegistroUso`: agrega `intentos Json?`. Aplica con `npx prisma db push` (no uses `migrate dev`: no hay carpeta de migraciones y podría reiniciar la base).
- Donde se crea el `RegistroUso` (paso 7), guarda `intentos: vistaIntentos(intentos)`. Si hoy no se registra nada cuando todos los modelos fallan, registra un uso con tokens 0 y la traza, para que los fallos también queden en el historial.
- En `app/cursos/[id]/costos/page.tsx`, añade las columnas "Modelo que respondió" y "Fallos previos" (con el detalle en un `<details>`).

## 8. Pruebas

Con el framework de pruebas que ya usa el proyecto (paso 7 dejó 12), agrega pruebas de `clasificar`:
- 402 con `can only afford 3951` → motivo `sin_saldo` y la explicación contiene `3951`.
- 401 → `llave_invalida`; 404 → `modelo_inexistente`; 429 → `limite_uso`; 503 → `error_proveedor`.
- 200 con detalle "respuesta vacía" → `respuesta_vacia`.
- `error` con detalle "This operation was aborted" → `tiempo_agotado`.
- 200 sin detalle → `ok: true`.
- `resumenTraza`: caso con ganador y fallos previos, y caso sin ganador.

## Cómo verificar

1. Abre `/diagnostico-ia` y pulsa "Probar ahora": cada modelo debe salir ✓ o ✕ con su motivo en español.
2. Pon un ID de modelo falso al inicio de `AI_MODELS` y genera una estructura: debe responder el siguiente modelo y la traza debe mostrar "modelo inexistente" para el falso.
3. Fuerza un fallo total (por ejemplo, quita temporalmente todos los modelos válidos): debe verse el banner rojo con el motivo de cada intento, sin ninguna llave de API visible.
4. Revisa la consola del servidor y el HTML de la página: no debe aparecer ninguna llave completa.
