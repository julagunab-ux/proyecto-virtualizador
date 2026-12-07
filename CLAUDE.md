# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

"Guionizador": a Next.js 16 (App Router, React 19, Tailwind 4) tool for writing e-learning course scripts. Domain language, UI text, identifiers, and commit messages are in Spanish; keep new code consistent with that.

## Commands

```bash
npm run dev          # dev server on http://localhost:3000
npm run build        # production build (also the main type check)
npm run lint         # eslint (flat config, next core-web-vitals + typescript)

npx prisma generate              # regenerate the client after editing prisma/schema.prisma
npx prisma db push               # sync schema to the DB (no prisma/migrations folder exists yet)
npx tsx prisma/seed.tsx          # seed the interaction/trigger catalog (idempotent upserts)
node test_openrouter.js          # old smoke test; still reads the legacy single OPENROUTER_API_KEY
```

`npm test` runs the vitest unit tests (`lib/*.test.ts`). In dev, `GET /api/ia/prueba` checks every configured key and model with the app's real config.

Env vars (names only in `.env.example`; real values go in `.env.local`, never commit them):
- `DATABASE_URL` (PostgreSQL), in `.env`/`.env.local`.
- `OPENROUTER_API_KEYS` and `AI_MODELS`: comma-separated lists. `lib/ai.ts` tries each model in order, and each key within a model, moving to the next key on 401/402/429.
- `PINECONE_API_KEY`, `PINECONE_INDEX`: the source-fragment index (`lib/pinecone.ts`).
- `AI_PRECIOS`: JSON `{"<model id>":{"entrada":<USD per 1M input tokens>,"salida":<USD per 1M output tokens>}}`. A model with no entry shows as "sin precio". Copy prices from OpenRouter; never invent them.
- `AI_TOPE_TOKENS_DIA`: daily token cap (input + output, rolling 24 h) per course. `0` or empty means no cap. When it is reached, the generation routes respond 429.
- `APP_USUARIO`, `APP_CLAVE`: HTTP Basic auth for every page and `/api` route (`proxy.ts`, Next 16's renamed middleware; logic in `lib/accesoBasico.ts`). In production, if either is missing, everything returns 503. In dev without them, nothing is protected. Deployment steps are in `DESPLIEGUE.md`.

Prisma is v6 (`@prisma/client` / `prisma-client-js` generator) even though the config file is named `prisma7.config.ts`. Don't apply Prisma 7 conventions (driver adapters, new generator) unless doing an explicit upgrade.

## Architecture

**Content hierarchy** (`prisma/schema.prisma`): `Curso → Leccion → Diapositiva → Capa → Item`. A Curso is shown as `linea_nivel_titulo_periodo`. A `Capa` (layer of a slide) is the main editing unit. It has an `estado` (`"borrador" | "aprobada"`), free-text script fields (explicacion, visual, audio, etc.), JSON `triggers` (`[{tipo, detalle}]`), and JSON `extra`.

**Data-driven interaction forms.** A Capa's `interaccion` is a string that matches `InteraccionCatalogo.nombre`. It is not a foreign key. Catalog rows (`tipo: "interaccion" | "trigger"`) carry `campos: RepeaterConfig[]`, a JSON schema that describes one or more repeaters: `kind`, `itemLabel`, `repeatable`, `fields: Campo[]`, and `audioCtx`. The editor renders forms from that schema:
- `components/CapaEditor.tsx` loads the capa via `/api/capas/[id]` and the whole catalog via `/api/interacciones`, finds the matching entry by name, and autosaves field changes with PATCH (debounced).
- `Repeater` → `ItemCard` → `DynField` render one repeater's items. `DynField` switches on `Campo.type` (`corto | largo | numero | imagen | lista`).
- Each `Item` stores its field values in `datos` (JSON keyed by `Campo.key`) and records which repeater it belongs to in `kind`.

To add a new interaction type, add it to the `interacciones` array in `prisma/seed.tsx` and re-seed. No UI code changes are needed. The shared TS shapes for these JSON columns live in `lib/types.ts`, and the seed file duplicates the `Campo` and `Repeater` types.

**Data access.** Server components query Prisma directly through the singleton in `lib/prisma.ts`, using `export const dynamic = "force-dynamic"`. Client components (`"use client"`, the `Crear*Form` components and the editor) call the REST handlers under `app/api/*`. Route handlers and pages use the async `params: Promise<{ id: string }>` signature, which Next.js 16 requires.

**AI generation** (`lib/generacion.ts`, `lib/ai.ts`). It runs in two stages. `POST /api/lecciones/[id]/estructura` proposes slides and layers, and `.../estructura/aprobar` creates them as `generacion: "pendiente"`. Then `POST /api/capas/[id]/generar` fills one layer (`{ forzar: true }` regenerates it). Every call goes through `pedirJSON`, which validates, retries once, and runs under a total time budget (`AI_PLAZO_TOTAL_MS`, 120 s by default) so it stays under `maxDuration = 150`. Each attempt has its own timeout (`AI_TIMEOUT_INTENTO_MS`, 90 s; `AI_TIMEOUT_INTENTO_FREE_MS`, 40 s for `:free` and `openrouter/free` models), and no attempt starts with less than 15 s left. Free models use only the first key and move straight to the next model on 429, 403 or an empty response. Each call, successful or not, is logged in `RegistroUso` (model, tokens, ms, estimated cost) via `lib/costos.ts`; `/cursos/[id]/costos` summarizes it. `RegistroUso` is deleted in cascade with its Curso.

**Review before approval** (`lib/revision.ts`). The model cites the fragments it used. These citations are stored in `Capa.citas`. `Capa.alertas` stores heuristic warnings: pending `[SME: ...]`, no citations, and laws, percentages, or UVT not found in the retrieved text. These are warnings, not fact checks, and they can give false positives. The PATCH handler for capas returns 409 (`requiereRevision`) when someone approves a `generacion: "generada"` layer without `revisada: true`. On approval it sets `revisadaEn`, and regenerating clears it. Manual layers are approved without this check. Saving a non-empty `brief` on a manual layer moves it to `"pendiente"`. `Capa.parteAudio` is a stable per-lesson counter for the audio file name, so deleting layers never renumbers the others.

**Routing layout.** Route handlers live only under `app/api/<recurso>/`. Pages live only at `app/{cursos,lecciones,diapositivas,capas}/[id]/page.tsx`, and `/capas/[id]` renders `CapaEditor`. Don't put a `route.ts` next to a `page.tsx`. Mutable routes whitelist fields (`camposPermitidos`) instead of passing the request body to Prisma. After you delete or move routes, `npm run build` can fail on stale types in `.next/dev/types/validator.ts`. That folder is generated by `next dev`, so delete it.
