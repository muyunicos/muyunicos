# Plan — Limpieza/optimización de precios, idiomas y geolocalización (2ª pasada)

> **Estado: COMPLETADO.** Todas las tareas (1–11, incluidos los opcionales 6–10) están
> implementadas en el working tree de la rama `limpieza-geo-pais` y validadas:
> `php -l` OK, `tests/precios-dominio.harness.php` 59 OK / 0 FAIL, `node --check` OK,
> grep de símbolos eliminados = 0. No queda plan pendiente; este archivo se conserva
> como registro. El único trabajo no cubierto por tests estáticos es el smoke test en
> WP real (opcional, a criterio del usuario).

## Contexto

Auditoría del código de `inc/` (geo, checkout, cart-restriction, country-scope,
idioma-raiz, ui, seo-hreflang, feed-google, performance-monitor). Se detectaron
redundancias, duplicados y código muerto. Este plan los resuelve **sin perder
funcionalidad** y validando cada función contra el código real.

Decisiones base (verificadas leyendo el código):
- `muyu_get_cached_geolocation()` (geo.php:357) **no tiene ningún caller** tras el
  cambio del modal a `mu_geo_country_by_ip()`. Su comentario ("lo usan precios") es
  obsoleto: los precios usan `muyu_get_current_country_from_subdomain()`.
- `mu_has_physical_products()` (checkout.php:54) y `mu_cart_has_physical_products()`
  (cart-restriction.php:34) son el mismo algoritmo; la versión de cart-restriction es
  más robusta (null-safe sobre `$cart_item['data']`).
- `mu_cart_restriction_get_country_name()` (cart-restriction.php:73) reimplementa
  `muyu_current_country_name()` (geo.php:246).
- El guard "request técnico" (`is_admin/ajax/cron/feed/REST/CLI/json`) se repite con
  variantes en geo.php:704, idioma-raiz.php:79, country-scope.php:407,
  digital-restriction.php:745/775, coming-soon.php:84.
- `mu_wplng_body_class()` (ui.php:30) hardcodea `['us...','br...']` y re-deriva.
- `mu_geo_country_by_ip()` (geo.php:416) no cachea el resultado vacío → relee el
  `.mmdb` en cada request para IPs sin país.
- `mu_fix_canonical_url()` (seo-hreflang.php:245) usa `parse_url` (no `wp_parse_url`).

## Decisiones recomendadas

1. **Eliminar** `muyu_get_cached_geolocation()` (código muerto). Alternativa segura si
   hubiera llamadores externos: conservarla con `@deprecated` y el mismo cuerpo.
2. **Unificar** en `mu_has_physical_products()` (nombre canónico), adoptando el cuerpo
   null-safe; cart-restriction la llama.
3. **Eliminar** `mu_cart_restriction_get_country_name()` y usar `muyu_current_country_name()`.
4. Crear `mu_is_technical_request()` (superset) y adoptarlo en los 3 guards de front
   (geo modal, idioma-raiz, country-scope). **No** tocar digital-restriction ni
   coming-soon (semántica distinta: deben correr en admin/parcial).
5. Derivar la allowlist de `mu_wplng_body_class()` desde `muyu_host_to_country_map()`.
6. (Opcional, bajo riesgo) Cachear el `''` de `mu_geo_country_by_ip()` con TTL corto.
7. (Opcional) `parse_url`→`wp_parse_url` en `mu_fix_canonical_url()`.

## Tareas (ordenadas)

### 1. Eliminar código muerto — `muyu_get_cached_geolocation()`
- `inc/geo.php`: borrar el bloque `if ( ! function_exists( 'muyu_get_cached_geolocation' ) ) { … }` (≈ líneas 357-371).
- `inc/geo.php` docblock de `mu_geo_country_by_ip` (≈ 379): sustituir la mención
  `(muyu_get_cached_geolocation)` por `(muyu_get_current_country_from_subdomain)`.
- Alternativa (solo si se decide no romper externos): dejar la función con
  `@deprecated` y `return [ 'country' => muyu_get_current_country_from_subdomain() ];`.

### 2. Unificar helper de productos físicos
- `inc/checkout.php` `mu_has_physical_products()` (≈ 54-68): adoptar el cuerpo null-safe:
  `$product = $cart_item['data'] ?? null; if ( $product && ! $product->is_virtual() && ! $product->is_downloadable() )`.
  Mantener el `static $has_physical` y el nombre.
- `inc/cart-restriction.php`: eliminar `mu_cart_has_physical_products()` (≈ 26-50).
- `inc/cart-restriction.php:63`: `return mu_cart_has_physical_products();` →
  `return function_exists( 'mu_has_physical_products' ) ? mu_has_physical_products() : false;`
- Actualizar el comentario de cart-restriction (ya no es "independiente").

### 3. Eliminar lookup de país duplicado
- `inc/cart-restriction.php`: eliminar `mu_cart_restriction_get_country_name()` (≈ 67-83).
- En `:92` y `:143`: `$country_name = mu_cart_restriction_get_country_name();` →
  `$country_name = function_exists( 'muyu_current_country_name' ) ? muyu_current_country_name() : '';`

### 4. Helper `mu_is_technical_request()`
- `inc/geo.php` (nuevo, antes del modal):
  ```php
  if ( ! function_exists( 'mu_is_technical_request' ) ) {
      function mu_is_technical_request() {
          if ( is_admin() || wp_doing_ajax() || wp_doing_cron() || is_feed() ) return true;
          if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) return true;
          if ( defined( 'WP_CLI' ) && WP_CLI ) return true;
          if ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) return true;
          return false;
      }
  }
  ```
- `inc/geo.php` `mu_should_show_country_modal()` (≈ 704-715): reemplazar el bloque de
  guardas por `if ( mu_is_technical_request() ) return false;`.
- `inc/idioma-raiz.php` (≈ 79-93): reemplazar por `if ( mu_is_technical_request() ) return false;`
  (el superset añade `is_feed`, inofensivo para el front).
- `inc/country-scope.php` (≈ 407-413): reemplazar por `if ( mu_is_technical_request() ) return false;`.
- **No tocar**: `digital-restriction.php` (usa subset `admin|json`) y `coming-soon.php`
  (solo `ajax|cron`; debe seguir corriendo en admin para el preview).

### 5. `mu_wplng_body_class()` derivar allowlist
- `inc/ui.php` (≈ 30-53): construir `$allowed_hosts` desde el mapa:
  ```php
  $allowed_hosts = [];
  if ( function_exists( 'muyu_host_to_country_map' ) && function_exists( 'muyu_country_language_prefix' ) ) {
      foreach ( muyu_host_to_country_map() as $host => $code ) {
          if ( '' !== muyu_country_language_prefix( $code ) ) $allowed_hosts[] = $host;
      }
  }
  if ( empty( $allowed_hosts ) ) { $allowed_hosts = [ 'us.muyunicos.com', 'br.muyunicos.com' ]; }
  ```
  (mantiene fallback mínimo; elimina el hardcode como fuente principal).

### 6. (Opcional) Cachear el vacío en `mu_geo_country_by_ip()`
- `inc/geo.php` (≈ 416-418): `set_transient( $transient_key, [ 'country' => $country ], '' === $country ? HOUR_IN_SECONDS : DAY_IN_SECONDS );`
  (la rama de hit ya devuelve `''` correctamente). Evita releer el `.mmdb` por request.

### 7. (Opcional) `mu_fix_canonical_url()` parse_url→wp_parse_url
- `inc/seo-hreflang.php:245`: `parse_url(...)` → `wp_parse_url(...)`.
- **No** cambiar el `HTTP_HOST` crudo (es correcto para la canónica).

### 8. (Opcional) Helper `mu_i18n_pick()` para mapas con fallback 'es'
- `inc/geo.php` (nuevo, junto a los helpers i18n):
  ```php
  if ( ! function_exists( 'mu_i18n_pick' ) ) {
      function mu_i18n_pick( array $map, $lang ) {
          return $map[ $lang ] ?? $map['es'] ?? $map;
      }
  }
  ```
- Adoptar en los 3 mapas (misma forma `clave => texto` por idioma):
  `mu_country_modal_i18n()` (geo.php), `mu_cart_restriction_get_messages()`
  (cart-restriction.php:126), `mu_testimonios_i18n()` (ui.php:475).
- Beneficio: 1 línea en vez del patrón repetido; sin cambio de comportamiento.

### 9. (Opcional) Simplificar fallback de `mu_feed_google_decimals()`
- `inc/feed-google.php:81-85`: quitar el `in_array(...,['AR','CL','CO'])` duplicado y
  delegar siempre en `muyu_price_decimals_for_country()` (geo.php carga siempre):
  ```php
  return function_exists( 'muyu_price_decimals_for_country' )
      ? muyu_price_decimals_for_country( $country )
      : 2;
  ```
- (El fallback `2` es un default seguro; la fuente única queda como contrato.)

### 10. (Opcional) `wp_title` deprecado en `mu_localize_document_title`
- `inc/seo-hreflang.php:133`: el callback está enganchado a `pre_get_document_title`
  (canónico) **y** a `wp_title` (deprecated desde WP 4.4). Evaluar retirar el hook de
  `wp_title` si el sitio ya usa el título moderno; si se prefiere máxima compatibilidad,
  dejar ambos y documentar por qué. **Decisión recomendada: retirar `wp_title`** (evita
  doble emisión y ruido de deprecación).

### 11. Documentación (sin cambios de lógica)
- `inc/checkout.php`: nota en `mu_get_customer_country()` aclarando que
  `muyu_get_current_country()` (country-scope) es alias del subdominio.
- `inc/performance-monitor.php`: nota de que `mu_perf_is_enabled()` (false fijo) deja
  dormidos los hooks `muyu_geolocation_cache_hit/miss`.
- `inc/geo.php`: el comentario multi-hook de `mu_apply_country_by_domain()` ya existe; no reabrir.

## No tocar (fuera de alcance, con justificación)
- `mu_apply_country_by_domain()` y sus 6 hooks (intencional; cubre el ciclo WCPBC). La
  micro-opt de cachear el host en `static` se omite: `muyu_normalize_host()` es barato y
  el mapa ya es `static`; el early-return por billing coincide evita escrituras.
- `mu_get_customer_country()` (billing/shipping, semántica de pagos).
- `home_url( $_SERVER['REQUEST_URI'] )` en seo-hreflang:53 (lógica interna wpLingua; el
  REQUEST_URI crudo es lo que compara el plugin). Cambiarlo a `muyu_country_url` alteraría
  la base del hreflang/canonical → riesgo SEO sin beneficio claro.
- `HTTP_HOST` crudo en `mu_fix_canonical_url()` (correcto: la canónica debe reflejar el host pedido).
- Detección de scheme en `render_country_redirect_selector()` vs `https` del modal:
  diferencia cosmética, sin impacto funcional.
- Guardas de digital-restriction y coming-soon (semántica distinta; ver Tarea 4).

## Validación
- `php -l` en: geo.php, checkout.php, cart-restriction.php, ui.php, idioma-raiz.php,
  country-scope.php, seo-hreflang.php.
- `php tests/precios-dominio.harness.php` → debe seguir **59 OK / 0 FAIL**
  (el harness ya stubea `do_action`, `apply_filters`, `wp_doing_ajax/cron`, `is_feed`;
  `mu_is_technical_request()` funciona con esos stubs).
- `node --check js/checkout.js` (sin cambios JS; verificación).
- `grep` = 0: `muyu_get_cached_geolocation`, `mu_cart_has_physical_products`,
  `mu_cart_restriction_get_country_name` (excluyendo este plan y specs).
- Smoke manual (opcional): home AR, subdominio BR (precios/moneda), carrito con físico
  en subdominio restringido (aviso + bloqueo), modal de país (IP≠subdominio).

## Riesgos
- Tarea 1: si un snippet externo llama `muyu_get_cached_geolocation()` → usar la
  alternativa `@deprecated`.
- Tarea 4: el superset en country-scope/idioma-raiz añade guardas REST/CLI/json que
  antes no tenían; es más restrictivo (correcto para front). Verificar que esas funciones
  no deban ejecutarse en REST (no lo hacen).
- Tareas 6-10: opcionales; omitir si se prefiere mínima intervención.

## Cobertura de hallazgos (matriz)
- A1 `muyu_get_cached_geolocation` muerto → Tarea 1. ✓
- A2 monitorización dormida → Tarea 11 (doc). ✓
- B3 físicos duplicados → Tarea 2. ✓
- B4 nombre de país duplicado → Tarea 3. ✓
- B5 guard técnico repetido → Tarea 4. ✓
- B6 mapas i18n fallback 'es' → Tarea 8 (opcional). ✓
- B7 fallback decimales → Tarea 9 (opcional). ✓
- C8 `mu_wplng_body_class` hardcode → Tarea 5. ✓
- C9 `mu_fix_canonical_url` parse_url → Tarea 7 (opcional); `wp_title` deprecado → Tarea 10 (opcional). ✓
- C10 `home_url(REQUEST_URI)` → fuera de alcance (justificado). ✓
- C11 nombres confusos → Tarea 11 (doc). ✓
- C12 `mu_apply_country_by_domain` 6 hooks → fuera de alcance (justificado). ✓
- D13 `mu_geo_country_by_ip` sin cachear '' → Tarea 6 (opcional). ✓
- D14 scheme selector vs modal → fuera de alcance (cosmético). ✓
- D15 contrato decimales → Tarea 9 + docblock existente. ✓

## Preguntas abiertas
- ¿Eliminar (recomendado) o deprecar `muyu_get_cached_geolocation()`?
- ¿Incluir las opcionales (6-10)? Recomendado: 6, 8, 9 (bajo riesgo, menos ruido);
  7 y 10 a criterio (SEO/compat).