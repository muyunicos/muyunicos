# Plan — Resultados de búsqueda con tarjetas de tienda (Grid + Infinite Scroll reutilizado)

## Objetivo
Rediseñar `/?s=...` (Idea 1) para que cada resultado se vea como una tarjeta del catálogo
(`css/shop.css`): imagen 1:1, titulo, precio, badge de oferta, promos, chips de tags y
boton "Agregar al carrito" AJAX, con **infinite scroll reutilizando `js/shop.js` tal cual**.

## Decisiones cerradas
- Layout = grid de la tienda (4/3/2 columnas) reutilizando `.woocommerce ul.products`.
- Precios/promos/badges = los nativos de Woo (`.onsale`, `.price del/ins`, "¡Gratis!"),
  ya cubiertos por `shop.css` y `inc/ui.php` (`mu_custom_product_pricing`, `mu_opt_mostrar_gratis_si_precio_cero`).
- Add to cart = AJAX (mismo flujo que tienda) + actualizacion del badge via `woocommerce_add_to_cart_fragments`.
- Carga de mas resultados = **mismo `initInfiniteScroll()` de `js/shop.js`** (sin reescribir logica).
- Breadcrumb repetido por tarjeta = se elimina (no se llama `generate_before_content` en la tarjeta).

## Contrato que exige `js/shop.js` (no tocar la logica)
`initInfiniteScroll()` (js/shop.js:30) usa:
- `container: 'ul.products'`
- `item: 'li.product'`
- `pagination: '.woocommerce-pagination'`
- `nextLink: '.woocommerce-pagination a.next'`, `prevLink: '.woocommerce-pagination a.prev'`
Hace `fetch(nextLink.href)`, parsea, extrae `ul.products li.product`, los `appendChild`, actualiza
`nextLink` y dispara `post-load`. Si la busqueda emite ese DOM, funciona sin cambios.

## Archivos a crear / editar

### 1) `content-search.php` (NUEVO, raiz del tema hijo)
Render de cada resultado dentro del loop. Para producto:
```php
if ( 'product' === get_post_type() ) {
    wc_setup_product_data( get_post() );
    wc_get_template_part( 'content', 'product' ); // <li class="product ..."> = tarjeta tienda
    wc_reset_post_data();
} else {
    // Resultado no-producto (blog/pagina): tarjeta simple con img + titulo + excerpt
    // <li class="product mu-search-card--post"> ... </li> (sin precio ni carrito)
}
```
`wc_get_template_part('content','product')` ya emite `li.product` con link, imagen,
titulo (`woocommerce-loop-product__title`), `.onsale`, `.price` y `woocommerce_loop_add_to_cart_link`
(pasa por `mu_custom_product_button`). No reimplementar markup de tarjeta.

### 2) `search.php` (NUEVO en raiz del hijo, copia de `Tema-GeneratePress/search.php`)
Envolver el loop y usar paginacion Woo (para que `shop.js` la intercepte):
```php
<div class="woocommerce mu-search-results">
  <ul class="products">
    <?php while ( have_posts() ) : the_post(); generate_do_template_part( 'search' ); endwhile; ?>
  </ul>
  <?php woocommerce_pagination(); /* <nav class="woocommerce-pagination"> ... a.next ... */ ?>
</div>
```
- El `.woocommerce` envolvente es necesario porque `shop.css` scopea el grid bajo `.woocommerce`
  (el `body` de busqueda no tiene esa clase).
- `woocommerce_pagination()` genera `a.next`/`a.prev` preservando `?s=ojo` y `page/N`.
- Mantener el `<header class="page-header"><h1 class="page-title">...` existente (una sola vez).

### 3) `css/search.css` (NUEVO)
Solo ajustes finos; el grueso lo da `shop.css`:
- `h1.page-title` alineado/centrado y `span` (termino) en `--primario`.
- Contador de resultados (opcional) y separacion del grid.
- `.mu-search-card--post` (resultado no-producto) para que no quede desalineado.
- Ajustes responsive minimos si el grid de tienda ya cubre 4/3/2.

### 4) `functions.php` (EDITAR bloque enqueue, ~linea 66)
Agregar:
```php
if ( is_search() && mu_is_woocommerce_active() ) {
    wp_enqueue_style( 'mu-shop', "$uri/css/shop.css", [ 'mu-base' ], $ver );
    wp_enqueue_style( 'mu-search', "$uri/css/search.css", [ 'mu-shop' ], $ver );
    wp_enqueue_script( 'mu-shop-js', "$uri/js/shop.js", [], $ver, true );

    // AJAX add-to-cart + fragmentos (Woo no los encola en is_search)
    wp_enqueue_script( 'wc-add-to-cart' );
    wp_enqueue_script( 'wc-cart-fragments' );
    if ( wp_script_is( 'wc-add-to-cart', 'enqueued' ) && ! wp_script_is( 'wc-add-to-cart-js-extra', 'enqueued' ) ) {
        wp_localize_script( 'wc-add-to-cart', 'wc_add_to_cart_params', [
            'ajax_url'             => WC_AJAX::get_endpoint( 'add_to_cart' ),
            'wc_ajax_url'          => WC_AJAX::get_endpoint( '%%endpoint%%' ),
            'i18n_view_cart'       => __( 'Ver carrito', 'woocommerce' ),
            'cart_url'             => wc_get_cart_url(),
            'is_cart'              => false,
            'cart_redirect_after_add' => get_option( 'woocommerce_cart_redirect_after_add' ),
        ] );
    }
}
```
Notas:
- `is_search()` no cargaba nada de esto; por eso hoy se ve plano.
- Se apoya en que `mu_is_woocommerce_active()` y `WC_AJAX` existen (Woo activo).
- Evitar duplicar `wc_add_to_cart_params` si Woo ya lo imprimio.

## Flujo resultante
1. `/?s=ojo` -> `search.php` hijo -> `<div.woocommerce><ul.products>` con `content-search.php` por item.
2. `shop.css` pinta el grid/tarjetas; `shop.js` (encolado) monta centinela + boton "Cargar mas".
3. Al hacer scroll, `loadNextPage()` trae `page/2/?s=ojo`, extrae `li.product`, los agrega y
   actualiza `nextLink`; al final limpia el centinela.
4. "Agregar al carrito" AJAX actualiza el badge (fragmentos) sin recargar.

## Fallos / riesgos y mitigacion
- `wc_add_to_cart_params` faltante en search -> AJAX no-op: mitigado con `wp_localize_script` propio.
- `content-product` depende de `global $product`: mitigado con `wc_setup_product_data()` + `wc_reset_post_data()`.
- `shop.css` scopeado bajo `.woocommerce`: mitigado con el div envolvente `.woocommerce`.
- Resultados mixtos (blog + productos): el grid mantiene `li.product`; los no-producto usan
  `.mu-search-card--post` sin precio/carrito.
- Rendimiento: `shop.js` ya limita y limpia el observer al terminar.

## Fuera de alcance
- Cambios en `js/shop.js` (se reutiliza sin tocar).
- Logica de precios por pais / WCPBC (ya resuelta en `shop.css` + `inc/ui.php` + `jetpack-search-integration.php`).
- Commit/push/deploy (requiere pedido explicito; el push dispara webhook del tema).

## Validacion
- `php -l content-search.php`, `php -l search.php`, `php -l functions.php`.
- `node --check js/shop.js` (no cambia, pero confirmar).
- Manual en `/?s=ojo`:
  - Grid 4/3/2 columnas; badge/promos/precio visibles.
  - Scroll carga pagina 2 y 3; boton "Cargar mas" y estado final.
  - "Agregar al carrito" actualiza badge sin recargar.
  - En subdominio no-AR no se muestran precios (overlay) y el precio en tarjeta respeta WCPBC.
  - `/?s=<sin resultados>` muestra el `no-results.php` sin romper el grid vacio.