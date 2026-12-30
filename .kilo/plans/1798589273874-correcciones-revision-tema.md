# Plan — Correcciones de revisión (búsqueda, auth/One Tap, modal país, reseñas, CSS/cache)

## Objetivo
Corregir todos los hallazgos confirmados de las dos revisiones de `main` (hasta `2fd9c0c`), sin romper los contratos existentes de tienda/búsqueda/reseñas, y dejar el repo listo para validación manual y deploy posterior.

## Nota de alcance y corrección a la revisión anterior
- El `<header class="page-header"><h1 class="page-title">…<span>término</span>` **sí existe**: GeneratePress lo imprime en `generate_do_search_results_title()` enganchado a `generate_before_loop('search')` (`Tema-GeneratePress/inc/structure/archives.php:119-142`), y `search.php:25` dispara ese hook. No agregar otro header duplicado; las reglas `.page-header` de `css/search.css` son correctas.
- `eabfec2` solo modificó planes (`.kilo/plans/*`); no hay implementación de tarjetas no-producto ni del cargador de imágenes. Esos dos planes (`1796757084501-search-results-cards-plan.md` y `1798561915270-cargador-imagenes-soluciones.md`) quedan **fuera de alcance** de este plan.
- Los hallazgos de la revisión anterior siguen abiertos: ningún archivo afectado fue tocado por `2fd9c0c` salvo `ui.php`/`cart-restriction.php`.

## Decisiones de implementación
1. **Búsqueda:** mantener el contrato `ul.products > li.product` y `.woocommerce-pagination a.next/a.prev` para `js/shop.js`; solo traducir etiquetas de paginación y usar el helper nativo de Woo para el botón.
2. **Auth sin nonce en `mu_check_user`:** conservar el endpoint sin nonce (cache-safe) pero dejar de devolver `user_login`; agregar rate-limit básico.
3. **One Tap:** mantener `mu_onetap` como nonce de acción pero obtenerlo fresco por AJAX (patrón análogo a `mu_auth_nonce`), conservando el nonce del HTML como fallback para páginas cacheadas.
4. **Reset de variaciones:** quitar la regla global de `product.css` y scopearla con una clase de `body` que solo agrega el sistema de restricción digital en subdominios restringidos (no usar estilos inline en el hook, que corre antes del enqueue de `mu-product`).
5. **Pausa por foco de reseñas:** por puntero no pausar; por teclado sí. Implementar con marca de modalidad (`pointerdown`/`keydown`), no con `:focus-visible` (compatibilidad y tests DOM).
6. **Cache-bust:** bump de `Version` en `style.css` (los assets de `functions.php` usan `wp_get_theme()->get('Version')`). No cambiar el patrón global a `filemtime` en este plan.
7. No hacer commit/push/deploy; eso lo decide el mantenedor.

## Tareas ordenadas

### Fase 1 — Búsqueda
- [ ] **1.1 Localizar paginación de búsqueda** (archivos: `inc/ui.php`, `search.php`).
  - Agregar en `inc/ui.php` (junto al formulario de búsqueda, con `function_exists`) `mu_search_i18n()` que use `muyu_get_current_language()` y `mu_i18n_pick()` con mapa `es`/`pt`/`en`:
    - `prev`: `← Anterior` / `← Anterior` / `← Previous`
    - `next`: `Siguiente →` / `Próximo →` / `Next →`
    - `pagination`: `Paginación de resultados` / `Paginação de resultados` / `Search results pagination`
  - En `search.php:41-56` reemplazar textos fijos de `paginate_links` (`prev_text`, `next_text`) y `aria-label` por esos valores; escapar el aria-label con `esc_attr()`.
  - No imprimir header nuevo; dejar que GP lo haga por `generate_before_loop`.
- [ ] **1.2 Botón de compra robusto en resultados** (`content-search.php:35-49`).
  - Eliminar la construcción manual de `$mu_add_link`/`$mu_add_class`/`$mu_button` y llamar `woocommerce_template_loop_add_to_cart()` usando el `$product` global ya cargado en línea 22 (con guarda `function_exists` por seguridad).
  - Verificar que se conserva el filtro `woocommerce_loop_add_to_cart_link` (`mu_custom_product_button` en `inc/ui.php:380-407`) y que producto personalizado `27859` sigue mostrando “Cotizar” y enlace a ficha.
  - No tocar `js/shop.js` ni la condición de enqueue de `wc-add-to-cart`/`wc-cart-fragments` (`functions.php:73-83`).

### Fase 2 — Auth y Google One Tap
- [ ] **2.1 Dejar de exponer `user_login` en `mu_check_user_exists`** (`inc/auth-modal.php:233-258`).
  - Respuesta de éxito solo con `exists: true` y `display_name` (mantener `display_name` para el saludo; aceptar el trade-off de que el nombre visible aún confirma existencia).
  - Agregar rate-limit al inicio usando `mu_ajax_rate_limit_check( 'mu_check_user', 60, 60 )` si existe; si excede, `wp_send_json_error(['message' => 'Demasiadas solicitudes...'])`.
  - En `js/modal-auth.js:267` cambiar `state.login = data.user_login || userInput;` por `state.login = userInput;` (el servidor ya resuelve email/usuario en `mu_handle_login` con `mu_auth_find_user`).
- [ ] **2.2 Fix `fetchNonce` que no refresca al reintentar** (`js/modal-auth.js:91-109`).
  - Al resolver `state.noncePromise` con éxito, limpiar la promesa (`state.noncePromise = null`) antes de devolver el nonce; mantener el `catch` actual que también la limpia.
  - Consecuencia esperada: `utils.fetchNonce()` llamado desde los `catch` de login/register/check/reset vuelve a pedir un nonce fresco al endpoint `mu_auth_nonce`.
- [ ] **2.3 Endpoint de nonce fresco para One Tap** (`inc/one-tap.php`).
  - Agregar `mu_onetap_nonce()` que compruebe `mu_is_bot()` (como `mu_auth_nonce_endpoint`) y responda `wp_send_json_success(['nonce' => wp_create_nonce('mu_onetap')])`; engancharlo a `wp_ajax_nopriv_mu_onetap_nonce` y `wp_ajax_mu_onetap_nonce`.
  - Mantener `mu_onetap_assets()` localizando el nonce del HTML como fallback (no romper páginas cacheadas ni la condición de script).
- [ ] **2.4 JS de One Tap con nonce fresco** (`js/one-tap.js`).
  - Extraer un `obtenerNonce()` que haga POST a `cfg.ajaxUrl` con `action=mu_onetap_nonce` (credentials same-origin), actualice `cfg.nonce` y reuse promesa en la página; si falla, resolver usando `cfg.nonce` del HTML.
  - En `enviar(credential)` esperar `obtenerNonce()` y luego enviar el login. Si la respuesta no es JSON válido o el login falla por nonce/rechazo, reintentar una sola vez con nonce nuevo (invalidar la promesa/valor cacheado) y mostrar warning solo si persiste.
- [ ] **2.5 Endurecer verificación JWT y JWKS** (`inc/one-tap.php:243-339`).
  - En `mu_onetap_verificar_jwt` verificar `function_exists('openssl_verify')` (y devolver `WP_Error('openssl_no_disponible', ...)` si falta) antes de usarla.
  - En `mu_onetap_clave_publica($kid, $force_refresh = false)`: si el `kid` no está en el transient y no es refresh forzado, borrar el transient y refetch una vez; devolver error solo tras el segundo intento. Validar que `$clave['n']` y `$clave['e']` sean strings no vacíos en `mu_onetap_jwk_a_pem`.
- [ ] **2.6 Menor reset password** (`inc/auth-modal.php:374`).
  - Usar `$email = $mailer->get_emails()['WC_Email_Customer_Reset_Password'] ?? null;` para evitar notice/undefined index.

### Fase 3 — Modal de país
- [ ] **3.1 Eliminar inyección de URL por `innerHTML`** (`js/country-modal.js:91-112` + `inc/geo.php:764-785`).
  - En el HTML plantilla dejar el `<a class="muyu-country-btn" rel="nofollow" href="#"></a>` sin URL dinámica; luego asignar la URL con DOM: `var link = el.querySelector('.muyu-country-btn'); if (url válida https) link.setAttribute('href', target.url);` (rechazar `javascript:`/no-http(s) con `new URL` o regex).
  - Opcional defensa en profundidad en servidor: sanitizar `$request_qs` con `esc_url_raw` o rechazar comillas/controles antes de armar `$countries_map`; no cambiar el contrato de `muyu_country_url()` para otras áreas.
- [ ] **3.2 i18n del botón cerrar** (`inc/geo.php:349-366`, `js/country-modal.js:94`).
  - Agregar `close` al mapa (`Cerrar` / `Fechar` / `Close`), documentar en el docblock y usar `i18n.close || 'Cerrar'` para el `aria-label` del botón.

### Fase 4 — Restricción digital y pausa de reseñas
- [ ] **4.1 Acotar `reset_variations` a subdominios restringidos** (`css/product.css:326-329`, `inc/digital-restriction.php:125-127`).
  - Quitar la regla global `.variations_form .reset_variations { ... }` de `product.css` (dejar sólo la transición de `form.variations_form`).
  - En `init_hooks()` agregar `add_filter('body_class', [ $this, 'add_body_class' ])`; el método agrega `mu-digital-restricted` si `is_restricted_user()` es true.
  - En `product.css` reemplazar por `.mu-digital-restricted .variations_form .reset_variations { display:none !important; visibility:hidden !important; }`.
  - Mantener `js/digital-variation.js` como está (sigue auto-seleccionando y ocultando por JS en restringidos).
- [ ] **4.2 Pausa de reloj por foco: distinguir puntero vs teclado** (`js/testimonials.js:418-423`).
  - Agregar variable `pointerFocus = false` en `initClock`; en `shell.addEventListener('pointerdown', ..., true)` poner `pointerFocus = true`, y en `shell.addEventListener('keydown', ..., true)` poner `pointerFocus = false`.
  - En `focusin`: si `pointerFocus` es true, resetearlo y no llamar `addPause('focus')`; si no, mantener `addPause('focus')`. `focusout` actual sigue igual.
  - Actualizar `specs/007-tarjetas-reloj-resenas/harness/seccion-resenas.js` (Escenario 7) agregando: disparo de `pointerdown` + `focusin` no pausa; `keydown` + `focusin` sí pausa; conservar escenarios existentes.

### Fase 5 — Cache-bust y menores
- [ ] **5.1 Bump de versión y assets** (`style.css:10-11`).
  - Subir `Version` a un timestamp nuevo (p. ej. `3.7.5.<unix>`) y actualizar `Updated:`; esto refresca `mu-*` en `functions.php` (shop.css, product.css, shop.js, etc.). Verificar en página que los assets llevan el nuevo `?ver=`.
- [ ] **5.2 Fallback del JS de restricción de carrito** (`js/cart-restriction.js:12-15`).
  - Si `ajaxUrl` falta/vacío, no hacer POST a la página actual: reactivar botón y avisar error (o usar fallback explícito `window.location.origin + '/wp-admin/admin-ajax.php'`). Preferido: abortar con alerta.
- [ ] **5.3 Restaurar fallbacks de helpers Woo** (`inc/tag-groups.php:312-322`).
  - Si existe `mu_wc_is_product_category()` usarla; si no, caer a `function_exists('is_product_category') ? is_product_category() : false`. Igual para `is_product_tag()`.
- [ ] **5.4 Restaurar fallback de decimales del feed** (`inc/feed-google.php:81-85`).
  - Corregir indentación de `mu_feed_google_decimals()` y fallback a `in_array($country, ['AR','CL','CO'], true) ? 0 : 2` (comportamiento previo) si no existe `muyu_price_decimals_for_country()`.
- [ ] **5.5 Newlines finales** en archivos nuevos/tocados: `search.php`, `content-search.php`, `css/search.css`, `js/testimonials.js`, `css/components/cart-restriction.css`, `js/cart-restriction.js`, `js/digital-variation.js`, `inc/cart-restriction.php`, `inc/feed-google.php` (los que correspondan; verificar con `git diff --check`).

## Validación
- Lint: `php -l functions.php`; `Get-ChildItem inc -Filter *.php | ForEach-Object { php -l $_.FullName }`; `php -l search.php`; `php -l content-search.php`.
- JS: `node --check` de `js/testimonials.js`, `js/modal-auth.js`, `js/one-tap.js`, `js/country-modal.js`, `js/cart-restriction.js`, `js/digital-variation.js`.
- Tests: `node tests/galeria.test.js`; `node tests/cotizador-assets.js`; harness PHP de specs 008, 009, 010, 012, 013; `node specs/007-tarjetas-reloj-resenas/harness/editor-resenas.js`; `node specs/007-tarjetas-reloj-resenas/harness/seccion-resenas.js` (con nuevos casos). `git diff --check` limpio y grep de funciones duplicadas en `inc/` vacío.
- Manual:
  - `/?s=terminos` y `/?s=canva`: sigue apareciendo el título de GP; paginación en es/pt/en usa etiquetas localizadas y aria-label traducido.
  - `/?s=<producto variable>`: botón enlaza a ficha sin clase AJAX; producto simple agrega por AJAX; agotado/grouped/external se muestran según Woo; producto 27859 conserva “Cotizar” y enlace a ficha.
  - Login/reset: `mu_check_user` ya no devuelve `user_login`; con nonce vencido el reintento vuelve a pedir nonce (simular respuesta 403); reset sin warnings.
  - One Tap: página con nonce viejo en HTML obtiene nonce fresco por AJAX y loguea; simular `kid` ausente en transient y verificar refetch; si falta openssl devuelve error controlado.
  - Modal país: URL con `?x="><svg/onload=...>` no inyecta atributos; el enlace conserva path/query correctos; aria-label “Cerrar/Fechar/Close” según idioma.
  - Variaciones: en `muyunicos.com` (AR) el enlace “Restablecer” sigue visible; en subdominio restringido queda oculto; JS de auto-selección sigue funcionando.
  - Reseñas: clic en rotar (puntero) no pausa el reloj permanentemente; foco por Tab sí pausa; hover/visibilidad siguen igual.
  - Cache: `?ver=` en `shop.css`, `product.css`, `shop.js` coincide con la nueva versión.

## Riesgos / mitigaciones
- `woocommerce_template_loop_add_to_cart()` depende de WooCommerce activo: el bloque ya está dentro de `function_exists('wc_get_product')`; agregar guarda `function_exists('woocommerce_template_loop_add_to_cart')` y mantener fallback mínimo si no existiera.
- `state.noncePromise = null` debe limpiarse antes de devolver el nonce para evitar que dos llamadas concurrentes pisen el valor; validar con login lento y doble click.
- El endpoint de nonce de One Tap no debe cachearse: `admin-ajax.php` no pasa por LiteSpeed; mantener `mu_is_bot()` y no aceptar parámetros de entrada.
- El cambio de `body_class` no debe afectar caché: la clase depende solo del host/país del subdominio, no de cookies de visitante.
- El bump de `Version` invalida todos los assets del tema; verificar que no haya rutas con hashes/asserts esperando la versión anterior (no se encontraron en el repo).

## Fuera de alcance
- Implementar los planes de diseño de tarjetas no-producto de búsqueda y cargador de imágenes (`eabfec2` solo documenta).
- Cambios en base de datos, credenciales, servicios externos, commit/push/deploy.
- Refactor adicional de `js/global-ui.js`, `css/components/global-ui.css` o migración general a `filemtime` por asset.