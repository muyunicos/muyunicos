# Etiquetas escolares v2 — plan de implementación

Estado: listo para implementar. Decisiones de alcance cerradas con el usuario: fase 1 solo con combinaciones existentes, sin eliminar ni tocar el comportamiento de la v1. No implementar cambios de precio/producto en esta fase.

## 0. Decisiones cerradas

- v2 = **capa de interfaz guiada sobre la v1**. La v1 sigue siendo motor, vista detallada, fallback y origen de `MU.state`, precios, `mu_custom_data`, carrito y pedido.
- Aplica solo a **Formato: Impresas**, en fichas de categorías `18/19`, usuarios no restringidos. PDF/digitales no cambia.
- Catálogo de 150+ modelos: el diseño/temática ya viene elegido por la ficha; la v2 no pregunta por diseño.
- **Un pedido = un nombre** (un niño). No hay multiplicador "2 chicos"; para otro hijo se agrega otro kit con otro nombre.
- Packs por ámbito con **etiquetas terminadas como líneas visibles** ("Tapers, vasos y lonchera — 12u vinilo"), nunca planchas/extras internos.
- Solo combinaciones existentes en v1: vinilo en Surtidas y Cuadernos; papel en Lápices; transfer/tela en Ropa. No crear variantes ni ítems nuevos.
- Presets **editables**: checkbox por línea, cantidad por pasos de plancha, material donde exista, corte y materias en opciones de línea.
- v1 detallada ("Elegir yo" / "Ver y ajustar") conserva Personalizar + Super Pack.

## 1. Producto real y contrato interno

Datos confirmados en `inc/addon-etiquetas.php` y en la ficha en vivo `muyunicos.com/retro-gamer-etiquetas-personalizadas/` (31/12/2026). Precio publicado de la ficha: rango **$3.000–$4.500** (variantes PDF/Impresas; confirmar base de Impresas). Los precios del config son incrementales contra `precio_minimo_ref = 1000`.

| Línea v2 (id) | Item v1 | Unidades por plancha | Materiales v2 disponibles | Extras admitidos | Presentación al cliente |
|---|---|---:|---|---|---|
| `cuadernos` | `plancha_cuadernos` | 12 | papel / vinilo | corte, vinilo, materias | Etiquetas 6,5×3,5 cm con espacio para datos; usos: cuadernos, carpetas, tapers, vasos, lonchera |
| `surtidas` | `plancha_surtidas` | 40 | papel / vinilo | corte, vinilo | 40u mix: 5 de 5×3, 14 de 5×2, 9 de 5×1, 12 mini de 5×0,4 |
| `lapices` | `plancha_lapices` | 30 (60 mitades) | papel | corte | 30 u. de 3,5×3 cm; nombre doble para ambas caras |
| `ropa_premium` | `plancha_ropa_oscura` | 5 | transfer premium | — | 5u 44×18 mm, base blanca, algodón claro u oscuro, más resistente |
| `ropa_clara` | `plancha_ropa_clara` | 5 | transfer clara | — | 5u 44×18 mm, base transparente, algodón claro |
| `tela` | `plancha_tela_sintetica` | 5 | tela sintética | — | 5u 48×19 mm, mochila/campera/cartuchera, coser o pegar |

Reglas:
- **Una línea = una clave de ítem**. No se pueden activar dos líneas con la misma clave (el material se elige por radio, no agregando otra línea).
- Corte: +$500/u y vinilo +$1.000/u por plancha. En presets el corte queda activo por defecto ("listas para pegar"); destildable en "Opciones". Vinilo: Filmilo resistente a agua **fría**, roces y lavados; no prometer lavavajillas/agua caliente.
- Materias: solo en `cuadernos`, +$1.000 fijo; requiere texto no vacío; si el texto se vacía, no se envía el extra activo.
- Promo 2x1.5 por par de planchas del mismo ítem. Ej.: `ropa_premium` qty 2 (10u) paga la segunda al 50%.
- El detalle visible de carrito/pedido (`display_lines`) generado por v1 **no se cambia** en fase 1 (sigue mostrando nombres internos; cambio de Core fuera de alcance).

## 2. Presets por ámbito (datos iniciales configurables)

Cantidades internas en planchas; mostrar al cliente `planchas × unidades` (ej. `qty 2` de ropa = 10 etiquetas).

### Jardín
| Estado | Línea | Material | Cantidad default | Rango guía (etiquetas) | Interno |
|---|---|---|---:|---|---|
| [x] | Tapers, vasos y lonchera | vinilo | 1 plancha = 12u | 12–24 | `cuadernos` + corte(all) + vinilo(all) |
| [x] | Ropa clara y oscura | premium | 2 planchas = 10u | 10–25 (paso 5) | `ropa_premium` qty 2 |
| [ ] | Lápices y crayones | papel | 0 | 0–30 | `lapices` + corte(all) |
| [ ] | Surtidas para útiles y mochila | papel o vinilo | 0 | 0–40 | `surtidas` + corte(all) [+vinilo] |
| [ ] | Mochila y campera | tela | 0 | 0–5 | `tela` |
| [ ] | Ropa clara | clara | 0 | 0–10 (paso 5) | `ropa_clara` |

### Primaria
| Estado | Línea | Material | Cantidad default | Rango guía | Interno |
|---|---|---|---:|---|---|
| [x] | Cuadernos y carpetas (materias opt.) | papel | 1 plancha = 12u | 6–12 | `cuadernos` + corte(all) [+vinilo] [+materias] |
| [x] | Lápices, crayones y fibras | papel | 1 plancha = 30u | 30–60 | `lapices` + corte(all) |
| [x] | Surtidas para útiles y botella | vinilo | 1 plancha = 40u | 40–80 | `surtidas` + corte(all) + vinilo(all) |
| [ ] | Ropa | premium | 0 | 0–20 (paso 5) | `ropa_premium` (min 1 plancha) |
| [ ] | Mochila y campera | tela | 0 | 0–5 | `tela` |

### Secundaria
| Estado | Línea | Material | Cantidad default | Rango guía | Interno |
|---|---|---|---:|---|---|
| [x] | Cuadernos y carpetas (materias opt.) | papel | 1 plancha = 12u | 12–24 | `cuadernos` + corte(all) [+vinilo] [+materias] |
| [x] | Surtidas para lápices, lapiceras y botella | vinilo | 1 plancha = 40u | 40–80 | `surtidas` + corte(all) + vinilo(all) |
| [ ] | Lápices, crayones y fibras | papel | 0 | 0–30 | `lapices` + corte(all) |
| [ ] | Ropa | premium | 0 | 0–10 (paso 5) | `ropa_premium` (min 1 plancha) |

- Cantidades mínimas: en Jardín, `ropa_premium` arranca y no baja de 2 planchas (10u) para respetar el ejemplo del dueño; en primaria/secundaria, min 1 plancha cuando se activa. Resto de líneas min 1 plancha. Sin máximo duro; los rangos son solo hints.
- "Sumar más etiquetas": las líneas no marcadas se muestran como opcionales con sugerencia suave (ej. "La mayoría de las familias de jardín también etiqueta la mochila y los útiles"). No auto-marcar opcionales.
- "Elegir yo": acción que muestra la v1 con estado vacío; ahí están Personalizar y Super Pack.

Validación de rangos con fuentes: Kuppani (25-40 por niño, 15-20 reposición; México), Pepahart (jardín ropa 30-50 + objetos 20-40; primaria ropa 20-40 + útiles 50-100; +30% reserva), ContactMyParent (guardería 35-45 ropa; primaria 25-30; +10%), Stikets (se quedan cortos con 24u de ropa; un nombre por pack), Requetechulis (kit jardín 88u: 6 grandes + 42 medianas + 16 + 24 mini), Rayo en papel, Megaprint (40-60 mini lápices; 10-20 termoadhesivas ropa; 5-10 vinilo lonchera/botella), kits argentinos comparados (ForBenso 88u $13.500; SiMi 59u $15.900; RotulArte 188u $24.650; etc.). No hay estándar argentino oficial: estos rangos son observaciones a validar con ventas propias y listas locales.

## 3. UX de cara al cliente

1. **Nombre arriba + preview**: en fichas con v2 activa, mover `mu_nombre_agregar_campo` de prioridad 15 a 5. Mantener su input `#nombre_personalizado`, botones Aa/AA, validación y estilos. La v2 agrega debajo un preview de etiqueta con el nombre en vivo (placeholder "Tu nombre"; escapar HTML; máx. 25) y la nota: "Este nombre va en todas las etiquetas del pedido. Si necesitás para otro hijo, agregá otro kit con su nombre."
2. **Etapa**: 4 tarjetas (`Jardín`, `Primaria`, `Secundaria`, `Elegir yo`). Copys de tarjeta con objeto concreto ("mochila, vasitos, lonchera, ropa" / "cuadernos, lápices, cartuchera"). Al tocar, se renderiza el checklist del preset debajo; no hay multipantalla.
3. **Checklist editable**: cada línea muestra checkbox, título, unidades visibles + medida, material, usos, stepper −/+ en pasos de plancha y, si existe, desplegable "Opciones" (material en `cuadernos`/`surtidas`; "Ya cortadas y listas para pegar" en `cuadernos`/`surtidas`/`lapices`; "Imprimir materias" + textarea en `cuadernos`). Línea activa muestra "listas para pegar" solo si corte está activo; si no, "para cortar en casa".
4. **Más opciones**: debajo del checklist, líneas opcionales no marcadas. En primaria/secundaria, "Materias" también puede sugerirse como sub-opción de cuadernos.
5. **Total y ahorro**: total persistente/sticky (en móvil al pie) tomado de `#mu-final-price` de v1 tras `MU.calculate()`. Mostrar ahorro 2x1.5 calculado (ej. "10 etiquetas de ropa: 2da plancha al 50% → ahorrás $X") y aviso cuando se completa un par. No inventar precios por línea; si se muestra aporte, calcularlo por diferencia de total real.
6. **Acciones**: CTA "Agregar este kit al carrito" (sigue usando el botón nativo de Woo, que v1 habilita/deshabilita). Secundario "Ver y ajustar" → oculta panel v2 y muestra contenedores v1 con el estado cargado; inyecta un botón "Volver al asistente". En v1 detallada se puede cambiar a Super Pack o extras; "Volver al asistente" resincroniza líneas desde `MU.state` solo si `mode === 'personalizar'` y los extras son representables; si no (Super Pack, "Elegir Cant." u otras combinaciones), mantener vista v1 con aviso y ofrecer "Reiniciar kit y volver al asistente".
7. **Estados**: sin etapa → sin total y CTA deshabilitado (lo maneja v1). Sin variación elegida → aviso y tarjetas deshabilitadas. `digitales` → oculta v2 y deja flujo actual (nombre obligatorio, agregar habilitado). Cambiar impresas↔digitales preserva estado vía v1; al volver, resincronizar vista v2. Restringido: no renderiza v2. Categoría 62: nombre queda en p15 sin cambios.
8. **Móvil/a11y**: una columna, botones ≥44px, texto ≥16px, controles nativos (`button`, `checkbox`, `radio`, `fieldset`), foco visible, `aria-live` en total, sin `div onclick`, sin librerías nuevas.
9. **Textos**: voseo argentino; usar "jardín", "primaria", "secundaria", "tapers", "vasos", "lonchera", "mochila", "materias", "ropa"; corregir errores de copy conocidos ("lapices", "capetas", "9 chicas" duplicada) en los textos de v2 sin tocar la ficha v1 en fase 1.

## 4. Implementación

### Archivos
- Nuevo `inc/addon-etiquetas-v2.php`: flag, definición de líneas/etapas, render del panel (hook `woocommerce_before_add_to_cart_button` p12), enqueue condicional, reubicación del hook del nombre, localización de `MU_V2_Config`.
- Nuevo `js/addon-etiquetas-v2.js`: `window.MUV2`; preview; tarjetas; checklist; adapter; sincronización con formato/variación; parche de submit; botón de retorno desde v1.
- Nuevo `css/product-builder-v2.css`: todo scopeado bajo `.mu-v2` / `body.mu-v2-ready`; ocultar contenedores v1 solo con `.mu-v2-ready`; responsive; sticky total.
- `functions.php`: `mu_load_module( 'addon-etiquetas-v2' );` después de `addon-etiquetas` (línea 412).
- `tests/etiquetas-v2.test.js` (Node, sin DOM real o con harness mínimo tipo `tests/galeria.test.js`); opcional `tests/etiquetas-v2.browser.js` con patrón Playwright existente.

### Guards, enqueue y flag
- Helpers WP: option `mu_etiquetas_v2_modo` (`off` default / `ids` / `all`), option `mu_etiquetas_v2_ids` (array), filtro `mu_etiquetas_v2_activo`. Función `mu_etiquetas_v2_activa( $product_id )` con guardas: `is_a( $product, 'WC_Product' )`, `has_term( [19,18], 'product_cat', $product_id )`, `! muyu_is_restricted_user()` (si existe; replicar guard de v1), flag activo para ese ID.
- Enqueue: `wp_enqueue_scripts` p30 (v1 encola `mu-addon-etiquetas` en p25). Si v2 activa: `wp_enqueue_script( 'mu-addon-etiquetas-v2', js, [ 'mu-addon-etiquetas' ], $ver, true )`; `wp_enqueue_style( 'mu-product-builder-v2', css, [ 'mu-product-builder' ], $ver )`; localizar `MU_V2_Config` en el script v2. Reutilizar `MU_Config` y `muEtiquetasData` de v1; **no duplicar precios/ítems/extras**.
- Render panel p12 solo si guards + flag. Si v2 no está activa, no encola nada.
- Mover nombre: en `wp`/render (cuando la v2 está activa para la ficha) `remove_action( 'woocommerce_before_add_to_cart_button', 'mu_nombre_agregar_campo', 15 )` y `add_action(..., 'mu_nombre_agregar_campo', 5 )`. No editar `addon-nombre.php`.
- Al cambiar la opción del flag, purgar caché con el patrón LiteSpeed ya usado en `inc/hero-banners.php` (`litespeed_purge_url` por IDs o purge all). Probar como visitante deslogueado.
- No modificar `inc/addon-etiquetas.php`, `js/addon-etiquetas.js`, `inc/products-core.php`, `inc/addon-nombre.php`.

### `MU_V2_Config` (estructura propuesta)
```php
[
  'etapas' => [
    'jardin' => [
      'label' => 'Para el jardín',
      'lineas' => [
        'cuadernos' => [ 'titulo' => 'Tapers, vasos y lonchera', 'material' => 'vinilo', 'activa' => true, 'qty' => 1, 'min' => 1, 'hint' => [12, 24] ],
        'ropa_premium' => [ 'titulo' => 'Ropa clara y oscura', 'material' => null, 'activa' => true, 'qty' => 2, 'min' => 2, 'hint' => [10, 25] ],
        'lapices' => [ 'activa' => false, ... ], 'surtidas' => [...], 'tela' => [...], 'ropa_clara' => [...],
      ],
    ],
    'primaria' => [...], 'secundaria' => [...],
  ],
  'lineas' => [
    'cuadernos' => [
      'item' => 'plancha_cuadernos', 'unidades' => 12,
      'materiales' => [ 'papel' => [], 'vinilo' => [ 'vinilo' ] ],
      'corte_default' => true, 'materias' => true,
      'medida' => '6,5 × 3,5 cm', 'uso' => 'Cuadernos, carpetas, tapers, vasos, lonchera',
      'titulo_default' => 'Cuadernos y carpetas',
    ],
    // surtidas, lapices, ropa_premium, ropa_clara, tela...
  ],
]
```
- `qty` en planchas; `hint` en etiquetas visibles.
- El material cambia extras: `vinilo` activa extra `vinilo`; `papel` lo quita.
- `corte_default` true en adhesivas; si el cliente lo destilda, no se envía extra `corte`.
- `materias` solo en `cuadernos`.

### Adapter con v1 (camino crítico)
- Construir snapshot:
```js
{
  mode: 'personalizar',
  items: {
    [itemKey]: {
      qty: planchas,
      extras: {
        corte:   { active: true, mode: 'all', qty: planchas, isText: false, textValue: '' },
        vinilo:  { active: true/false, mode: 'all', qty: planchas, isText: false, textValue: '' },
        materias:{ active: true, mode: 'all', qty: planchas, isText: true, textValue: texto }
      }
    }
  },
  packQty: 0, packRopa: {}
}
```
- Aplicar: si hay ítems/extras previos que salen del set, `MU.resetStateGlobal()`; luego `MU.restoreState(snapshot)`; luego `MU.calculate()`. Verificado: `restoreState` setea `state`, actualiza UI de ítems/checks/radios/labels y deja `#mu_data_input`, `#mu-final-price` y `#mu-selection-summary` listos con `calculate()`. No tocar checkboxes ocultos a mano.
- Leer total/ahorro desde `#mu-final-price` y de la misma fórmula para el 2x1.5; no reemplazar `total_calculated` ni `display_lines`.
- En submit, patch del input oculto: parsear `mu_data_input`, agregar `raw_data.source = 'v2'`, `raw_data.preset = etapa`, reescribir; Core ignora las claves extra. Opcional: guardar `_mu_builder_preset` propio en order item meta con `woocommerce_checkout_create_order_line_item` (no obligatorio en fase 1).
- Mostrar/ocultar con v1: después de `MU.init`, envolver `MU.toggleBuilder` (llamar original y luego sincronizar visibilidad del panel v2), escuchar `found_variation`/`hide_variation`. Añadir `mu-v2-ready` al body solo cuando la init v2 terminó; la v2 nace oculta y la v1 visible para mejora progresiva. Si `window.MU` no existe, abortar.
- `restoreState` en v1 también maneja `stashedState` de formato; al volver a impresas, la v2 debe resincronizar su vista desde `MU.state` o presets si el estado quedó vacío.
- "Ver y ajustar": quitar `mu-v2-ready` (v1 visible) y ocultar panel v2; inyectar "Volver al asistente". Al volver, intentar mapear `MU.state` a líneas (solo mode personalizar y extras `all`/fijos representables); si no, ofrecer reiniciar kit.

## 5. Tareas ordenadas

1. Crear `inc/addon-etiquetas-v2.php` con flag, guards, líneas/etapas, render p12, enqueue condicional, localización y reubicación del nombre; cargar el módulo en `functions.php` tras `addon-etiquetas`; `php -l`.
2. Crear `js/addon-etiquetas-v2.js` con init posterior a v1, preview de nombre, tarjetas/etapa, checklist, opciones de línea, stepper, total/ahorro y adapter (`resetStateGlobal` → `restoreState` → `calculate`).
3. Crear `css/product-builder-v2.css` scopeado, móvil primero, sticky total, `mu-v2-ready` para ocultar v1; no tocar `product-builder.css`.
4. Implementar estados de formato/variación, "Ver y ajustar"/"Volver al asistente", patch de submit y purga de caché en cambio de flag.
5. Escribir `tests/etiquetas-v2.test.js`: mapeo de cada línea a snapshot, cálculo de unidades visibles, paridad de total/ahorro contra la fórmula v1 para presets y cantidades, materias vacías, JSON de submit, preview saneado.
6. QA manual y browser de escenarios de la sección 6; corregir y dejar el flag en `off` hasta el canary.
7. Canary de producción según fase de rollout (sección 7).

## 6. Validación

- [ ] `php -l` de PHP nuevo/tocado; `node --check` de `js/addon-etiquetas-v2.js`; `node tests/etiquetas-v2.test.js` en verde.
- [ ] Etapa Jardín: default = `cuadernos` vinilo 12u + `ropa_premium` 10u; internamente `plancha_cuadernos` qty1 corte+vinilo y `plancha_ropa_oscura` qty2; total y "Detalle" del carrito correctos; 2x1.5 visible en ropa.
- [ ] Cada línea: marcar/desmarcar; cambiar cantidad por paso; cambiar material papel↔vinilo en cuadernos/surtidas; destildar corte; verificar total contra v1 con el mismo estado.
- [ ] Materias: no se cobra con texto vacío; con texto aparece en Detalle; saltos de línea/acentos; vaciar cambia a inactiva.
- [ ] Lápices 30u = 60 mitades; Surtidas 40u muestra mix de medidas; Tela 5u; Ropa clara 5u.
- [ ] "Ver y ajustar" conserva estado; se puede elegir Super Pack en v1; "Volver al asistente" resincroniza o avisa correctamente.
- [ ] Variable: sin variación no hay v2; `digitales` oculta v2 y permite agregar; `impresas` la muestra; alternar formato preserva estado; restringido no renderiza v2; cat 62 no cambia.
- [ ] Fallo JS v2: v1 visible y comprable; `mu_data_input` intacto; consola sin errores.
- [ ] Nombre con acentos/ñ, 1 carácter (falla) y `<script>` (preview escapa).
- [ ] Flag `off`: comportamiento y HTML actuales; flag `ids`: solo esos productos; cambio de flag purga y se ve como visitante deslogueado.
- [ ] Móvil 360-430 px: sin scroll horizontal, steppers cómodos, total sticky no tapa CTA; navegación por teclado.

## 7. Rollout y rollback

- Fase 0: flag `off`, tests y QA local; nada público.
- Fase 1: canary por ID (o preview admin/logueado); gate: paridad de precio exacta, add-to-cart, carrito, pedido, nombre, digital/restringido.
- Fase 2: canary público en subconjunto de fichas; gate: estabilidad y monitoreo de pedidos/errores.
- Fase 3: habilitar todas las fichas antes del pico de compras (febrero, inicio de clases 1/3/2027). Congelar cambios durante el pico.
- Rollback: `mu_etiquetas_v2_modo = off` + purga. No hay migración de datos ni de pedidos; v1 sigue intacta.
- Medición: baseline de Woo (pedidos, ticket, unidades, extras/ropa) y GA4/GTM si existe; el tema no trae analítica. Si se busca lift con rigor y hay tráfico, A/B en cliente con cookie y `raw_data.variant`; no en la primera exposición.

## 8. Riesgos y fuera de alcance

- No duplicar precios/extras/ítems: `MU_Config` de v1 es la única fuente. No crear ítems ni combos nuevos.
- No tocar Core, cart/checkout, `addon-nombre.php` ni `display_lines`; el carrito seguirá mostrando nombres internos de plancha en fase 1.
- El precio sigue confiando en el cliente (heredado de v1); v2 no agrava ni resuelve eso.
- No prometer plazos de producción/entrega ni durabilidad no verificada; vinilo solo agua fría.
- No romper `pa_formato`, variaciones ni usuarios restringidos; no mostrar v2 en PDF.
- No ocultar v1 sin que JS v2 esté inicializado (clase `mu-v2-ready`); sin JS, v1 operativa.
- Insumos no bloqueantes para ajustar datos: precio base real de Impresas, ventas propias, plazos de producción, si se envía boceto, umbrales de envío. Los defaults de la sección 2 se pueden ajustar sin cambiar la arquitectura.

## Anexo — Brief para investigación online profunda (copiar y pegar)

```
Contexto: Muy Únicos (Mar del Plata, Argentina), WooCommerce, 150+ modelos de etiquetas escolares; cada modelo es un producto con diseño/temática propio. Cada ficha pide formato "Archivo Digital (PDF)" o "Impresas"; investigar SOLO Impresas (se vende en Argentina; rango visto $3.000-$4.500). Cada pedido lleva UN solo nombre (un niño); para dos hijos se arma otro kit.

Productos actuales (ocultos al cliente):
- Surtidas 40u (5 de 5x3cm, 14 de 5x2, 9 de 5x1, 12 mini de 5x0.4); extras corte +$500/u y vinilo +$1.000/u (Filmilo, agua fría, roces y lavados).
- Lápices 30u 3.5x3cm con nombre doble (60 mitades); extra corte. No hay vinilo para lápices.
- Cuadernos 12u 6.5x3.5cm con espacio para datos; recomendadas para vasos, táper, cuadernos y carpetas; extras corte, vinilo y materias impresas +$1.000 fijo (texto).
- Ropa: Transfer Clara 5u 44x18mm (algodón claro, base transparente); PREMIUM clara y oscura 5u 44x18mm (algodón claro u oscuro, más resistente); Tela Sintética 5u 48x19mm (mochila/campera/cartuchera, coser o pegar).
- Super Pack: 40 surtidas vinilo + 30 lápices cortadas, listo. Promo: 2da plancha del mismo ítem al 50%.

La v2 será una capa de UI sobre el sistema actual (sin cambiar productos/precios): packs por ámbito (jardín, primaria, secundaria) con líneas visibles del tipo "Tapers, vasos y lonchera — 12u vinilo", editables en cantidad/material/corte/materias.

Investigá con fuentes y fecha (prioridad Argentina; si no hay, LatAm/Europa marcado como referencia):
1. Cantidades mínimas, recomendadas y máximas por niño y año para jardín, primaria y secundaria: ropa; tapers/vasos/lonchera/botella; cuadernos/carpetas; lápices/colores/fibras; surtidas; mochila/campera. Buscar listas escolares argentinas, guías docentes y tiendas locales.
2. Tamaños que espera el mercado argentino para cada uso; evaluar si 6.5x3.5 cm sirve para tapers/vasos y si faltan tamaños.
3. Materiales y promesas reales (papel, vinilo agua fría, transfer clara, premium, tela); qué conviene por objeto y qué afirmaciones son verificables.
4. Competencia argentina (8-12 tiendas): packs por etapa/material, cantidades, tamaños, precios vigentes, promos, plazos/urgentes, envíos, aprobación de diseño, personalización.
5. Comportamiento de padres: cuándo compran, qué los frena, cómo influyen hermanos/listas, qué temen (quedarse cortos, nombre equivocado, despegue), qué información piden.
6. Copy en voseo argentino para guiar la decisión sin promesas falsas.

Entregar: tabla por etapa/tipo con mínimo-recomendado-máximo, tamaño, material, fuente y confianza; 3-5 packs propuestos con cantidades y mapeo a los productos actuales (señalar huecos); tabla de competidores/precios por etiqueta; 10 objeciones con respuesta UI/copy; 10 ideas de copy; riesgos a validar con Woo. No inventar estándares: distinguir fuente oficial, estimación de tercero e inferencia.
```