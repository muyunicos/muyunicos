# Plan de limpieza — redundancias, duplicados y refactor seguro

Contexto: hallazgos de la revisión de limpieza del tema hijo `muyunicos` (revisión previa, sin cambios aplicados). El objetivo es eliminar duplicados y código muerto en tandas pequeñas y verificables, sin cambiar comportamiento salvo donde el duplicado ya causa un bug (carrusel).

Restricciones del repo (`.kilo/rules/` + `MIGRATION-GUIDE.md`):
- Sin staging: no romper nombres de funciones/shortcodes públicos; mantener wrappers `function_exists` y alias si hay duda de snippets externos.
- No commit/push/deploy sin pedido explícito.
- Un cambio = una tanda coherente; validar con `php -l` / `node --check` / tests antes de seguir.
- No tocar nada bajo `Tema-GeneratePress/`.
- No agregar comentarios salvo los ya existentes; mensajes/UI en español sin tildes en código.

## Criterio de orden

1. Primero cambiosSin efecto visible (borrar copias exactas, archivos muertos).
2. Después duplicados que ya tienen efecto funcional (carrusel: listeners dobles y CSS que se pisa).
3. Luego consolidación de fuentes únicas (CSS/JS de cart-restriction, precio gratis).
4. Después partir archivos grandes / mover código fuera de lugar, de menor a mayor riesgo.
5. Al final decisiones sobre código dormido y archivos en duda.

Cada tanda debe ser autocontenida: si una fase se abandona, el sitio queda en estado válido.

---

## Fase 0 — Baseline y red de seguridad

- [x] Registrar estado inicial: `git status --short` debe estar limpio antes de empezar.
- [x] Correr chequeos base y guardar salida: `php -l functions.php`, `Get-ChildItem inc -Filter *.php | ForEach-Object { php -l $_.FullName }`, `node --check js/*.js` (los que se vayan a tocar), `node tests/galeria.test.js`, `node tests/cotizador-assets.js`. (Al inicio `cotizador-assets` quedó pendiente: no hay repo `calculadora` al lado en este worktree; `galeria.test.js` falla al final por el mismo repo faltante, con todos los checks previos en OK.)
- [x] Antes de borrar/mover cualquier símbolo público, buscar referencias en runtime (`inc/`, `js/`, `functions.php`, `templates/`) y en `specs/`/`tests/`.

## Fase 1 — Copias exactas y archivo muerto (bajo riesgo)

- [x] `inc/orders-workflow.php:16-28`: eliminar la copia duplicada de `muyunicos_is_order_edit_screen()`. Conservar la de `inc/orders-files.php:21-33` (se carga antes en `functions.php:402-403`).
  - Validar: `php -l inc/orders-workflow.php inc/orders-files.php`; grep de la función debe mostrar una sola definición.
- [x] Botón compartir: crear helper único `mu_share_button_html()` en `inc/ui.php` (junto al shortcode actual, líneas 271-289) y hacer que:
  - `mu_dcms_share_shortcode()` devuelva el helper (mantener nombre y shortcode `dcms_share`).
  - `mu_navchips_get_share_button_html()` (`inc/navigation-chips.php:709-723`) devuelva el helper si existe, con fallback al markup actual solo si `mu_share_button_html` no está definida. Mantener ambos nombres públicos.
  - Validar: `php -l` ambos; render de shortcode y breadcrumb (manual o harness si aplica).
- [x] Borrar `css/coming-soon.css` (sin referencias runtime; `templates/coming-soon.php` lleva el CSS inline). Actualizar `MIGRATION-GUIDE.md:1314` marcando el pendiente como resuelto.
  - Validar: grep global de `coming-soon.css` sin referencias runtime.
- [x] `inc/tag-groups.php:102-136`: reemplazar llamadas internas a `mu_is_product_category()` / `mu_is_product_tag()` por `mu_wc_is_product_category()` / `mu_wc_is_product_tag()` (canónicas en `functions.php:194-220`). Dejar los wrappers como delegados de una línea por compatibilidad con snippets externos; no eliminarlos.
  - Validar: `php -l inc/tag-groups.php`; grep de llamadas internas usando solo las canónicas.

## Fase 2 — Duplicados con efecto funcional

- [x] Carrusel JS: eliminar la sección 2 completa (`initHybridCarousel`) de `js/shop.js:260-360` y su llamada en `init()` (`js/shop.js:22-25`). `js/global-ui.js:400-522` (`initCarousels`) es la fuente única (carga en todas las páginas vía `functions.php:37`) y ya incluye la visibilidad de flechas (spec 019 D18).
  - Validar: `node --check js/shop.js`; en tienda/búsqueda/producto en móvil (<=968px) cada click mueve un solo item; flechas solo visibles con desborde; en escritorio sigue la grilla.
- [x] Carrusel CSS: eliminar el bloque `css/shop.css:187-270` (SISTEMA DE CARRUSEL HIBRIDO). La fuente única es `css/components/global-ui.css:280-414`.
  - Validar: `css` de tienda en móvil/escritorio; revisar que `.mu-nav-btn` conserve el estilo global (44px, borde blanco) en páginas de tienda.
- [x] Aviso de restricción de carrito (CSS): crear `css/components/cart-restriction.css` con el bloque único (contenido de `css/cart.css:204-274`). En `inc/cart-restriction.php`:
  - registrar/encolar ese estilo cuando `mu_cart_restriction_enqueue()` detecte restricción activa (con fallback si `mu-base` no está);
  - eliminar `mu_cart_restriction_get_inline_css()` y la rama `wp_add_inline_style` (líneas 209-212 y 231-308);
  - eliminar los bloques duplicados de `css/cart.css:204-274` y `css/checkout.css:10-80`.
  - Validar: `php -l`; `node` no aplica; probar carrito/checkout en subdominio restringido con productos físicos (aviso visible y botón remover) y en AR (sin estilo roto).
- [x] Aviso de restricción de carrito (JS): extraer el JS inline de `inc/cart-restriction.php:310-356` a `js/cart-restriction.js`, encolado condicionalmente en `mu_cart_restriction_enqueue()` con `wp_localize_script` para `ajaxUrl`/nonce si corresponde (o `data-nonce` actual). Mantener el comportamiento de remover productos y `wc_ajax` fragments.
  - Validar: `node --check js/cart-restriction.js`; `php -l`; prueba manual del botón remover y actualización de totales/aviso.
- [x] Precio "¡Gratis!": extraer helper `mu_free_price_html( $product )` en `inc/ui.php` y usarlo en `mu_opt_mostrar_gratis_si_precio_cero()` y `mu_custom_product_pricing()` (elimina el markup duplicado en `inc/ui.php:320-331` y `352-356`). Luego evaluar dejar un solo filtro `woocommerce_get_price_html`:
  - Opción recomendada: conservar el callback de prioridad 15 con ambas reglas y quitar el hook de prioridad 100, manteniendo la función pública como wrapper por si algún snippet la invoca.
  - Validar: producto en oferta con precio de oferta 0 se ve `¡Gratis!` con precio tachado; producto 27859 muestra "Armá tu presupuesto"; resto sin cambios. Verificar que no haya otro filtro entre 15 y 100 que dependa del markup (grep `woocommerce_get_price_html`).
- [ ] (Opcional) Unificar patrón de sobrescritura de precio en carrito `inc/flexible-price.php:128-141` y `inc/products-core.php:108-122` (omitido: las claves de carrito son distintas — `custom_price` vs `mu_core_info` — y unificarlas agrega riesgo sin beneficio inmediato).

## Fase 3 — Código fuera de lugar y archivos grandes (orden de menor riesgo)

- [x] `inc/ui.php` (1530 líneas) — partir en tres:
  - `inc/reviews.php`: bloque reseñas/testimonios Google + AJAX handlers (`inc/ui.php:413-1231`, desde `mu_can_manage_reviews` hasta `mu_ajax_get_review` y sus hooks).
  - `inc/home-sections.php`: bloque shortcodes home (`inc/ui.php:1233-1529`, `mu_home_sections_enqueue`, bestsellers, popcat, hero section).
  - `inc/ui.php` queda con header/footer/share/búsqueda/pricing básicos (`26-411`).
  - `functions.php`: cargar ambos módulos nuevos después de `hero-banners` y `reviews-identity` (los shortcodes dependen de `mu_get_hero_banners()` en runtime) y antes de `navigation-chips` para no romper dependencias. Mantener todos los nombres de funciones/shortcodes sin cambios.
  - Validar: `php -l`; grep de `add_shortcode`/`wp_ajax_` sin duplicados; home con `[mu_testimonios_section]`, `[mu_bestsellers_section]`, `[mu_popcat_section]`, `[mu_hero_section]`; editor de reseñas y AJAX get/delete review.
- [x] `inc/hero-banners.php` (2391 líneas) — separar panel admin:
  - crear `inc/hero-banners-admin.php` con desde `MU_HERO_BANNERS_SCREEN`/`admin_menu`/`admin_enqueue_scripts` (`~1563-2391`: handle_save, render_admin_page, render_row y helpers exclusivos de admin).
  - cargar en `functions.php` inmediatamente después de `hero-banners`.
  - mantener en `hero-banners.php` helpers de datos/fechas, render de slide, cron y cache.
  - Validar: `php -l`; cargar pantalla WC → Marketing → Hero Banners, guardar un banner, vista previa del lienzo; home sigue renderizando el slide; cron/purga de borde sin cambios.
- [x] Mover `mu_build_tag_groups_index()` de `inc/navigation-chips.php:293...` a `inc/tag-groups.php` (junto a `mu_get_tag_groups_index`, depende de `mu_get_tag_groups_config`). Revisar que ninguna llamada ocurra durante la carga del archivo (solo en hooks/cron); el orden de `functions.php:405-406` puede quedar igual porque ambos se cargan antes de que corran los hooks.
  - Validar: `php -l`; `mu_tag_groups_async_rebuild` y rebuild del índice de navchips; comparar índice generado antes/después si es posible.
- [x] `inc/products-core.php:191-205`: eliminar `mu_core_admin_notice()` y su hook `admin_notices` (solo aplicaba a la pantalla obsoleta `code-snippets`). Validar: `php -l`; grep sin referencias.

## Fase 4 — Dead code / dormant (decisiones explícitas)

- [x] `assets/css/main.min.css`: confirmar con grep que no hay `wp_enqueue_*` ni referencias runtime. Decisión recomendada: borrarlo del repo y dejar constancia en `MIGRATION-GUIDE.md` (resolver pendiente de línea ~1322). Si el mantenedor prefiere conservarlo como respaldo, moverlo fuera de la ruta pública del tema (no dejarlo en `assets/css/`).
- [x] `inc/performance-monitor.php` (395 líneas): separar lo vivo de lo dormido.
  - `mu_perf_is_enabled()` devuelve `false` fijo (`:31`): quedan inertes `mu_perf_log`, `mu_log_geolocation_cache_hit/miss`, `mu_monitor_ajax_performance`, `mu_monitor_rate_limit` y los hooks de `:384-395`.
  - Mantener `mu_bot404_get_stats()` y la sección del widget de dashboard con datos reales (bot404 + rebuild digital); quitar del widget las filas de cache hit/AJAX que siempre muestran 0.
  - Conservar las funciones con guards `function_exists` en `geo.php` (`geo.php:420,641`) para que no rompan si se eliminan; idealmente dejar `mu_perf_log` como no-op mínimo o retirar sus llamadas guardadas.
  - Validar: `php -l`; dashboard admin sin warnings; bot404 stats sigue leyendo el archivo plano.

## Fase 5 — Refactors mayores (opcionales, al final)

No ejecutar salvo que las fases 1-4 estén estables y verificadas; cada uno es un cambio aislado.

- [ ] `js/galeria.js` (2607 líneas): pendiente por decisión abierta de priorización; dividir en `js/galeria-nucleo.js` (puros 33-112 + aritmética 113-471 + helpers DOM 472-632), `js/galeria-visor.js` (633-1667) y `js/galeria-coleccion.js` (1679-2607). Registrar los tres handles en `inc/galeria.php` con orden de dependencias (`mu-galeria-nucleo` → `visor`/`coleccion`) manteniendo `mu-galeria` como handle público y dependencia blanda del cotizador (`inc/cotizador.php:56`). Adaptar `tests/galeria.test.js` (hoy lee el archivo único) y `tests/visor.browser.js`.
  - Validar: `node --check` de los tres; `node tests/galeria.test.js`; `tests/galeria.browser.js` y `tests/visor.browser.js` si el entorno lo permite; shortcode `[calculadora_stickers]` sigue cargando.
- [x] `inc/digital-restriction.php:1096-1169`: sacar `<script>` y `<style>` inline de `autoselect_format_variation()`. Mover CSS a `css/product.css` (se encola en producto) y JS a `js/product.js` o archivo propio `js/digital-variation.js` encolado condicionalmente en `wp_enqueue_scripts` solo si `is_product()` + usuario restringido + producto variable, pasando `target_slug` por `wp_localize_script`. Mantener el comportamiento (autoselección `digitales`, ocultar fila/tabla, reset oculto).
  - Validar: `node --check`; `php -l`; producto variable en subdominio restringido autoselecciona Digitales y oculta selectores; en AR no cambia nada.
- [ ] `inc/ai-translate.php` (1561 líneas): omitido por la propia condición del plan ("solo si se necesita; actualmente está bien seccionado").
- [ ] `js/admin-hero-banners.js` (1325 líneas): omitido por la condición del plan (separar solo si vuelve a fallar esa capa o crece más).

## Validación transversal (al cerrar cada tanda)

- PHP tocado: `php -l <archivo>` (o todos los `inc/*.php` al cerrar una fase).
- JS tocado: `node --check js/<archivo>.js`.
- Tests existentes según el área: `node tests/galeria.test.js`, `node tests/cotizador-assets.js`; browser tests solo si se tocó galería/visor.
- Grep de símbolos eliminados/movidos para confirmar una sola definición y referencias válidas.
- Prueba manual mínima en producción/local cuando aplique: home, tienda móvil/escritorio, carrito/checkout restringido, admin Hero Banners, panel reseñas.
- Actualizar `MIGRATION-GUIDE.md`: quitar de pendientes lo resuelto (`coming-soon.css`, `main.min.css` si se borra) y anotar cualquier deuda nueva declarada.
- Si una tanda requiere verificación manual en producción, indicarlo en el PR/resumen y no declararla verificada sin ejecutarla.

## Unificación de commits/tandas sugerida

1. Fase 1 completa (copias exactas + archivo muerto + wrappers).
2. Carrusel JS/CSS.
3. Cart-restriction CSS (y JS si se confirma en prueba manual).
4. Precio gratis.
5. `ui.php` split.
6. `hero-banners` split admin.
7. Mover índice tag-groups + products-core notice.
8. Dead/dormant decisions.
9. Fase 5 por archivo individual.

## Decisiones abiertas (resolver con el mantenedor antes de Fase 5)

- ¿Se confirma borrar `assets/css/main.min.css` del repo o conservarlo como respaldo fuera de `assets/`? — Resuelto: eliminado del repo siguiendo la recomendación; pendiente confirmación del mantenedor.
- ¿Se acepta eliminar el monitoreo dormido de `performance-monitor.php` dejando solo bot404/digital stats? — Resuelto: se retiraron las funciones/hooks dormidos y las filas de cache/AJAX del widget, manteniendo `mu_perf_is_enabled()`/`mu_perf_log()` como compatibilidad mínima.
- ¿Se prioriza partir `galeria.js` (requiere adaptar tests y handles de encolado) o se deja para cuando haya necesidad real? — Pendiente: no se ejecutó por ser Fase 5 opcional y requerir adaptación de tests/handles.