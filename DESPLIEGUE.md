# Despliegue en Vercel

## Variables de entorno

Cárgalas en Vercel (Settings → Environment Variables) con valores de producción **antes** del primer deploy. Aquí solo van los nombres. Las descripciones están en `.env.example`.

Obligatorias:

- `DATABASE_URL`
- `OPENROUTER_API_KEYS`
- `AI_MODELS`
- `PINECONE_API_KEY`
- `APP_USUARIO`
- `APP_CLAVE`

Opcionales (si faltan, se usa el valor por defecto):

- `PINECONE_INDEX`
- `AI_PRECIOS`
- `AI_TOPE_TOKENS_DIA`
- `AI_MAX_TOKENS_ESTRUCTURA`
- `AI_MAX_TOKENS_CAPA`
- `AI_PLAZO_TOTAL_MS`
- `AI_TIMEOUT_INTENTO_MS`
- `AI_TIMEOUT_INTENTO_FREE_MS`

Sin `APP_USUARIO` y `APP_CLAVE`, la app responde 503 "Acceso no configurado" en producción. Toda la app (páginas y `/api`) pide usuario y clave con autenticación básica (`proxy.ts`).

## Esquema de la base de datos

El proyecto no usa migraciones. Aplica el esquema contra la base de producción, con su cadena solo en esa terminal:

```bash
DATABASE_URL="cadena-de-produccion" npx prisma db push
```

En PowerShell:

```powershell
$env:DATABASE_URL="cadena-de-produccion"; npx prisma db push
```

Repite este paso **antes** de hacer push de cualquier cambio en `prisma/schema.prisma`. El cliente de Prisma se genera en cada build (`prisma generate && next build`).

Para cargar el catálogo de interacciones en una base nueva, usa el mismo `DATABASE_URL` y corre `npx tsx prisma/seed.tsx`.

## Fluid compute

Las rutas que generan con IA tienen `maxDuration = 150` (2,5 minutos). Para que ese límite valga, **fluid compute debe estar activo** en Vercel (Settings → Functions). Sin fluid compute, el plan Hobby corta las funciones antes y la generación falla por tiempo.

## Diagnóstico solo en desarrollo

`/api/ia/prueba`, `/api/ia/prueba-pinecone` y `/diagnostico-ia` no funcionan en producción, a propósito: las rutas responden 404 y la página muestra un aviso. Usa `npm run dev` para diagnosticar llaves y modelos.
