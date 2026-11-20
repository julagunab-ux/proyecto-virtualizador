# HANDOFF — Rediseño visual de toda la plataforma (estilo neobrutalista, propuesta 5)

Para aplicar con Claude Code. **Solo cambia la apariencia: no modifiques lógica, rutas API, esquema de base de datos ni textos funcionales.** No toques `.env` ni `.env.local`. Aplica antes `HANDOFF_observabilidad_ia.md`, o si ya está aplicado, incluye `TrazaIA` en la migración.

Los entregables de Word y Excel (APA, Times New Roman 12, negro, sin color) **no cambian**: este estilo es solo para la interfaz web.

## 0. Antes de empezar (diagnóstico, sin modificar)

1. Revisa qué versión de Tailwind usa el proyecto (`package.json`) y dónde se definen los estilos globales (`app/globals.css`). Si es Tailwind 4, los tokens van en `@theme`; si es 3, en `tailwind.config`.
2. Lista todas las páginas bajo `app/` y todos los componentes bajo `components/`, y dime cuáles tienen colores o clases de borde/sombra escritas a mano. Ese inventario guía el orden de migración.
3. Confirma que `next/font/google` está disponible (se usa para Space Grotesk).

## 1. Identidad del estilo

Bordes gruesos, sombras duras sin desenfoque, colores planos y tipografía geométrica. Referencia visual: la propuesta 5 del lienzo "7 estilos para la plataforma de guiones".

### Tokens (variables CSS en `app/globals.css`)

```css
:root {
  --papel: #FFF4D6;        /* fondo general */
  --blanco: #FFFFFF;       /* superficies de contenido */
  --tinta: #111111;        /* texto, bordes y sombras */
  --tinta-suave: #3D3A33;  /* texto secundario (nunca gris claro) */
  --amarillo: #FFD84D;     /* acento principal / paso actual / aviso */
  --verde: #7CF29C;        /* éxito, listo, acción afirmativa */
  --rojo: #FF8A8A;         /* error, bloqueo, acción destructiva */
  --azul: #6EA8FF;         /* información, paneles de apoyo */
  --borde: 3px;
  --sombra-s: 3px 3px 0 var(--tinta);
  --sombra-m: 4px 4px 0 var(--tinta);
  --sombra-l: 6px 6px 0 var(--tinta);
}
```

Si el proyecto usa Tailwind, expón esos valores como colores y sombras del tema (por ejemplo `bg-papel`, `border-tinta`, `shadow-brut-l`) para no repetir hexadecimales.

### Tipografía

- Fuente: **Space Grotesk** (400, 500, 700) con `next/font/google`, aplicada en `app/layout.tsx` a todo el `body`.
- Títulos: 700. Etiquetas de formulario y botones: 700 en MAYÚSCULAS con `letter-spacing: 0.04em` solo donde son cortas (etiquetas de campo, pasos, chips). **No pongas en mayúsculas** párrafos, mensajes de error largos ni texto de contenido.
- Tamaño mínimo de texto: 13 px; cuerpo 14–15 px.

## 2. Reglas de forma

| Elemento | Regla |
|---|---|
| Bordes | `3px solid var(--tinta)` en tarjetas, campos, botones y chips |
| Esquinas | Rectas (`border-radius: 0`) |
| Sombras | Solo duras: tarjetas grandes `--sombra-l`, botones y fichas `--sombra-m` o `--sombra-s`. Nunca `blur` |
| Fondo de la página | `--papel` |
| Tarjetas de contenido | Fondo `--blanco`; tarjetas de apoyo en `--azul`; avisos en `--amarillo` |
| Texto sobre color | Siempre `--tinta` |

## 3. Estados e interacción

- **Hover** (botones y tarjetas clicables): `transform: translate(-2px, -2px)` y la sombra crece 2 px.
- **Active/presionado:** `transform: translate(3px, 3px)` y `box-shadow: none`.
- **Focus visible (obligatorio):** `outline: 3px solid var(--tinta); outline-offset: 3px;` más un segundo contorno blanco de 2 px por fuera para que se vea sobre cualquier fondo. Nunca quites el outline sin reemplazo.
- **Deshabilitado:** borde `3px dashed`, fondo `#E8E4D6`, texto `--tinta-suave`, sin sombra y `cursor: not-allowed`. Junto a un botón bloqueado se muestra siempre la razón en texto.
- **Transiciones:** 120 ms solo en `transform` y `box-shadow`. Con `prefers-reduced-motion: reduce`, sin transiciones ni desplazamientos.
- **Estados de significado, nunca solo por color:** conserva siempre el símbolo o texto (✓ listo, ✕ falta, "Procesando…"). Los símbolos van dentro de un cuadro de 22 px con borde de 3 px.

## 4. Componentes base (crea o refactoriza en `components/ui/`)

Crea estas piezas una sola vez y reutilízalas en toda la app, en vez de repetir clases:

1. `Boton` — variantes: `primario` (amarillo), `afirmar` (verde), `peligro` (rojo), `neutro` (blanco). Props `disabled`, `cargando`. Siempre `<button>` real.
2. `Campo` — envuelve `label` + `input`/`textarea`/`select` con borde grueso, fondo `--papel`, etiqueta en mayúsculas y mensaje de ayuda o error asociado con `aria-describedby`.
3. `Tarjeta` — variantes `blanca`, `azul`, `amarilla`; sombra `--sombra-l`.
4. `Chip` — para estados (`Lista`, `Procesando`, `Revisada`, `Borrador`, `Falta`), con color y texto.
5. `Pasos` — el asistente de cuatro pasos (Definir, Material, Estructura, Contenido); el paso actual en amarillo con sombra, los demás en blanco; el paso actual lleva `aria-current="step"`.
6. `Aviso` — franjas amarillas (información), verdes (éxito) y rojas (error), con `role="status"` o `role="alert"` según corresponda.
7. `Tabla` — borde grueso exterior, encabezado en `--tinta` con texto `--papel`, filas separadas por línea de 2 px; en pantallas estrechas, contenedor con `overflow-x: auto`.
8. `Modal` y confirmaciones — borde y sombra grandes, fondo `--blanco`, el foco queda atrapado dentro y se cierra con Escape.

`TrazaIA` (observabilidad) se reescribe con `Aviso` verde o rojo, y cada intento se muestra como una fila con cuadro ✓/✕.

## 5. Orden de migración (una pantalla por vez, probando cada una)

1. `app/layout.tsx` y `app/globals.css`: fuente, tokens, fondo y foco global.
2. Componentes `ui/` anteriores.
3. Navegación y estructura general (cabecera, menú, migas de pan).
4. Lista de cursos y página del curso (cuestionario de inicio, lecciones).
5. Fuentes e `IndexarFuente`.
6. Especificaciones y preparación de la lección (pantalla de requisitos, que es la de la propuesta 5).
7. `GenerarLeccion` y la revisión de capas (contenido generado, citas, alertas, botón Regenerar).
8. Panel de costos, `PanelRespaldo` y `/diagnostico-ia`.

En cada pantalla, reemplaza colores y bordes escritos a mano por los componentes o tokens. No dejes hexadecimales sueltos.

## 6. Accesibilidad y responsive (criterios de aceptación)

- Contraste mínimo 4,5:1 en todo texto: `--tinta` sobre `--papel`, blanco, amarillo, verde, rojo y azul cumple. Nunca uses gris claro para texto; el secundario es `--tinta-suave`.
- Todos los botones y enlaces son elementos reales (`<button>`, `<a href>`), nunca `div` con `onClick`. Objetivo táctil de al menos 44 px.
- El foco con teclado se ve en cada control (verifica con Tab en cada pantalla).
- A 390 px de ancho: sin desplazamiento horizontal de la página, los pasos se apilan o envuelven, las columnas pasan a una sola, las tablas anchas se desplazan dentro de su caja.
- Las sombras de 6 px no deben quedar recortadas por contenedores con `overflow: hidden`; deja margen o usa `overflow: visible` donde haga falta.
- Enlaces dentro de párrafos: subrayado de 2 px, para no depender del color.

## 7. Qué NO hacer

- No cambies textos, rutas, nombres de campos ni comportamiento.
- No agregues librerías de componentes ni de animación.
- No uses degradados, desenfoques ni esquinas redondeadas.
- No pongas texto largo en mayúsculas.
- No dejes dos sistemas de estilo mezclados al terminar: al final de la migración, busca y elimina las clases y colores antiguos que ya no se usen.

## 8. Cómo verificar

1. `npm run build` sin errores y `npm run lint` limpio.
2. Recorre cada pantalla en 1280 px y en 390 px, con teclado (Tab, Enter, Escape) y con `prefers-reduced-motion` activado.
3. Busca en el código hexadecimales fuera de `globals.css` y del tema: no debe quedar ninguno suelto.
4. Confirma que las pruebas existentes siguen pasando, porque solo cambió la apariencia.
5. Pasa una prueba de contraste (por ejemplo Lighthouse o axe) sobre la pantalla de especificaciones y la de generación.
