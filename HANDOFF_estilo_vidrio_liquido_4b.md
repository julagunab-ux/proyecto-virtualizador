# HANDOFF — Rediseño visual de toda la plataforma (estilo 4b "Vidrio líquido")

Para aplicar con Claude Code. **Este documento reemplaza a `HANDOFF_estilo_neobrutalista.md`.** Si ese handoff aún no se aplicó, no lo apliques. Si ya se aplicó total o parcialmente, migra los tokens y componentes a este estilo siguiendo la sección 0.

**Solo cambia la apariencia: no modifiques lógica, rutas API, esquema de base de datos ni textos funcionales.** No toques `.env` ni `.env.local`. Aplica antes `HANDOFF_observabilidad_ia.md`, o si ya está aplicado, incluye `TrazaIA` en la migración.

Los entregables de Word y Excel (APA, Times New Roman 12, negro, sin color) **no cambian**: este estilo es solo para la interfaz web.

Referencia visual: la propuesta **4b · Vidrio líquido** del lienzo "7 estilos para la plataforma de guiones".

## 0. Diagnóstico previo (sin modificar nada)

1. Revisa la versión de Tailwind (`package.json`) y dónde están los estilos globales (`app/globals.css`). Con Tailwind 4 los tokens van en `@theme`; con Tailwind 3, en `tailwind.config`.
2. Lista todas las páginas bajo `app/` y los componentes bajo `components/`, indicando cuáles tienen colores, bordes o sombras escritos a mano.
3. Comprueba si ya existe un sistema de estilo anterior (por ejemplo tokens del estilo neobrutalista o `components/ui/`). Si existe, dime qué se reutiliza y qué se reemplaza.
4. Confirma que `next/font/google` está disponible y que las fuentes **Inter Tight** e **Instrument Serif** se pueden cargar con él.

## 1. Identidad del estilo

Interfaz **oscura** sobre una aurora de color suave, con paneles de vidrio translúcido, bordes finos, brillo en el borde superior y esquinas grandes. Los acentos de color son suaves y se reservan para el estado (éxito, error, aviso).

### Tokens (variables CSS en `app/globals.css`)

```css
:root {
  color-scheme: dark;

  /* Base y aurora */
  --fondo-base: #0A0B16;
  --aurora-violeta: rgba(124, 92, 255, 0.55);
  --aurora-cian: rgba(34, 211, 238, 0.32);
  --aurora-rosa: rgba(244, 114, 182, 0.30);

  /* Texto */
  --texto: #F4F5FA;
  --texto-suave: rgba(244, 245, 250, 0.74);
  --texto-sobre-claro: #14152A;

  /* Vidrio */
  --vidrio: rgba(255, 255, 255, 0.06);
  --vidrio-fuerte: rgba(255, 255, 255, 0.10);
  --vidrio-solido: rgba(24, 26, 52, 0.92);   /* respaldo sin blur */
  --borde: rgba(255, 255, 255, 0.12);
  --borde-fuerte: rgba(255, 255, 255, 0.30);
  --brillo-superior: inset 0 1px 0 rgba(255, 255, 255, 0.22);
  --sombra-card: var(--brillo-superior), 0 24px 60px rgba(0, 0, 0, 0.35);
  --blur: 24px;

  /* Estados (texto y símbolo) */
  --exito: #7DF0B4;
  --error: #FFB4A6;
  --error-punto: #FF8E7A;
  --aviso: #FFD98A;
  --info: #8FD3FF;

  /* Formas */
  --radio-card: 26px;
  --radio-campo: 14px;
  --radio-pildora: 999px;
}

body {
  background:
    radial-gradient(60% 50% at 12% 6%, var(--aurora-violeta), transparent 70%),
    radial-gradient(50% 45% at 94% 18%, var(--aurora-cian), transparent 70%),
    radial-gradient(55% 50% at 68% 104%, var(--aurora-rosa), transparent 70%),
    var(--fondo-base);
  background-attachment: fixed;
  color: var(--texto);
}
```

Si el proyecto usa Tailwind, expón estos valores en el tema (por ejemplo `bg-vidrio`, `border-borde`, `shadow-card`, `rounded-card`) para no repetir valores sueltos.

### Tipografía

- **Inter Tight** (400, 500, 600, 700) para todo el texto, cargada con `next/font/google` en `app/layout.tsx`.
- **Instrument Serif** cursiva (400) **solo** para resaltar una frase corta dentro del título de una pantalla (como "orden de venta" en el ejemplo). Máximo una frase por título; nunca en cuerpo, formularios ni mensajes.
- Títulos de pantalla 30–32 px, peso 500, `letter-spacing: -0.01em`. Cuerpo 14–15 px. Mínimo 13 px.

## 2. Reglas de forma y superficie

| Elemento | Regla |
|---|---|
| Tarjeta / panel | `background: var(--vidrio)`, `border: 1px solid var(--borde)`, `border-radius: var(--radio-card)`, `box-shadow: var(--sombra-card)`, `backdrop-filter: blur(var(--blur))` |
| Campos (input, textarea, select) | Fondo `rgba(255,255,255,0.05)`, borde `1px solid var(--borde)`, radio `var(--radio-campo)`, texto `var(--texto)` |
| Botón primario | Píldora, fondo `linear-gradient(180deg, rgba(255,255,255,0.95), rgba(235,236,248,0.88))`, texto `var(--texto-sobre-claro)`, peso 600 |
| Botón secundario | Radio de campo, fondo `var(--vidrio-fuerte)`, borde `var(--borde-fuerte)`, texto `var(--texto)` |
| Botón de peligro | Como el secundario pero con texto `var(--error)` y borde `rgba(255,142,122,0.5)` |
| Texto secundario | `var(--texto-suave)` |
| Separadores | Línea de 1 px con `var(--borde)` |

No uses colores sólidos saturados como fondo de bloques grandes: el color vive en la aurora y en los estados.

## 3. Estados e interacción

- **Hover:** el fondo del vidrio sube a `var(--vidrio-fuerte)` y el borde a `var(--borde-fuerte)`. Sin desplazamientos bruscos; si hay movimiento, `translateY(-1px)`.
- **Foco visible (obligatorio):** anillo doble: `outline: 2px solid #FFFFFF; outline-offset: 2px;` más `box-shadow: 0 0 0 5px rgba(139,123,255,0.6)`. Nunca quites el foco sin un reemplazo equivalente.
- **Deshabilitado:** fondo `var(--vidrio)`, texto `var(--texto-suave)`, borde `var(--borde)`, sin sombra y `cursor: not-allowed`. Junto a un botón bloqueado se muestra siempre la razón en texto (con ✕ o ✓ según el caso).
- **Transiciones:** 150 ms en `background`, `border-color`, `transform` y `box-shadow`. Con `prefers-reduced-motion: reduce`, sin transiciones.
- **Error de campo:** borde `var(--error-punto)`, mensaje debajo en `var(--error)` precedido de ✕, asociado con `aria-describedby`.
- **Nunca solo por color:** conserva siempre ✓, ✕ o texto de estado. Los símbolos usan `var(--exito)` y `var(--error)`.

## 4. Componentes base (en `components/ui/`)

Crea o refactoriza estas piezas una sola vez y reutilízalas en toda la app:

1. `Boton` — variantes `primario`, `secundario`, `peligro`; props `disabled` y `cargando`. Siempre `<button>` real.
2. `Campo` — `label` + control, con ayuda y error asociados.
3. `Tarjeta` — la superficie de vidrio (sección 2). Es el único componente que usa `backdrop-filter`.
4. `Chip` — píldora de estado (`Lista`, `Procesando`, `Revisada`, `Borrador`, `Falta`), con punto de color y texto.
5. `Pasos` — el asistente de cuatro pasos como **píldora segmentada**: contenedor de vidrio con radio de píldora; el paso activo es una píldora clara con texto oscuro y `aria-current="step"`; los demás, texto `var(--texto-suave)`.
6. `Aviso` — franjas de vidrio con punto o símbolo de color según el estado (`role="status"` o `role="alert"`).
7. `AnilloProgreso` — círculo con `conic-gradient` que muestra "n/total" (se usa en requisitos, por ejemplo 4/5). El número va siempre dentro del anillo como texto.
8. `Tabla` — fondo más sólido (`rgba(18,19,42,0.85)`) y **sin** `backdrop-filter` por fila; encabezado en `var(--vidrio-fuerte)`; líneas de 1 px; en pantallas estrechas, contenedor con `overflow-x: auto`.
9. `Modal` — tarjeta de vidrio con capa oscura detrás (`rgba(5,6,16,0.7)`), foco atrapado, Escape para cerrar.

`TrazaIA` se reescribe como **línea de tiempo vertical** dentro de una `Tarjeta`: un punto por intento, rojo (`--error-punto`) para el fallido y verde brillante (`--exito`, con halo) para el que respondió, conectados por una línea de 2 px; cada intento con modelo, llave, tiempo y motivo en lenguaje claro.

## 5. Orden de migración (una pantalla por vez, probando cada una)

1. `app/layout.tsx` y `app/globals.css`: fuentes, tokens, fondo con aurora y foco global.
2. Componentes `ui/` anteriores.
3. Navegación y estructura general (cabecera, menú, migas de pan).
4. Lista de cursos y página del curso (cuestionario de inicio, lecciones).
5. Fuentes e `IndexarFuente`.
6. Especificaciones y preparación de la lección (la pantalla de la propuesta 4b: pasos, formulario, anillo de requisitos y línea de tiempo de la IA).
7. `GenerarLeccion` y la revisión de capas (contenido generado, citas, alertas, botón Regenerar).
8. Panel de costos, `PanelRespaldo` y `/diagnostico-ia`.

En cada pantalla, reemplaza colores y bordes escritos a mano por los componentes o tokens. No dejes valores sueltos.

## 6. Accesibilidad, rendimiento y compatibilidad (criterios de aceptación)

- **Contraste:** 4,5:1 como mínimo en todo texto. `var(--texto)` y `var(--texto-suave)` sobre la aurora y sobre `Tarjeta` deben cumplirlo; compruébalo en las zonas donde la aurora es más clara (esquina superior izquierda). Si algún punto no llega, aumenta la opacidad del vidrio de esa tarjeta.
- **Respaldo sin desenfoque:** envuelve el `backdrop-filter` en `@supports (backdrop-filter: blur(1px))`; en navegadores sin soporte, `Tarjeta` usa `background: var(--vidrio-solido)`. Haz lo mismo con `@media (prefers-reduced-transparency: reduce)`.
- **Modo de alto contraste** (`forced-colors: active`): los bordes de tarjetas, campos y botones deben mantenerse visibles (usa `border: 1px solid CanvasText`).
- **Rendimiento:** usa `backdrop-filter` solo en `Tarjeta`, `Modal` y la píldora de `Pasos`; máximo 3 o 4 superficies con desenfoque visibles a la vez. En listas largas y filas de tabla, no. En pantallas de menos de 640 px, baja `--blur` a 12px.
- **Teclado y semántica:** todos los botones y enlaces son elementos reales (`<button>`, `<a href>`), nunca `div` con `onClick`. Objetivo táctil de al menos 44 px. El foco se ve en cada control (verifica con Tab).
- **Responsive:** a 390 px de ancho no hay desplazamiento horizontal de la página; los pasos envuelven o se apilan; las columnas pasan a una; las tablas anchas se desplazan dentro de su caja.
- **Enlaces dentro de párrafos:** subrayado de 1,5 px, para no depender del color.
- **Sin modo claro por ahora:** `color-scheme: dark` fijo. No agregues interruptor de tema.

## 7. Qué NO hacer

- No cambies textos, rutas, nombres de campos ni comportamiento.
- No agregues librerías de componentes ni de animación.
- No uses imágenes para la aurora: solo gradientes CSS.
- No apliques `backdrop-filter` a elementos que se repiten muchas veces.
- No uses Instrument Serif fuera de la frase destacada de un título.
- No dejes dos sistemas de estilo mezclados: al final, busca y elimina los tokens, clases y colores del sistema anterior que ya no se usen.

## 8. Cómo verificar

1. `npm run build` sin errores y `npm run lint` limpio.
2. Recorre cada pantalla en 1280 px y en 390 px, con teclado (Tab, Enter, Escape) y con `prefers-reduced-motion` y `prefers-reduced-transparency` activados.
3. Busca en el código colores hexadecimales o `rgba` fuera de `globals.css` y del tema: no debe quedar ninguno suelto.
4. Confirma que las pruebas existentes siguen pasando, porque solo cambió la apariencia.
5. Pasa una prueba de contraste (Lighthouse o axe) sobre la pantalla de especificaciones y la de generación, y revisa a ojo la esquina superior izquierda, donde la aurora es más clara.
6. Prueba en un navegador sin soporte de `backdrop-filter` (o desactívalo en las herramientas de desarrollo): todo debe seguir legible con el fondo sólido.
