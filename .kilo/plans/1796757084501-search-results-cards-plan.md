# Plan — Resultados de búsqueda: tarjetas de tienda + tarjetas para no-productos

## Objetivo
`?s=...` ya renderiza grid de tienda (productos con precio, badge, promos, botón AJAX)
e infinite scroll reutilizando `js/shop.js` (HTTP 200, 10 `li.product` por página).
Pendiente: mejorar las tarjetas de resultados **no-producto** (páginas y posts del blog),
que hoy se ven planas, con alturas dispares y el "Leer más" duplicado.

## Estado actual (implementado y validado)
- `search.php` (hijo): `<div.woocommerce.mu-search-results><ul.products>` + paginación manual
  `<nav.woocommerce-pagination>` con `paginate_links()` (contrato `a.next`/`a.prev`).
- `content-search.php`: producto = tarjeta inline con clases nativas (`wc_product_class`,
  `.woocommerce-loop-product__title`, `.price`, `.add_to_cart_button.ajax_add_to_cart`);
  no-producto = `<li class="product mu-search-card--post">` con `.inside-article`.
- `css/search.css`: header centrado, oculta `.paging-navigation`, estilos base `.mu-search-card--post`.
- `functions.php`: en `is_search()` encola `shop.css`, `search.css`, `shop.js`, `wc-add-to-cart`, `wc-cart-fragments`.

## Problema (no-productos)
Ejemplos reales: página "Términos y Condiciones" (sin imagen) y post "Cómo editar etiquetas…".
- Sin imagen featured → hueco/desalineación; el post con imagen queda 1:1 pero la página no.
- `the_excerpt()` agrega su propio "Leer más" y el texto es largo/pesado.
- No hay distinción visual entre "Página" y "Artículo".
- Alturas desiguales y jerarquía débil frente a las tarjetas de producto.

## Mejoras propuestas (no-productos)
Estructura uniforme de tarjeta (mismo alto que las de producto):
1. **Media 1:1** (`.mu-search-card__media`):
   - Con featured image → `the_post_thumbnail('woocommerce_thumbnail', ['loading'=>'lazy'])`, `object-fit:cover`.
   - Sin imagen → **placeholder** con fondo suave (`--fondo`) + icono `file` (páginas) o `book` (posts),
     centrado, `aria-hidden="true"` (decorativo). Mantiene el 1:1 y elimina huecos.
2. **Chip de tipo** (`.mu-search-card__type`): "Página" / "Artículo" (o categoría del post),
   fondo `--primario` al 12%, texto `--primario`, `--mu-radius-full`.
3. **Título** (`.entry-title`) clamp 2 líneas.
4. **Extracto** (`.entry-summary`): `wp_trim_words( get_the_excerpt(), 22 )` + clamp 3 líneas,
   **sin** el "Leer más" de `the_excerpt` (usar `get_the_excerpt` y limpiar, o `wp_strip_all_tags`).
5. **Footer CTA** (`.mu-search-card__footer`): "Leer artículo →" (icono `arrow`), `margin-top:auto`
   para alinear al pie; toda la tarjeta clickeable (enlace en media + título + CTA).
6. **Hover**: elevación de sombra + borde `--primario`; transición respeta `prefers-reduced-motion`.
7. **Accesibilidad**: `aria-label` en el CTA; placeholder decorativo oculto a AT.

Se mantiene `li.product` (contrato de `shop.js`): el infinite scroll sigue funcionando sin tocar JS.

## Archivos a editar
### 1) `inc/icons.php`
Agregar icono `'file'` (documento, stroke `currentColor`, 24×24) para el placeholder de páginas.
Los posts sin imagen usan `'book'` existente.

### 2) `content-search.php` (rama no-producto)
Reescribir el `<li class="product mu-search-card--post">` con:
- `.mu-search-card__media` (imagen o placeholder con `mu_get_icon('file'|'book')`).
- `.mu-search-card__body` con `.mu-search-card__type` (según `get_post_type()`), `.entry-title`
  y `.entry-summary` recortado.
- `.mu-search-card__footer` con CTA "Leer artículo" + `mu_get_icon('arrow')`.
- Enlace en media y título; `the_permalink()`.

### 3) `css/search.css`
Reemplazar los estilos actuales de `.mu-search-card--post` por los de la nueva estructura:
- `display:flex; flex-direction:column;` en el `li`.
- `.mu-search-card__media` 1:1, `overflow:hidden`, `img{aspect-ratio:1;object-fit:cover}`.
- `.mu-search-card__placeholder` centrado, fondo `--fondo`, color `--primario`.
- `.mu-search-card__type` chip; `.entry-title` clamp 2; `.entry-summary` clamp 3.
- `.mu-search-card__footer{margin-top:auto}` + CTA.
- Hover (elevación/borde) y `@media (prefers-reduced-motion: reduce)`.

## Decisiones cerradas
- No se toca `js/shop.js` ni el contrato `ul.products > li.product` / `.woocommerce-pagination`.
- No se usan `wc_setup_product_data()`/`wc_reset_post_data()` (causaban fatal en 2ª iteración).
- Precio/botón/paginación se generan manual con clases nativas (Woo los omite fuera de `is_woocommerce()`).
- Placeholder con icono (no texto) para páginas sin imagen.

## Riesgos / mitigación
- `the_excerpt()` inyecta "Leer más": se evita usando `get_the_excerpt()` + recorte propio.
- Icono `file` inexistente: se agrega en `inc/icons.php` (o SVG inline si se prefiere no tocar icons).
- Alturas desiguales: flex + `margin-top:auto` + clamp.
- No romper infinite scroll: se conserva `li.product` y la paginación manual.

## Fuera de alcance
- Cambios en `js/shop.js`, lógica de precios por país/WCPBC, commit/push/deploy.

## Validación
- `php -l content-search.php`, `php -l inc/icons.php`.
- Manual:
  - `/?s=terminos` → tarjeta de Página con placeholder `file`, chip "Página", CTA.
  - `/?s=etiquetas` (o `?s=canva`) → tarjeta de Artículo con imagen, chip "Artículo".
  - `/?s=ojo` → productos con precio/badge/botón + infinite scroll intacto.
  - Grid alineado (mismas alturas), hover, sin "Leer más" duplicado, scroll carga pág. 2/3.