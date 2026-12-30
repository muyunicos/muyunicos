# Plan de continuación — limpieza, robustez de tests y verificación

## Contexto

La primera tanda (plan `1798561738677-limpieza-redundancia-refactor.md`) ejecutó las fases 1–4 y la extracción de `digital-restriction`; el resto de fases 5 quedó fuera por ser opcional. La revisión posterior confirmó que no hay funciones PHP duplicadas ni errores de sintaxis, y detectó pequeños restos de limpieza, documentación desactualizada, tests que abortan por dependencias externas y verificaciones manuales pendientes.

## Alcance

Incluye:
- Quitar restos muertos y duplicaciones menores dejadas por la refactorización.
- Actualizar la documentación de arquitectura de `MIGRATION-GUIDE.md`.
- Hacer tolerantes a entorno los tests/harnesses que hoy dependen de un repo hermano o de stubs faltantes.
- Dejar explícita y ejecutable la verificación manual en producción/lab.

Fuera de alcance en esta iteración (requieren decisión separada o condición cumplida):
- Partir `js/galeria.js` en `galeria-nucleo.js`, `galeria-visor.js` y `galeria-coleccion.js` (decisión abierta de prioridad; requiere adaptar tests y handles de encolado).
- Partir `inc/ai-translate.php`.
- Partir `js/admin-hero-banners.js`.
- Unificar `mu_set_cart_item_price()` entre `flexible-price.php` y `products-core.php` (claves de carrito distintas: `custom_price` vs `mu_core_info`).
- Quitar los guards de `mu_perf_log()` en `geo.php` (hoy son no-op compatibles).

## Tareas ordenadas

### 1. Higiene de código

1. **`inc/flexible-price.php`** — eliminar el bloque muerto de `do_action('mu_rate_limit_triggered', ...)` que quedó sin listeners tras retirar `mu_monitor_rate_limit()`. Conservar el rate-limit y la respuesta de error. Buscar referencias antes/después con grep; si aparece un consumidor externo documentado, dejarlo y anotarlo.
2. **`css/shop.css`** — quitar el bloque duplicado de transición:
   ```css
   form.variations_form .variations,
   form.variations_form tr {
       transition: opacity 0.2s ease-out;
   }
   ```
   Esa regla ya vive en `css/product.css` y las páginas de producto encolan ambos CSS. No tocar `.variations_form .reset_variations` de `product.css`.
3. Revisar que no queden referencias runtime a `mu_cart_restriction_get_inline_*`, `mu_monitor_geolocation_cache`, `mu_monitor_ajax_performance` ni `mu_monitor_rate_limit`.

### 2. Documentación (`MIGRATION-GUIDE.md`)

Actualizar el árbol de módulos y las listas de assets para que reflejen el estado real:

- `performance-monitor.php`: describir solo lo vivo (widget con `mu_bot404_get_stats()` + stats de rebuild digital) y helpers de compatibilidad `mu_perf_is_enabled()`/`mu_perf_log()`.
- Añadir `hero-banners-admin.php` (submenu WC Marketing, enqueue y guardado/editor); ajustar `hero-banners.php` a front/helpers/renderer.
- Añadir `reviews.php` y `home-sections.php`; ajustar `ui.php` a header/footer/share/búsqueda/pricing básicos.
- Ajustar `tag-groups.php` (incluye `mu_build_tag_groups_index()`) y `navigation-chips.php` (ya no contiene ese builder).
- `css/components/`: añadir `cart-restriction.css`.
- Lista de CSS de secciones: quitar `coming-soon` si sigue figurando (el archivo fue eliminado).
- `js/`: añadir `cart-restriction.js` y `digital-variation.js` con una línea de propósito.
- No reescribir `specs/` históricos ni notas de cambios ya resueltos.

### 3. Robustez de tests y harnesses

1. **`tests/galeria.test.js`** — el test llama `lee('../calculadora/src/core/priceEngine.ts')` y `lee('../calculadora/src/core/muGaleria.ts')` alrededor de la línea 660 y aborta si no existe el repo hermano. Aislar el bloque dependiente de `calculadora` con una comprobación de existencia; si faltan esos archivos, imprimir `GALERIA: pendiente (...)` sin abortar y dejar pasar los checks que solo leen `js/galeria.js`, `css/...` y `tests/galeria-demo.html`. En el repo completo con `calculadora` al lado, deben seguir ejecutándose todos los checks como antes.
2. **`specs/013-panel-hero-lienzo/harness/arnes-render-hero.php`** — agregar el mock faltante `attachment_url_to_postid()` (retorno `0`) junto a los demás mocks de WordPress; si al correrlo aparece otro stub faltante, agregarlo hasta que el harness pase. No tocar la lógica de `inc/hero-banners.php`.
3. Revisar que `tests/cotizador-assets.js` siga saliendo con `pendiente` y exit 0 cuando no está `calculadora`.

### 4. Verificación manual (registrar resultado, no declarar antes de correr)

Ejecutar en lab/producción y anotar evidencia en el resumen/PR:

- **Carrusel de tienda**: móvil con más de un item mueve de a 1; flechas solo si hay desborde; escritorio en grilla sin flechas; una sola inicialización (sin listeners duplicados).
- **Restricción de carrito por país**: subdominio restringido con productos físicos en carrito/checkout muestra aviso, el botón quita los físicos vía AJAX y recarga; estilos del aviso se ven en ambos colores (AR y subdominio restringido).
- **Precio “¡Gratis!”**: producto 27859 y producto en oferta con `sale_price = 0` muestran `<del>` + `<ins>¡Gratis!</ins>`; producto con otro precio personalizado no cambia.
- **Home**: shortcodes `[mu_bestsellers_section]`, `[mu_popcat_section]`, `[mu_hero_section]` renderizan; `[mu_testimonios_section]` abre visor/modal y el editor de reseñas guarda; panel de Hero Banners guarda, previsualiza y el cron/borde de fechas sigue purgando.
- **Restricción digital**: en subdominio restringido, producto variable con atributo formato autoselecciona `digitales`, oculta la fila/tabla y el reset; no se ejecuta en AR ni en productos no variables.
- **Widget Performance Monitor**: dashboard admin muestra bot-404 y stats de rebuild digital; no quedan filas de cache/AJAX en cero.
- **SEO/headers básicos** tras dividir módulos: header/footer, share button y búsqueda siguen funcionando.

### 5. Seguimiento opcional (no ejecutar en esta tanda)

Dejar documentado en el plan/PR como deuda aceptada:
- Partir `js/galeria.js` en tres módulos con handles `mu-galeria-nucleo`, `mu-galeria-visor`, `mu-galeria-coleccion` y `mu-galeria` como alias público; requiere actualizar `tests/galeria.test.js`, `tests/galeria-demo.html`, `tests/visor.browser.js` y `inc/galeria.php`. Hacerlo en un cambio/plan separado si el mantenedor lo prioriza.
- Evaluar si `mu_perf_log()` no-op permanece o se retiran sus guards en `geo.php`.

## Validación obligatoria tras implementar

```powershell
php -l functions.php
Get-ChildItem inc -Filter *.php | ForEach-Object { php -l $_.FullName }
node --check js/shop.js
node --check js/cart-restriction.js
node --check js/digital-variation.js
node tests/galeria.test.js
node tests/cotizador-assets.js
php specs/008-banners-pildoras-ia/harness/arnes-banners.php
php specs/009-resenas-sin-duplicados/harness/arnes-resenas.php
php specs/010-fechas-banner-por-pais/harness/arnes-fechas-por-pais.php
php specs/012-vigencia-anual/harness/arnes-anual.php
php specs/013-panel-hero-lienzo/harness/arnes-render-hero.php
node specs/007-tarjetas-reloj-resenas/harness/editor-resenas.js
node specs/007-tarjetas-reloj-resenas/harness/seccion-resenas.js
git diff --check
```

## Criterios de aceptación

- No queda el bloque de `mu_rate_limit_triggered` sin consumidores; no quedan referencias a funciones de monitoreo retiradas.
- La transición de variaciones tiene una sola definición en `product.css`.
- `MIGRATION-GUIDE.md` describe los módulos y assets nuevos sin mencionar `coming-soon.css` como existente.
- En un worktree sin repo `calculadora`, `tests/galeria.test.js` no aborta y reporta explícitamente la parte pendiente; en el repo principal ejecuta todos los checks.
- Todos los harnesses listados arriba terminan en 0 FAIL, incluido el 013.
- `git diff --check` sale limpio.
- La verificación manual queda registrada por separado; no se marca como verificada sin ejecutarla.