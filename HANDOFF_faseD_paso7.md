# Handoff para Claude Code — Fase D, Paso 7: salvaguardas (costos, citas, revisión obligatoria) y pendientes del paso 6

Qué agrega:

1. **Registro de uso y costos**: cada llamada a la IA (estructura o capa) guarda modelo, tokens de entrada y salida, tiempo y costo estimado. Hay una página `/cursos/[id]/costos` y un tope diario opcional de tokens por curso.
2. **Citas por capa**: la IA indica qué fragmentos de las fuentes usó. Se guardan en la capa (título, página y un extracto) y se muestran en el editor.
3. **Alertas**: marcadores `[SME: ...]` pendientes, capas sin citas ni `[SME]`, y referencias normativas o porcentajes que no aparecen en las fuentes recuperadas. Son avisos heurísticos, no bloqueos.
4. **Revisión obligatoria**: una capa generada por IA no se puede aprobar sin confirmar que se revisaron las citas y alertas.
5. **Pendientes que dejó el paso 6**: tiempo total por solicitud (para no pasar de `maxDuration` en Vercel), botón Regenerar, brief editable (para poder generar capas creadas a mano) y nombre de archivo de audio estable.

Requisitos previos: paso 6 aplicado (con las correcciones que ya hiciste) y funcionando.

Instrucción para Claude Code: aplica en el orden de abajo. Antes de empezar, abre `lib/ai.ts`, `lib/generacion.ts`, las tres rutas del paso 6, `CapaEditor.tsx`, `GenerarLeccion.tsx` y la ruta PATCH de capas, y compara con lo que este handoff asume. Este handoff se escribió contra el código del handoff del paso 6, no contra tu código real: si algo difiere (nombres, firmas, correcciones que ya hiciste), ajusta el código de este handoff al código real, no al revés, y dime qué cambiaste. Si algún archivo tiene cambios propios que no aparecen aquí, muéstrame el diff antes de sobreescribir. NO escribas llaves reales ni toques `.env`. Usa `npx prisma db push` (NUNCA `migrate dev`, no existe historial de migraciones). Al final corre `npx prisma generate` y `npm run build`.

---

## 1. `prisma/schema.prisma`

En `model Curso` agrega la relación:
```prisma
  registrosUso RegistroUso[]
```

En `model Capa` agrega:
```prisma
  citas      Json      @default("[]")   // [{ fuenteId, titulo, pagina?, fragmento }]
  alertas    Json      @default("[]")   // [{ codigo, nivel, texto }]
  revisadaEn DateTime?                  // cuándo el usuario confirmó la revisión de citas y alertas
  parteAudio Int?                       // consecutivo estable del archivo de audio dentro de la lección
```

Modelo nuevo:
```prisma
model RegistroUso {
  id            String   @id @default(cuid())
  cursoId       String
  curso         Curso    @relation(fields: [cursoId], references: [id], onDelete: Cascade)
  leccionId     String?
  capaId        String?
  tipo          String   // "estructura" | "capa"
  modelo        String   @default("")
  tokensEntrada Int      @default(0)
  tokensSalida  Int      @default(0)
  costoUsd      Float?   // null si el modelo no tiene precio en AI_PRECIOS
  ms            Int      @default(0)
  ok            Boolean  @default(true)
  error         String   @default("")
  creadoEn      DateTime @default(now())

  @@index([cursoId, creadoEn])
}
```

Aplicar: `npx prisma db push`. Las capas existentes quedan con `citas = []`, `alertas = []`, `revisadaEn = null` y `parteAudio = null` (se asigna al generar).

Importante: como `RegistroUso` se borra en cascada con el curso, revisa que el borrado de cursos (handoff de borrado) siga funcionando.

---

## 2. Variables de entorno (solo nombres; el usuario las pone en `.env.local`)

Agrega a `.env.example` (sin valores reales) y documenta en `CLAUDE.md`:
```
# Precios en USD por millón de tokens, por ID de modelo. Si falta un modelo, el costo se muestra como "sin precio".
AI_PRECIOS={"id/del-modelo":{"entrada":0,"salida":0}}
# Tope diario de tokens (entrada + salida) por curso. 0 o vacío = sin tope.
AI_TOPE_TOKENS_DIA=0
```
No inventes precios: el usuario los copia de la página de cada modelo en OpenRouter.

---

## 3. `lib/ai.ts` — uso, tiempo total y detección de respuesta cortada

Cambios sobre la versión actual (conserva todo lo demás):

```ts
export type UsoIA = { tokensEntrada: number; tokensSalida: number };

export type ResultadoIA = {
  texto: string;
  modelo: string;
  intentos: Intento[];
  uso: UsoIA;        // nuevo
  ms: number;        // nuevo: duración total de la llamada
  cortada: boolean;  // nuevo: el modelo se quedó sin max_tokens
};
```

En el tipo de `opciones` agrega `plazoTotalMs?: number`.

Al inicio de `llamarIA`:
```ts
  const inicio = Date.now();
  const fin = opciones.plazoTotalMs ? inicio + opciones.plazoTotalMs : Number.POSITIVE_INFINITY;
```

Dentro del `for` de llaves, ANTES de crear el `AbortController`:
```ts
      const restante = fin - Date.now();
      if (restante < 3000) {
        intentos.push({ modelo, llave: i + 1, estado: "error", detalle: "plazo total agotado" });
        throw new ErrorIA("Se agotó el tiempo total de la solicitud", intentos);
      }
```
y el temporizador pasa a:
```ts
      const temporizador = setTimeout(() => control.abort(), Math.min(opciones.timeoutMs ?? 90_000, restante));
```

En la rama de éxito (`res.ok`), al devolver:
```ts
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
```
Si el proveedor no devuelve `usage`, los tokens quedan en 0 (no rompe nada). Revisa quién más llama a `llamarIA` (por ejemplo `/api/ia/prueba`) y que sigan compilando.

---

## 4. `lib/costos.ts` (nuevo)

```ts
import { prisma } from "@/lib/prisma";

type Precio = { entrada: number; salida: number };

function precios(): Record<string, Precio> {
  try {
    return JSON.parse(process.env.AI_PRECIOS ?? "{}");
  } catch {
    return {};
  }
}

/** Costo estimado en USD, o null si el modelo no tiene precio configurado. */
export function estimarCosto(modelo: string, tokensEntrada: number, tokensSalida: number): number | null {
  const tabla = precios();
  const clave = Object.keys(tabla).find((k) => k === modelo || modelo.startsWith(k) || k.startsWith(modelo));
  if (!clave) return null;
  const p = tabla[clave];
  return (tokensEntrada * p.entrada + tokensSalida * p.salida) / 1_000_000;
}

export type DatosUso = {
  cursoId: string;
  leccionId?: string;
  capaId?: string;
  tipo: "estructura" | "capa";
  modelo?: string;
  tokensEntrada?: number;
  tokensSalida?: number;
  ms?: number;
  ok: boolean;
  error?: string;
};

/** Registra el uso. Nunca lanza: un fallo aquí no debe romper la generación. */
export async function registrarUso(d: DatosUso) {
  try {
    const tin = d.tokensEntrada ?? 0;
    const tout = d.tokensSalida ?? 0;
    await prisma.registroUso.create({
      data: {
        cursoId: d.cursoId,
        leccionId: d.leccionId,
        capaId: d.capaId,
        tipo: d.tipo,
        modelo: d.modelo ?? "",
        tokensEntrada: tin,
        tokensSalida: tout,
        costoUsd: d.modelo ? estimarCosto(d.modelo, tin, tout) : null,
        ms: d.ms ?? 0,
        ok: d.ok,
        error: (d.error ?? "").slice(0, 300),
      },
    });
  } catch (e) {
    console.error("No se pudo registrar el uso de IA", e);
  }
}

/** true si el curso ya alcanzó el tope diario de tokens (AI_TOPE_TOKENS_DIA). */
export async function topeDiarioExcedido(cursoId: string): Promise<boolean> {
  const tope = Number(process.env.AI_TOPE_TOKENS_DIA ?? 0);
  if (!tope || tope <= 0) return false;
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const r = await prisma.registroUso.aggregate({
    where: { cursoId, creadoEn: { gte: desde } },
    _sum: { tokensEntrada: true, tokensSalida: true },
  });
  return (r._sum.tokensEntrada ?? 0) + (r._sum.tokensSalida ?? 0) >= tope;
}
```

---

## 5. `lib/revision.ts` (nuevo) — citas y alertas

```ts
export type Cita = { fuenteId: string; titulo: string; pagina?: number; fragmento: string };

export type Alerta = {
  codigo: "SME_PENDIENTE" | "SIN_CITAS" | "CIFRA_SIN_FUENTE";
  nivel: "aviso";
  texto: string;
};

export function contarSME(textos: string[]): number {
  return textos.reduce((n, t) => n + (t.match(/\[SME:/gi)?.length ?? 0), 0);
}

// Referencias normativas, porcentajes y unidades tributarias: lo que más daño hace si se inventa.
const REFERENCIAS =
  /(?:\b(?:ley|decreto|resoluci[oó]n|art[ií]culo|art\.)\s+\d[\d./-]*|\b\d+(?:[.,]\d+)?\s?%|\b\d+(?:[.,]\d+)?\s?(?:UVT|SMMLV|SMLMV)\b)/gi;

const plano = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/**
 * Heurística: NO es una verificación factual. Detecta referencias que la capa menciona
 * y que no aparecen en los fragmentos recuperados ni en el brief/notas. Puede dar falsos positivos.
 */
export function calcularAlertas(p: {
  textos: string[];   // todo el texto generado (explicación, visual, audio, ítems)
  citas: Cita[];
  contexto: string[]; // fragmentos recuperados + brief + objetivo + notas
}): Alerta[] {
  const alertas: Alerta[] = [];
  const sme = contarSME(p.textos);

  if (sme > 0) {
    alertas.push({
      codigo: "SME_PENDIENTE",
      nivel: "aviso",
      texto: `${sme} marcador(es) [SME] por resolver con el experto antes de producir.`,
    });
  }

  if (p.citas.length === 0 && sme === 0) {
    alertas.push({
      codigo: "SIN_CITAS",
      nivel: "aviso",
      texto: "La capa no cita ninguna fuente ni marca [SME]. Confirma que no afirma datos técnicos sin respaldo.",
    });
  }

  const base = plano(p.contexto.join(" "));
  const sinFuente = new Set<string>();
  for (const t of p.textos) {
    for (const m of t.match(REFERENCIAS) ?? []) {
      if (!base.includes(plano(m))) sinFuente.add(m.trim());
    }
  }
  if (sinFuente.size > 0) {
    alertas.push({
      codigo: "CIFRA_SIN_FUENTE",
      nivel: "aviso",
      texto: `No aparecen en las fuentes recuperadas: ${[...sinFuente].slice(0, 5).join("; ")}. Verifica contra la fuente oficial.`,
    });
  }

  return alertas;
}
```

---

## 6. `lib/generacion.ts` — citas en el prompt, plazo total y reintento ampliado

### 6.1 `REGLAS_SISTEMA`
Agrega esta regla antes de la de "Responde ÚNICAMENTE con un objeto JSON" y renumera esa como la 11:
```
10. Cita tus fuentes: en el campo "fuentes" lista los números (n) de los fragmentos que realmente usaste; usa [] si no usaste ninguno. Nunca cites un número que no exista.
```

### 6.2 `pedirJSON` (reemplazar completa)
```ts
export async function pedirJSON<T>(
  mensajes: MensajeIA[],
  validar: (d: unknown) => T,
  opciones: { temperatura?: number; maxTokens?: number; timeoutMs?: number; plazoTotalMs?: number }
): Promise<{ dato: T; modelo: string; uso: UsoIA; ms: number }> {
  const inicio = Date.now();
  const plazo = opciones.plazoTotalMs ?? 52_000;
  const uso: UsoIA = { tokensEntrada: 0, tokensSalida: 0 };
  let maxTokens = opciones.maxTokens;
  let actuales = [...mensajes];
  let ultimoError = "";

  for (let intento = 0; intento < 2; intento++) {
    const restante = plazo - (Date.now() - inicio);
    if (intento > 0 && restante < 15_000) break; // no alcanza el tiempo para reintentar

    const r = await llamarIA(actuales, { ...opciones, maxTokens, plazoTotalMs: restante });
    uso.tokensEntrada += r.uso.tokensEntrada;
    uso.tokensSalida += r.uso.tokensSalida;

    try {
      return { dato: validar(extraerJSON(r.texto)), modelo: r.modelo, uso, ms: Date.now() - inicio };
    } catch (e) {
      ultimoError = e instanceof Error ? e.message : String(e);
      if (r.cortada && maxTokens) maxTokens = Math.min(Math.round(maxTokens * 1.5), 8000);
      actuales = [
        ...mensajes,
        { role: "assistant", content: r.texto },
        { role: "user", content: `Tu respuesta no es válida: ${ultimoError}. Responde de nuevo solo con el JSON corregido.` },
      ];
    }
  }

  throw new Error(`La IA no devolvió un resultado válido: ${ultimoError}`);
}
```
Importa `UsoIA` desde `@/lib/ai`. Si en tu versión ya escalaste `maxTokens` según el tamaño (corrección 6 del paso 6), conserva esa lógica y solo suma el reintento ampliado.

### 6.3 `mensajesCapa` y `validarContenido`
- En el tipo `ContenidoCapa` agrega `fuentes: number[]`.
- En el prompt de `mensajesCapa`, en la lista "Produce el contenido de la capa", agrega:
  `- "fuentes": números de los fragmentos (n) que usaste, por ejemplo [1,3]; [] si no usaste ninguno.`
  y en el formato de respuesta agrega `"fuentes":[1]` (por ejemplo `{"explicacion":"...", ... ,"items":[...],"fuentes":[1]}`).
- `validarContenido` recibe un cuarto parámetro `nFragmentos: number` y calcula, sin lanzar errores:
```ts
  const fuentes = [
    ...new Set(
      (Array.isArray(o.fuentes) ? o.fuentes : [])
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= nFragmentos)
    ),
  ];
```
  y lo incluye en el objeto devuelto.

---

## 7. Rutas de API

### 7.1 `app/api/capas/[id]/generar/route.ts`
Imports nuevos:
```ts
import { registrarUso, topeDiarioExcedido } from "@/lib/costos";
import { calcularAlertas, type Cita } from "@/lib/revision";
```
Cambios:

1. Al inicio del `try`, antes de buscar o llamar a la IA:
```ts
    const t0 = Date.now();
    if (await topeDiarioExcedido(curso.id)) {
      return NextResponse.json(
        { error: "Se alcanzó el tope diario de tokens de este curso (AI_TOPE_TOKENS_DIA)." },
        { status: 429 }
      );
    }
```
   (declara `t0` fuera del `try` si el `catch` lo necesita).

2. La llamada pasa a:
```ts
    const { dato, modelo, uso, ms } = await pedirJSON(
      mensajes,
      (d) => validarContenido(d, definicion, triggersDisponibles, busqueda.resultados.length),
      { temperatura: 0.4, maxTokens: 4000, timeoutMs: 55_000, plazoTotalMs: 52_000 }
    );
```
   (mantén tu `maxTokens` escalado si ya lo tienes).

3. Sustituye el cálculo del nombre de archivo (que dependía del orden actual) por un consecutivo estable:
```ts
    let parte = capa.parteAudio;
    if (parte === null) {
      const maximo = Math.max(
        0,
        ...leccion.diapositivas.flatMap((d) => d.capas.map((c) => c.parteAudio ?? 0))
      );
      parte = maximo + 1;
    }
    const nombreArchivo = nombreRecurso(curso, "audio", leccion.numero, parte, "wav");
```
   Ya no hace falta `ordenarCapas` aquí (quita el import si queda sin uso).

4. Citas y alertas:
```ts
    const citas: Cita[] = dato.fuentes.map((n) => {
      const r = busqueda.resultados[n - 1];
      return { fuenteId: r.fuenteId, titulo: r.titulo, pagina: r.pagina, fragmento: r.texto.slice(0, 300) };
    });
    const textos = [
      dato.explicacion,
      dato.visual,
      dato.audio,
      ...dato.items.flatMap((it) => [...Object.values(it.datos), it.imagenDesc, it.audioTexto]),
    ];
    const contexto = [...busqueda.resultados.map((r) => r.texto), capa.brief, leccion.objetivo, leccion.notas];
    const alertas = calcularAlertas({ textos, citas, contexto });
```

5. En el `prisma.capa.update` de éxito agrega:
```ts
          parteAudio: parte,
          citas: JSON.parse(JSON.stringify(citas)),
          alertas: JSON.parse(JSON.stringify(alertas)),
          revisadaEn: null, // contenido nuevo: requiere nueva revisión
```

6. Después de la transacción, registra el uso:
```ts
    await registrarUso({
      cursoId: curso.id, leccionId: leccion.id, capaId: capa.id, tipo: "capa",
      modelo, tokensEntrada: uso.tokensEntrada, tokensSalida: uso.tokensSalida, ms, ok: true,
    });
```
   y en el `catch`:
```ts
    await registrarUso({
      cursoId: curso.id, leccionId: leccion.id, capaId: capa.id, tipo: "capa",
      ms: Date.now() - t0, ok: false, error: mensaje,
    });
```
   (si `t0` no está en alcance dentro del `catch`, muévelo antes del `try`).

### 7.2 `app/api/lecciones/[id]/estructura/route.ts`
- Antes de llamar a la IA: el mismo chequeo `topeDiarioExcedido(curso.id)` → 429.
- `pedirJSON` ahora devuelve `uso` y `ms`; agrega `plazoTotalMs: 52_000`.
- Registra el uso con `tipo: "estructura"` y `leccionId`, tanto en éxito como en error.

### 7.3 `app/api/lecciones/[id]/estructura/aprobar/route.ts`
Al crear las capas reales, asigna `parteAudio` consecutivo para toda la lección en el orden natural (diapositiva 1, sus capas en orden; luego la diapositiva 2, etc.): un contador que empieza en 0 y hace `++contador` por cada capa creada. Así el archivo de audio de cada capa queda fijo aunque después se agreguen o borren capas.

### 7.4 PATCH de capas (la ruta que hoy aprueba y edita capas; probablemente `app/api/capas/[id]/route.ts`)
Localiza dónde se cambia `estado` a "aprobada" y agrega:

1. **Revisión obligatoria.** Si el cuerpo trae `estado: "aprobada"`, la capa actual NO está aprobada y `capa.generacion === "generada"`:
```ts
   if (body.revisada !== true) {
     return NextResponse.json(
       { error: "Debes confirmar la revisión de las citas y alertas antes de aprobar.", requiereRevision: true },
       { status: 409 }
     );
   }
   // al aprobar: data.revisadaEn = new Date()
```
   Las capas manuales (`generacion = ""`) se aprueban como siempre.

2. **Brief editable.** Si el cuerpo trae `brief` (string): guárdalo recortado a 600 caracteres. Si la capa no está aprobada, su `generacion` es `""` y el brief resultante no está vacío, pon `generacion = "pendiente"`; así las capas creadas a mano se pueden generar desde `/lecciones/[id]/generar`.

---

## 8. Componentes

### 8.1 `components/PanelRespaldo.tsx` (nuevo)
```tsx
"use client";

import type { Alerta, Cita } from "@/lib/revision";

export default function PanelRespaldo({
  generacion,
  citas,
  alertas,
  aprobada,
  revisada,
  onRevisada,
}: {
  generacion: string;
  citas: Cita[];
  alertas: Alerta[];
  aprobada: boolean;
  revisada: boolean;
  onRevisada: (v: boolean) => void;
}) {
  if (generacion !== "generada") return null;

  return (
    <section className="rounded-lg border border-neutral-300 p-4 text-sm space-y-3">
      <h3 className="font-semibold">Respaldo y revisión (borrador generado por IA)</h3>

      <div>
        <p className="font-medium">Fuentes citadas</p>
        {citas.length === 0 ? (
          <p className="text-neutral-600">La capa no cita fuentes.</p>
        ) : (
          <ul className="list-disc pl-5 space-y-1">
            {citas.map((c, i) => (
              <li key={i}>
                <span className="font-medium">{c.titulo}</span>
                {c.pagina !== undefined && ` (p. ${c.pagina})`}
                <span className="block text-neutral-600">“{c.fragmento}”</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <p className="font-medium">Alertas</p>
        {alertas.length === 0 ? (
          <p className="text-neutral-600">Sin alertas automáticas. Esto no sustituye la revisión.</p>
        ) : (
          <ul className="list-disc pl-5 space-y-1">
            {alertas.map((a, i) => (
              <li key={i}>{a.texto}</li>
            ))}
          </ul>
        )}
      </div>

      {!aprobada && (
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={revisada} onChange={(e) => onRevisada(e.target.checked)} className="mt-1" />
          <span>Revisé las citas y las alertas de esta capa.</span>
        </label>
      )}
    </section>
  );
}
```
Ajusta las clases al estilo del proyecto si difiere.

### 8.2 `CapaEditor.tsx` (integración; adapta al código real)
- Estado `revisada`, inicial `!!capa.revisadaEn`. Pásale al editor `citas`, `alertas` y `revisadaEn` desde la página que lo carga (son campos de `Capa`).
- Muestra `<PanelRespaldo ... />` junto al botón de aprobar.
- El botón Aprobar queda deshabilitado si `capa.generacion === "generada" && !revisada`, y la petición PATCH envía `revisada`. Muestra el mensaje del 409 si llega.
- Agrega un campo "Brief para la IA (opcional)" que se guarda con PATCH `brief`. Si la capa es manual y el brief no está vacío, indica que podrá generarse desde la pantalla Generar.

### 8.3 `GenerarLeccion.tsx` — botón Regenerar
En la lista de capas, para las que estén en `generada` o `error` y no `aprobada`, agrega un botón "Regenerar" en dos pasos (primer clic: "¿Reemplazar el contenido?"; segundo clic: ejecutar). Llama a `POST /api/capas/${id}/generar` con `{ forzar: true }` y reutiliza `marcar(...)` igual que el bucle de generación (estados `generando`, `generada`, `error`). Una capa aprobada no muestra el botón (la API ya responde 409).
Opcional: en cada fila muestra "N citas" y "N alertas" (pasa los conteos desde la página, leyendo `capa.citas` y `capa.alertas`).

---

## 9. Página de costos `app/cursos/[id]/costos/page.tsx` (nueva)

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const fmtUsd = (n: number | null) => (n === null ? "sin precio" : `USD ${n.toFixed(4)}`);

export default async function CostosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const curso = await prisma.curso.findUnique({
    where: { id },
    select: { id: true, titulo: true, lecciones: { select: { id: true, numero: true, titulo: true } } },
  });
  if (!curso) notFound();

  const registros = await prisma.registroUso.findMany({ where: { cursoId: id }, orderBy: { creadoEn: "desc" } });

  const suma = (rs: typeof registros) => ({
    llamadas: rs.length,
    errores: rs.filter((r) => !r.ok).length,
    tin: rs.reduce((n, r) => n + r.tokensEntrada, 0),
    tout: rs.reduce((n, r) => n + r.tokensSalida, 0),
    costo: rs.some((r) => r.costoUsd !== null) ? rs.reduce((n, r) => n + (r.costoUsd ?? 0), 0) : null,
    ms: rs.length ? Math.round(rs.reduce((n, r) => n + r.ms, 0) / rs.length) : 0,
  });

  const total = suma(registros);
  const modelos = [...new Set(registros.map((r) => r.modelo || "(sin respuesta)"))];
  const porModelo = modelos.map((m) => ({ nombre: m, ...suma(registros.filter((r) => (r.modelo || "(sin respuesta)") === m)) }));
  const porLeccion = curso.lecciones
    .map((l) => ({ nombre: `${l.numero}. ${l.titulo}`, ...suma(registros.filter((r) => r.leccionId === l.id)) }))
    .filter((l) => l.llamadas > 0);

  const celda = "border border-neutral-300 px-2 py-1 text-sm";
  const Tabla = ({ filas }: { filas: ({ nombre: string } & ReturnType<typeof suma>)[] }) => (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          {["", "Llamadas", "Errores", "Tokens entrada", "Tokens salida", "Costo estimado", "ms promedio"].map((h) => (
            <th key={h} className={`${celda} text-left`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.nombre}>
            <td className={celda}>{f.nombre}</td>
            <td className={celda}>{f.llamadas}</td>
            <td className={celda}>{f.errores}</td>
            <td className={celda}>{f.tin}</td>
            <td className={celda}>{f.tout}</td>
            <td className={celda}>{fmtUsd(f.costo)}</td>
            <td className={celda}>{f.ms}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <main className="mx-auto max-w-5xl p-6 space-y-6">
      <Link href={`/cursos/${curso.id}`} className="text-sm underline">← {curso.titulo}</Link>
      <h1 className="text-2xl font-bold">Uso y costos de IA</h1>
      <p className="text-sm text-neutral-600">
        El costo es una estimación con los precios de AI_PRECIOS; los modelos sin precio configurado aparecen como “sin precio”.
      </p>
      <Tabla filas={[{ nombre: "Total del curso", ...total }]} />
      <h2 className="text-lg font-semibold">Por modelo</h2>
      <Tabla filas={porModelo} />
      <h2 className="text-lg font-semibold">Por lección</h2>
      <Tabla filas={porLeccion} />
      <h2 className="text-lg font-semibold">Últimas llamadas</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {["Fecha", "Tipo", "Modelo", "Tokens", "ms", "Resultado"].map((h) => (
              <th key={h} className={`${celda} text-left`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {registros.slice(0, 25).map((r) => (
            <tr key={r.id}>
              <td className={celda}>{r.creadoEn.toLocaleString("es-CO")}</td>
              <td className={celda}>{r.tipo}</td>
              <td className={celda}>{r.modelo || "—"}</td>
              <td className={celda}>{r.tokensEntrada + r.tokensSalida}</td>
              <td className={celda}>{r.ms}</td>
              <td className={celda}>{r.ok ? "ok" : `error: ${r.error}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
```
Agrega en la página del curso un enlace "Costos de IA" hacia `/cursos/${curso.id}/costos`. Recuerda: no debe haber un `route.ts` junto a un `page.tsx` en la misma carpeta.

---

## 10. Documentación
Actualiza `CLAUDE.md`: variables `AI_PRECIOS` y `AI_TOPE_TOKENS_DIA`, el modelo `RegistroUso`, el flujo de revisión obligatoria y que las alertas son heurísticas. Corrige la mención a `OPENROUTER_API_KEY` si sigue (ahora es `OPENROUTER_API_KEYS` y `AI_MODELS`).

---

## Cómo probarlo
1. `npx prisma db push`, `npx prisma generate`, `npm run build` sin errores. Pon `AI_PRECIOS` en `.env.local` con el precio de tu modelo (copiado de OpenRouter) y reinicia `npm run dev`.
2. Genera 2 capas de una lección. Abre `/cursos/[id]/costos`: deben aparecer las llamadas con tokens, modelo, tiempo y costo (o "sin precio" si el modelo no está en `AI_PRECIOS`).
3. Abre una capa generada en el editor: debe mostrar "Respaldo y revisión" con las fuentes citadas (título, página y extracto) y las alertas. Verifica que los extractos correspondan de verdad a lo que dice la capa.
4. Intenta aprobarla SIN marcar la casilla: no debe permitirlo (el botón deshabilitado y, por API, 409 con `requiereRevision`). Marca la casilla y apruébala: debe quedar aprobada con `revisadaEn`.
5. Prueba una capa manual (sin IA): se aprueba sin pedir revisión.
6. Alertas: genera una capa sobre un punto que las fuentes NO cubren. Debe aparecer `[SME: ...]` y la alerta de SME pendiente. Si la capa menciona un porcentaje o una ley que no está en las fuentes, debe aparecer la alerta de cifra sin fuente.
7. Regenerar: en una capa generada, pulsa Regenerar (dos clics). El contenido cambia, las citas y alertas se recalculan y `revisadaEn` vuelve a vacío. Una capa aprobada no ofrece el botón.
8. Brief: crea una capa a mano, escribe un brief en el editor y guarda. Debe pasar a "pendiente" y poder generarse desde `/lecciones/[id]/generar`.
9. Nombre de archivo estable: genera una lección, borra una capa intermedia, genera otra capa nueva. Los nombres `..._parteNN.wav` de las demás capas no deben cambiar y el de la nueva no debe repetir uno existente.
10. Tope: pon `AI_TOPE_TOKENS_DIA=500`, reinicia y genera una capa: debe responder 429 con el mensaje del tope una vez superado. Vuelve a `0` al terminar.
11. Tiempo total: simula un modelo lento (o reduce temporalmente `plazoTotalMs`): la capa debe quedar en "error" con mensaje, no "pendiente" sin explicación.
12. Borrado: borra un curso de prueba con registros de uso; debe borrarse sin error.

Reporta qué pasó en cada prueba (pasó, pasó con ajuste, falló) y los errores completos.
