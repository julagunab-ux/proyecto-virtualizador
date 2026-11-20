# HANDOFF — Dejar el proyecto listo para GitHub y Vercel

Para aplicar con Claude Code sobre el proyecto real.

**Reglas de seguridad (no negociables)**
- Nunca leas, imprimas, copies ni subas el contenido de `.env`, `.env.local` ni de ninguna llave de API. Puedes listar los **nombres** de las variables, jamás sus valores.
- No hagas `git push` ni crees el repositorio remoto sin mi confirmación explícita en este chat, y solo después de que pasen las comprobaciones de la sección 2.
- Si encuentras una llave o cadena de conexión escrita en el código o en el historial de git, detente y avísame antes de continuar. Habrá que rotar esa llave.
- No cambies lógica de negocio, esquema de base de datos ni estilos. Este handoff solo prepara el despliegue y agrega protección de acceso.

---

## 1. Diagnóstico previo (sin modificar nada)

Dime:
1. Si ya es un repositorio git (`git status`), qué ramas y qué remotos hay, y si hay commits previos.
2. Contenido actual de `.gitignore`.
3. Versión de Next.js y de Tailwind, gestor de paquetes (npm, pnpm o yarn) y la sección `scripts` de `package.json`.
4. Si Prisma genera el cliente durante el build (`prisma generate` en `build` o en `postinstall`).
5. La lista de **nombres** de variables de entorno que lee el código (`process.env.X`), sin valores.
6. Qué rutas existen bajo `app/` y bajo `app/api/`.
7. Si existe carpeta `prisma/migrations` (se espera que no, y que se use `prisma db push`).

Espera mi visto bueno solo si encuentras algo inesperado (secretos en el código, un remoto distinto, una carpeta `.env` versionada). Si no, continúa con la sección 2.

## 2. Limpieza y comprobaciones antes del primer commit

1. **`.gitignore`**: asegúrate de que contiene, como mínimo:
   ```
   .env
   .env*.local
   node_modules
   .next
   ```
   Si ya hay archivos `.env*` rastreados por git, sácalos del índice con `git rm --cached` (sin borrarlos del disco) y avísame, porque esas llaves podrían estar ya en el historial.
2. **Busca secretos** en el código y en el historial (si lo hay). Los siguientes comandos deben salir vacíos:
   ```
   git grep -n "sk-or-" ; git grep -n "pcsk_" ; git grep -n "postgresql://" ; git grep -n "sk-ant-"
   git log -p --all -S"sk-or-" --oneline
   ```
   Si algo aparece, detente (ver reglas).
3. **`.env.example`**: créalo en la raíz con **todos** los nombres de variables que lee el código (sección 1, punto 5) y sin valores ni valores de ejemplo reales. Agrega una línea de comentario por variable explicando para qué sirve. Incluye `APP_USUARIO` y `APP_CLAVE` (sección 3).
4. **Script de build**: si Prisma no se genera solo, deja `"build": "prisma generate && next build"` (o un `postinstall` con `prisma generate`), manteniendo los demás scripts.
5. **README de despliegue** (`DESPLIEGUE.md`, breve, en español): variables necesarias (solo nombres), cómo aplicar el esquema con `prisma db push` contra la base de producción, y el aviso de que `/api/ia/prueba` y `/diagnostico-ia` no están disponibles en producción por diseño.
6. **Comprobación de build**: ejecuta `npm run lint` y `npm run build` (o el equivalente del gestor). Deben pasar. Si fallan por algo previo a este cambio, repórtalo y no lo arregles sin preguntar.

## 3. Protección de acceso a toda la app

Hoy, una vez desplegada, cualquiera con la URL podría usar la IA (y gastar saldo) y ver el contenido. Agrega una autenticación básica global:

- Variables: `APP_USUARIO` y `APP_CLAVE`.
- Protege **todas** las páginas y **todas** las rutas de `/api`, sin excepciones (incluidas las de generación, indexación, borrado y exportación).
- **Si las variables no están definidas en producción (`NODE_ENV === "production"`), bloquea todo** con una respuesta 503 y un mensaje claro ("Acceso no configurado"). En desarrollo, si no están definidas, deja pasar para no estorbar.
- Comparación de credenciales en tiempo constante, sin registrar nunca la clave en logs.
- Respuesta 401 con `WWW-Authenticate: Basic realm="Plataforma de guiones"` cuando falten o fallen las credenciales.
- Usa el mecanismo que corresponda a la versión de Next.js instalada. En Next 16 el antiguo `middleware.ts` se llama `proxy.ts`; confirma en el código y la documentación incluida en `node_modules/next` cuál aplica y **no** crees ambos.
- Excluye únicamente los recursos estáticos de Next (`_next/static`, `_next/image`, `favicon.ico`).
- Agrega pruebas con el framework existente: sin credenciales → 401; credenciales incorrectas → 401; correctas → pasa; producción sin variables → 503.

## 4. Primer commit (local)

1. `git add` solo de lo necesario (revisa `git status` antes: no deben aparecer `.env*`, `.next` ni `node_modules`).
2. Muéstrame la lista de archivos que entrarán al commit.
3. Haz el commit con el mensaje: `Plataforma de guiones: preparación para despliegue`.

Si el repositorio ya tenía commits, crea una rama `despliegue` en vez de commitear sobre `main`, y dime cómo quedó.

## 5. Repositorio remoto (solo tras mi confirmación)

Cuando yo lo confirme en el chat:
1. Si `gh` está instalado y con sesión iniciada: `gh repo create virtualizacion-produccion --private --source=. --push`.
2. Si no, dame las dos líneas (`git remote add origin ...` y `git push -u origin main`) y espera a que yo cree el repositorio vacío y privado en GitHub.
3. El repositorio **debe ser privado**. Verifícalo después con `gh repo view --json visibility` si `gh` está disponible.

## 6. Entregable de este handoff

Al terminar, dame un resumen corto con:
- Qué archivos cambiaste o creaste.
- Resultado de lint, build y pruebas.
- Confirmación de que no hay secretos en el código ni en el historial.
- La lista de variables que debo cargar en Vercel (solo nombres).
- Lo que **no** hiciste y requiere mi acción manual: crear la rama o proyecto de producción en Neon, aplicar `prisma db push` contra esa base, importar el repositorio en Vercel y cargar las variables allí.

## Cómo verificar (lo hago yo después)

1. En GitHub, el repositorio aparece como Private y no contiene archivos `.env`.
2. En Vercel, el despliegue termina sin errores y la URL pide usuario y clave antes de mostrar nada.
3. Con la clave correcta, creo un curso y una lección de prueba y genero una propuesta de estructura.
4. Probar una ruta de la API sin credenciales (por ejemplo desde el navegador en una ventana privada) devuelve 401.
