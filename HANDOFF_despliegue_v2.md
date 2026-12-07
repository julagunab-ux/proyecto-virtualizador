# HANDOFF — Preparar el proyecto para desplegarlo en Vercel (versión 2)

Para aplicar con Claude Code sobre el proyecto real. Reemplaza a `HANDOFF_despliegue_github_vercel.md`: el código **ya está en GitHub**, así que este documento parte de ese estado.

**Reglas de seguridad (no negociables)**
- Nunca leas, imprimas, copies ni subas el contenido de `.env`, `.env.local` ni de ninguna llave de API. Puedes listar los **nombres** de las variables, jamás sus valores.
- No hagas `git push` sin mi confirmación explícita en este chat, y solo después de que pasen las comprobaciones de la sección 2.
- Si encuentras una llave o cadena de conexión en el código o en el historial de git, detente y avísame. Habrá que rotar esa llave.
- No cambies lógica de negocio, esquema de base de datos ni estilos. Este handoff solo prepara el despliegue y agrega protección de acceso.

---

## 1. Diagnóstico previo (sin modificar nada)

Dime:
1. Rama actual, remotos (`git remote -v`), si hay cambios sin commit y si la rama local está al día con GitHub.
2. Si el repositorio de GitHub es **privado** (`gh repo view --json visibility`, si `gh` está disponible; si no, dímelo y lo reviso yo).
3. Contenido de `.gitignore`.
4. Versión de Next.js, gestor de paquetes y la sección `scripts` de `package.json`.
5. Si Prisma genera el cliente durante el build (`prisma generate` en `build` o en `postinstall`).
6. Los **nombres** de todas las variables de entorno que lee el código (`process.env.X`), sin valores.
7. Si ya existe protección de acceso (`middleware.ts` o `proxy.ts` con `APP_USUARIO` y `APP_CLAVE`).
8. El valor de `maxDuration` en cada ruta que llama a la IA.

Detente y espera mi respuesta solo si encuentras algo inesperado: secretos en el código o el historial, archivos `.env*` en el repositorio, o un repositorio público. Si no, continúa.

## 2. Limpieza y comprobaciones

1. **`.gitignore`** debe contener al menos `.env`, `.env*.local`, `node_modules` y `.next`. Si hay archivos `.env*` rastreados, sácalos del índice con `git rm --cached` (sin borrarlos del disco) y avísame: esas llaves ya podrían estar en GitHub.
2. **Busca secretos** en el código y en el historial. Deben salir vacíos:
   ```
   git grep -n "sk-or-" ; git grep -n "pcsk_" ; git grep -n "postgresql://" ; git grep -n "sk-ant-"
   git log -p --all -S"sk-or-" --oneline
   git log -p --all -S"postgresql://" --oneline
   ```
3. **`.env.example`** en la raíz, con todos los nombres de variables que lee el código, sin valores, y un comentario por variable. Debe incluir al menos los que existan de esta lista: `DATABASE_URL`, `OPENROUTER_API_KEYS`, `AI_MODELS`, `AI_PRECIOS`, `AI_TOPE_TOKENS_DIA`, `AI_PLAZO_TOTAL_MS`, `AI_TIMEOUT_INTENTO_MS`, `AI_TIMEOUT_INTENTO_FREE_MS`, `AI_MAX_TOKENS_ESTRUCTURA`, `AI_MAX_TOKENS_CAPA`, las variables de Pinecone, `APP_USUARIO` y `APP_CLAVE`.
4. **Build:** si Prisma no se genera solo, deja `"build": "prisma generate && next build"` (o un `postinstall` con `prisma generate`).
5. **Duración de funciones:** confirma que las rutas que llaman a la IA tengan `export const maxDuration = 150`. Si no lo tienen, agrégalo; no toques nada más de esas rutas.
6. **`DESPLIEGUE.md`** breve, en español: variables necesarias (solo nombres), cómo aplicar el esquema con `prisma db push` contra la base de producción, que fluid compute debe estar activo en Vercel, y que `/api/ia/prueba` y `/diagnostico-ia` no funcionan en producción por diseño.
7. Ejecuta `npm run lint` y `npm run build`. Si fallan por algo previo a este cambio, repórtalo y no lo arregles sin preguntar.

## 3. Protección de acceso a toda la app

Si no existe ya, agrega autenticación básica global:

- Variables: `APP_USUARIO` y `APP_CLAVE`.
- Protege **todas** las páginas y **todas** las rutas de `/api`, sin excepciones.
- **Si las variables no están definidas en producción (`NODE_ENV === "production"`), bloquea todo** con 503 y el mensaje "Acceso no configurado". En desarrollo, sin variables, deja pasar.
- Comparación en tiempo constante; nunca registres la clave en logs.
- Respuesta 401 con `WWW-Authenticate: Basic realm="Plataforma de guiones"` si faltan o fallan las credenciales.
- Usa el mecanismo de la versión de Next.js instalada. En Next 16 el antiguo `middleware.ts` se llama `proxy.ts`; confírmalo en la documentación incluida en `node_modules/next` y **no** crees ambos.
- Excluye solo los recursos estáticos (`_next/static`, `_next/image`, `favicon.ico`).
- Pruebas: sin credenciales → 401; incorrectas → 401; correctas → pasa; producción sin variables → 503.

## 4. Commit y push

1. Crea una rama `despliegue` desde la rama principal.
2. Revisa `git status`: no deben aparecer `.env*`, `.next` ni `node_modules`. Muéstrame la lista de archivos que entran.
3. Commit con el mensaje: `Preparación para despliegue: protección de acceso, .env.example y DESPLIEGUE.md`.
4. **Espera mi confirmación** y entonces haz `git push -u origin despliegue`. Yo la uniré a la rama principal (o dime los pasos para hacerlo).

## 5. Entregable

Al terminar, dame un resumen corto con:
- Archivos cambiados o creados.
- Resultado de lint, build y pruebas.
- Confirmación de que no hay secretos en el código ni en el historial, y de que el repositorio es privado.
- La lista exacta de variables que debo cargar en Vercel (solo nombres).
- Lo que requiere mi acción manual (sección siguiente).

## Lo que hago yo después (no Claude Code)

1. **Neon:** crear una rama o proyecto de producción y aplicar el esquema una vez, con su cadena solo en esa terminal:
   `DATABASE_URL="cadena-de-produccion" npx prisma db push` (en PowerShell: `$env:DATABASE_URL="..."; npx prisma db push`).
2. **Vercel:** Add New → Project → importar el repositorio. Si no aparece, autorizar a Vercel el acceso al repositorio privado.
3. **Variables de entorno**, antes de pulsar Deploy: todas las de la lista del entregable, con valores de producción. `APP_USUARIO` y `APP_CLAVE` con una clave fuerte.
4. **Deploy**, y luego en Settings → Functions comprobar que fluid compute esté activo (para que valgan los 2 minutos).
5. **Probar:** abrir la URL en una ventana privada (debe pedir usuario y clave), crear un curso y una lección de prueba y generar una estructura. Si algo falla, revisar Vercel → Logs.
6. Cada cambio futuro: `git push` a la rama principal y Vercel redespliega solo. Si cambia el esquema de Prisma, repetir el paso 1 **antes** del push.
