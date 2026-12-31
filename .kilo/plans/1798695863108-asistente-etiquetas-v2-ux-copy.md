# Asistente de etiquetas v2 — mejora de jerarquía visual, estilo y microcopy

## Objetivo

Hacer que el armado del kit se entienda sin leer manual: el cliente llega, escribe el nombre, elige un nivel y revisa un kit ya armado. Cada paso debe tener una sola decisión principal, texto corto en voseo argentino y una jerarquía visual coherente con Muy Únicos (azul `--primario`, amarillo `--secundario`, Fredoka One para títulos, Inter para controles, tarjetas redondeadas).

Principios rectores:

- **3 pasos visibles:** 1) Nombre · 2) Nivel · 3) Kit. El nombre y su vista previa se agrupan en el Paso 1; el panel v2 arranca en el Paso 2.
- **Piso de 16px mantenido:** la jerarquía se logra con fuente display, peso, color, caja (`Paso 1 ·`), espaciado y contenedores, nunca con texto menor a 16px.
- **Menos lectura:** una idea por línea, frases de ≤ 12 palabras, sin abreviaturas ni jerga interna (`opt.`, `2x1.5`, `/u`, `Elegir yo`, `asistente`).
- **Marca Muy Únicos:** reemplazar el acento violeta del builder por los tokens de marca; el violeta sigue perteneciendo a la v1.
- **Sin cambios de precios ni de lógica:** `MU_Config` sigue siendo la única fuente de precios; `addon-etiquetas.php`, `addon-etiquetas.js`, `addon-nombre.php` y `products-core.php` no se tocan.

## Archivos afectados

- `inc/addon-etiquetas-v2.php` — textos, presets y render del panel.
- `js/addon-etiquetas-v2.js` — render DOM, copys dinámicos, mejora v2 del bloque nombre y total/ahorro.
- `css/product-builder-v2.css` — tokens de marca, jerarquía tipográfica, tarjetas, pasos, nombre, móvil.
- `tests/etiquetas-v2.test.js`, `tests/etiquetas-v2-config.php` (fixture) y `tests/etiquetas-v2.browser.js`.

## 1. Sistema de estilo y jerarquía

Definir tokens locales al inicio de `.mu-v2` (y reutilizarlos en `body.mu-v2-ready #mu-nombre-container`):

- `--v2-accent: var(--primario, #2B9FCF)`; `--v2-accent-soft: #eef6fc`; `--v2-accent-border: #d7eaf5`.
- `--v2-highlight: var(--secundario, #FFD77A)`; `--v2-highlight-bg: #fff6da`.
- `--v2-ink: var(--texto, #277292)`; `--v2-muted: var(--texto-light, #6C6F7A)`; `--v2-line: #e3edf3`.
- Radios 12/16px y sombras `var(--mu-shadow-sm)`; bordes activos en azul, nunca en violeta.

Escala jerárquica (todas ≥ 16px):

| Nivel | Uso | Estilo |
|---|---|---|
| Display | Nombre en vista previa, precio total | `var(--mu-font-display)`, 24–28px, 700–800 |
| Título de paso | `Paso 1/2/3 · …` | `var(--mu-font-display)`, 20px, 700, color `--v2-ink` |
| Título de tarjeta | Nombre de línea y etapa | Inter 16px, 700, `--v2-ink` |
| Cuerpo / control | Opciones, etiquetas, botones | Inter 16px, 500–600 |
| Ayuda / meta | Notas, usos, sugerencias | Inter 16px, 400, `--v2-muted` |
| Badge / pill | Precios extra, estado de corte, ahorro | Inter 16px, 700 |

Contenedores:

- **Bloque nombre (Paso 1):** reestilizar `body.mu-v2-ready #mu-nombre-container` como tarjeta blanca (borde 2px `--v2-line`, radio 16px, padding 16px). Quitar el header violeta de `.mu-o-section-header`; el título pasa a Fredoka 20px `--v2-ink`. Input con borde 2px, foco azul; botones `Aa`/`AA` como chips de 44px con `aria-label` (“Primera mayúscula” / “MAYÚSCULAS”).
- **Tarjetas de nivel:** los 3 niveles escolares en `.mu-v2-etapas` (3 columnas desktop, 1 columna < 600px) como tarjetas principales; “A medida” pasa a botón secundario de ancho completo debajo, con borde punteado azul y menor peso visual. Activo: borde azul 2px + fondo `--v2-accent-soft`.
- **Tarjetas de línea:** blancas, radio 16px, padding 16px, borde `--v2-line`; activa con borde azul y fondo `--v2-accent-soft` muy suave. Agrupar cantidad en una franja interna clara: stepper azul 44px + `1 plancha trae 12 etiquetas` + sugerencia en planchas.
- **Total:** tarjeta destacada con borde azul 2px; label 16px bold `--v2-muted`; precio Fredoka 28px azul; ahorro en pill/nota amarilla; en móvil sticky abajo sin tapar el CTA.
- **Botones y foco:** foco visible azul en todo `.mu-v2` y en el retorno; `Ver y ajustar` secundario (outline azul); `Empezar de nuevo` en rojo solo en el retorno; `disabled` con opacidad 0.4.
- **Detalles `<details>`:** summary con chevron `▾` y color azul, 16px 700; cuerpo con fondo `#f7fbfd`, radio 12px.

## 2. Copy aprobada

### Textos generales (`textos` en `mu_etiquetas_v2_get_config()`)

| Clave | Nuevo texto |
|---|---|
| `preview_eyebrow` | `Vista previa` |
| `preview_placeholder` | `Tu nombre` |
| `preview_nota` | `Se imprime igual en todas las etiquetas de este kit. ¿Es para otro hijo? Sumá otro kit.` |
| `paso1_titulo` | `Paso 1 · Escribí el nombre` |
| `paso1_label` | `Nombre y apellido` |
| `paso1_ayuda` | `Se imprime tal cual lo escribís, con acentos y mayúsculas.` |
| `paso2_titulo` | `Paso 2 · Elegí el nivel` |
| `paso3_titulo` | `Paso 3 · Revisá tu kit` |
| `paso3_ayuda` | `Todo lo marcado va en tu kit. Destildá lo que no quieras.` |
| `sin_variacion` | `Primero elegí el formato Impresas.` |
| `sin_etapa` | `Elegí un nivel para armar tu kit.` |
| `sin_lineas` | `Elegí al menos una etiqueta para armar tu kit.` |
| `mas_opciones` | `¿Sumamos más etiquetas?` |
| `elegir_label` | `A medida` |
| `elegir_copy` | `Elegís cada etiqueta a mano.` |
| `corte_label` | `Cortadas y listas para pegar` |
| `corte_ayuda` | `Destildá si las querés cortar vos.` |
| `materias_label` | `Agregar materias` |
| `materias_ayuda` | `Una materia por línea.` |
| `materias_placeholder` | `Ej: Matemática\nLengua` |
| `materias_vacio` | `Escribí al menos una materia.` |
| `vinilo_nota` | `Más resistente al agua y a los roces. Se lava a mano con agua fría; no va en lavavajillas.` |
| `listas_pegar` | `Listas para pegar` |
| `para_cortar` | `Sin cortar` |
| `sugerir_materias` | `Agregar materias a los cuadernos` |
| `ver_ajustar` | `Ver y ajustar` |
| `volver` | `Volver al paso a paso` |
| `reiniciar` | `Empezar de nuevo` |
| `no_representable` | `Estos cambios se editan acá. Para volver al paso a paso, empezá de nuevo.` |
| `cta` | `Agregar este kit al carrito` |
| `total` | `Total del kit` |
| `promo_par` | `2da plancha al 50%` |
| `promo_falta` | `Sumá 1 plancha más y te sale al 50%.` |
| `ahorro` | `Ahorrás %s en este kit` |
| `opciones_material_corte` | `Material y corte` |
| `opciones_material_corte_materias` | `Material, corte y materias` |
| `opciones_corte` | `Cambiar corte` |
| `opciones_materias` | `Agregar materias` |
| `opciones_material` | `Cambiar material` |

### Etapas

| Slug | `label` | `card_copy` | `sugerencia` |
|---|---|---|---|
| `jardin` | `Jardín` | `Mochila, lonchera y ropa` | `Muchas familias también agregan la mochila y los útiles.` |
| `primaria` | `Primaria` | `Cuadernos, lápices y cartuchera` | `Muchas familias también agregan la ropa y la mochila.` |
| `secundaria` | `Secundaria` | `Cuadernos, lapiceras y botella` | `Muchas familias también agregan la ropa y los lápices.` |
| `elegir` | `A medida` | `Elegís cada etiqueta a mano.` | `''` |

Títulos de línea:

- Quitar `(materias opt.)` de `Cuadernos y carpetas` (la materia ya es una opción visible).
- `Surtidas para …` → `Etiquetas surtidas` en todos los presets.
- `Ropa` → `Ropa clara y oscura`; mantener `Lápices y crayones`, `Mochila y campera`, `Tapers, vasos y lonchera`, `Lápices, crayones y fibras`, `Ropa clara`.

Presentaciones y usos (líneas cortas, sin duplicar):

- `cuadernos`: presentación `Etiquetas de 6,5 × 3,5 cm con espacio para datos`; uso `Cuadernos, carpetas, tapers, vasos y lonchera.`
- `surtidas`: presentación `Mix de 4 tamaños (5 × 3 a 5 × 0,4 cm)`; uso `Útiles, mochila, botella y cartuchera.`
- `lapices`: presentación `3,5 × 3 cm · nombre doble para ambas caras`; uso `Lápices, crayones, fibras y lapiceras.`
- `ropa_premium`: presentación `44 × 18 mm · base blanca`; uso `Ropa de algodón clara u oscura.`; `material_fijo` `Transfer premium`.
- `ropa_clara`: presentación `44 × 18 mm · base transparente`; uso `Ropa de algodón clara.`; `material_fijo` `Transfer clara`.
- `tela`: presentación `48 × 19 mm · se cose o se pega`; uso `Mochila, campera o cartuchera.`; `material_fijo` `Tela sintética`.

### Reglas de armado dinámico

- **Vista previa:** mover `[data-mu-v2-preview]` + `.mu-v2-nota` dentro de `#mu-nombre-container .mu-o-section-content` al inicializar v2 (solo si existe el contenedor; si no, dejarlo en el panel). Mantener la referencia `previewNameEl` y la actualización existente. El panel v2 queda solo con el Paso 2.
- **Hint de sugerencia:** `textoHint(presetLine, def)` pasa a expresarse en planchas, no en etiquetas:
  - `hint = [min, max]`, `units = def.unidades || 1`, `minP = max(presetLine.min || 1, ceil(min / units))`, `maxP = max(minP, ceil(max / units))`.
  - `min === 0` → `Sugerido: hasta N plancha(s)`; rango → `Sugerido: X a Y planchas`; iguales → `Sugerido: N plancha(s)`.
  - Ejemplos: jardín cuadernos `[12,24]`/12 → `Sugerido: 1 a 2 planchas`; ropa `[10,25]`/5 con `min:2` → `Sugerido: 2 a 5 planchas`; tela `[0,5]`/5 → `Sugerido: hasta 1 plancha`.
- **Cantidad:** `resumenCantidad(def, qty)` → `1 plancha trae 12 etiquetas` / `2 planchas traen 24 etiquetas`; lápices agrega `· 60 mitades`. Singular/plural correcto.
- **Precios extra:** helper `sufijoPrecioExtra(key)` según `MU_Config.extras_definitions[key].type`: `qty_dependent` → `por plancha`; `fixed_price` → `total`. Badges: `+ $1.000 por plancha`, `+ $1.000 total` (reemplaza `/u` y `fijo`, porque los extras por cantidad se cobran por plancha).
- **Estado de corte:** pill `Listas para pegar` / `Sin cortar`; opción `Cortadas y listas para pegar` + ayuda corta; no repetir explicación larga.
- **Opciones `<details>`:** summary dinámico según la línea: `Material, corte y materias` (cuadernos), `Material y corte` (surtidas), `Cambiar corte` (lápices), `Agregar materias` (si aplica). Mantener la clase `.mu-v2-options-summary` para tests y accesibilidad.
- **Ahorro en total:** eliminar la lista larga por línea (`ahorro-linea` / labels repetidos). Mostrar:
  - una línea destacada `Ahorrás $X en este kit` cuando `tot.ahorro > 0`;
  - una única nudge `Sumá 1 plancha más y te sale al 50%.` cuando alguna línea activa tenga cantidad impar (sin listar cada línea);
  - nunca mostrar `2x1.5`.
- **Materias:** placeholder desde `materias_placeholder`; aviso vacío `Escribí al menos una materia.`; sugerencia `Agregar materias a los cuadernos` con badge `+ $... total`.
- **Botón de retorno:** `Volver al paso a paso`; reset `Empezar de nuevo`; aviso de no representable el texto nuevo de `no_representable`. Mantener `body.mu-v2-detalle` para scope.

## 3. Tareas ordenadas

1. **Config PHP (`inc/addon-etiquetas-v2.php`)**
   - Agregar/actualizar claves de `textos` de la tabla.
   - Actualizar `label`, `card_copy`, `sugerencia` de `etapas`; quitar `(materias opt.)` y renombrar títulos/prestaciones/usos de `lineas`.
   - Crear `etapas` con `elegir` separado en el render: los 3 niveles en `.mu-v2-etapas`; debajo `<button class="mu-v2-etapa mu-v2-etapa--elegir" data-etapa="elegir">` con label/copy. `renderEtapas()`/`bloquearEtapas()` deben seguir encontrando todos los `.mu-v2-etapa`.
   - Render: envolver preview + nota en `.mu-v2-preview-wrap`; agregar `h3.mu-v2-step-title` para Paso 2 (legend visualmente oculto o texto de campo) y Paso 3 dentro de `#mu-v2-body`; agregar `p.mu-v2-step-help` con `paso3_ayuda`. Conservar todos los IDs y data-attributes usados por JS/tests.

2. **JS (`js/addon-etiquetas-v2.js`)**
   - `initNombreV2()`: agregar clase, actualizar título/label/ayuda del bloque nombre, `aria-label` de botones `Aa`/`AA`, y mover `.mu-v2-preview-wrap` al contenido del Paso 1 (fallback si no existe el contenedor).
   - Usar copies de config en lugar de textos hardcodeados (labels de corte/materias, sugerencia, vacío, estado, badges, retorno, no representable).
   - Implementar `textoHint` en planchas, `resumenCantidad` con verbo “trae/traen”, `sufijoPrecioExtra` y badges.
   - Simplificar `refrescarTotal()` al ahorro total + nudge único; quitar loop de `ahorro-linea`/`ahorro-falta`.
   - Render de línea: mantener estructura accesible, actualizar textos de meta (`Para …` en vez de `Usos:`), summary dinámico, radio/checkbox labels y `crearSugerenciaMaterias` con `sugerir_materias`.
   - No usar `innerHTML`; conservar `textContent` y el escape actual.

3. **CSS (`css/product-builder-v2.css`)**
   - Agregar tokens `--v2-*` y reemplazar todo `--mu-builder-accent*` violeta por tokens de marca dentro de `.mu-v2` y `body.mu-v2-ready #mu-nombre-container`.
   - Estilizar Paso 1 (nombre), títulos de paso, etapas (3 principales + A medida secundario), tarjetas de línea, franja de cantidad, badges, `<details>`, total/ahorro, retorno y foco.
   - Mantener scoping actual (`body.mu-v2-detalle` para retorno, `.mu-v2`/`body.mu-v2-ready` para panel y nombre), piso 16px, touch targets ≥44px y sin overflow horizontal a 360/390px.
   - Sticky total en móvil sin tapar CTA; respetar `prefers-reduced-motion`.

4. **Cache-bust de assets v2**
   - Hoy `$ver` usa `MU_CORE_VERSION` fijo (`2.1`). En `mu_etiquetas_v2_enqueue()` usar versión con `filemtime()` de `js/addon-etiquetas-v2.js` / `css/product-builder-v2.css` (con fallback a `MU_CORE_VERSION`) para que LiteSpeed no sirva CSS/JS viejos tras el deploy.

5. **Tests**
   - Actualizar fixture `V2_CONFIG` en `tests/etiquetas-v2.test.js` con los textos nuevos y claves agregadas; actualizar expectativas de `textoHint`, `resumenCantidad`, badges y `card_copy`.
   - Agregar tests puros/estructurales para: `textoHint` en planchas, `sufijoPrecioExtra`, ausencia de `2x1.5`/`/u`/`opt.` en copys de v2, títulos de pasos y preview movido; mantener las invariantes existentes (scoping, piso 16px, sin innerHTML, reset condicional, body states, PHP guards/purga, config PHP vs fixture).
   - Actualizar `tests/etiquetas-v2.browser.js`: preview buscado en documento, etiqueta `A medida`, texto `Sin cortar`, `Primero elegí el formato Impresas.`, badge `por plancha`, hint en planchas, ahorro sin `2x1.5`, títulos de pasos visibles, preview dentro de `#mu-nombre-container`, 360px sin overflow, foco/teclado y fallback v1 con JS v2 bloqueado.

6. **QA manual/navegador**
   - Lab simple y variable (con flag local) + `tests/etiquetas-v2.browser.js`; verificar:
     - nombre → preview → etapa → kit → total/CTA en una pasada;
     - desmarcar/marcar líneas, cambiar material/corte/materias y textos;
     - variaciones Impresas/Digitales/sin formato y preservación de estado;
     - “Ver y ajustar” / “Volver al paso a paso” / “Empezar de nuevo” / Super Pack no representable;
     - 360/390px, jerarquía visual, contraste, foco por teclado, sin errores de consola;
     - fallback v1 intacto si el JS v2 falla.

## Validación

```powershell
php -l inc/addon-etiquetas-v2.php
node --check js/addon-etiquetas-v2.js
node --check tests/etiquetas-v2.browser.js
node tests/etiquetas-v2.test.js
node tests/galeria.test.js
```

Puerta de navegador (con lab y Playwright según README local):
`node tests/etiquetas-v2.browser.js` sobre `/product/etiquetas-escolares-lab/` y `/product/etiquetas-variable-lab/`.

## Fuera de alcance

- Modificar la v1 (`inc/addon-etiquetas.php`, `js/addon-etiquetas.js`), `inc/addon-nombre.php` o `products-core.php`.
- Cambiar precios, promociones, validaciones de carrito o el JSON de submit (`raw_data.source`/`preset`).
- Eliminar la v1 o cambiar la flag de activación.
