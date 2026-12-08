# Limpieza geo / idioma / precios — plan de implementacion

## Contexto
Re-auditoria de los subsistemas de geolocalizacion, idioma y precios del tema
(`inc/geo.php`, `country-scope`, `digital-restriction`, `cart-restriction`,
`seo-hreflang`, `ui`, `reviews-identity`, `compat-wplingua`, `checkout`).
Se detectaron 6 grupos de hallazgos (P1-P6). Este plan los resuelve uno por uno,
con veredicto por funcion (aporta / basura) y validacion.

Decisiones tomadas con el usuario:
- Selector de pais del header: marca por **subdominio** (`muyu_get_current_country_from_subdomain`).
- Aclarar (comentario) que subdominio y billing no deberian divergir: al cambiar
  `billing_country`, `js/checkout.js:102-128` redirige al subdominio del pais
  (`muCheckout.currentCountry` = subdominio, `functions.php:127`). Ademas el
  servidor mantiene billing=subdominio: `mu_apply_country_by_domain` (geo.php:540-604)
  fuerza billing+shipping al pais del subdominio en template_redirect/woocommerce_init/
  wp/checkout/cart, y `mu_default_location_string/array_by_domain` (geo.php:692-721)
  fijan el pais por defecto al subdominio. Tras el redirect convergen.

## Cobertura de revision (que se leyo y que no aporta)
Leidas y analizadas: geo (todas las de pais/idioma/precio/geoloc/country_url),
country-scope, digital-restriction (is_restricted_user, execute_redirect,
variaciones/precio), cart-restriction, seo-hreflang, ui (body_class, shortcodes),
reviews-identity (host), compat-wplingua, idioma-raiz, jetpack, checkout
(mu_get_customer_country, reglas de pago), flexible-price (completo), feed-google
(decimals/shipping/item), addon-etiquetas (currency).
Sin redundancia geo/idioma (fuera de alcance, sin cambios): flexible-price,
feed-google, digital-restriction variaciones, checkout payment rules, addon-etiquetas.
Verificado: `muyu_clean_uri` es idempotente (geo.php:243) -> el refactor de hreflang
con `muyu_country_url` no duplica prefijo.

Reglas: sin comentarios nuevos salvo el aclaratorio pedido; PHP sin tildes en
codigo (los literales de UI conservan tildes); no pushear; no DB/credenciales.

## Veredicto por funcion
- `muyu_get_cached_geolocation` (geo.php): **basura parcial** — rama dominio
  siempre retorna; ramas cookie/transient/DB inalcanzables. Reducir a wrapper.
- `muyu_set_geolocation_cookie` (geo.php): **basura** — solo llamada desde codigo
  muerto. Eliminar.
- `muyu_get_geolocation_cache_key` (geo.php): **basura** — solo usada en rama
  muerta. Eliminar.
- `render_country_redirect_selector` (geo.php): **aporta**, pero fuente de pais
  incoherente (billing). Cambiar a subdominio.
- `digital-restriction::execute_redirect`: **aporta**, duplica armado de URL.
  Usar `muyu_country_url`.
- `cart-restriction` notice/messages: **aporta**, back_url sin normalizar query e
  idioma por pais (no por request). Usar `muyu_country_url` + `muyu_get_current_language`.
- `seo-hreflang` (hreflang/canonical/title/desc): **aporta**, URL por pais manual,
  comparacion de host cruda, lookup de nombre duplicado. Usar helpers.
- `ui::mu_wplng_body_class`: **aporta**, allowlist hardcodeada duplica countries_data.
- `reviews-identity` (host del contrib): **aporta**, reimplementa normalizacion.
- `mu_feed_google_link` (feed-google.php:171-182): **aporta**, pero omite el
  prefijo de idioma (solo cambia host) -> enlace BR/US no canonico. Usar
  `muyu_country_url`.
- `muyu_get_country_scope_redirect_url` docblock: **aporta**, doc drift tras D4.

## Tareas (ordenadas)

### 1. geo.php — geolocalizacion muerta (P1)
- Reducir `muyu_get_cached_geolocation()` a:
  `return [ 'country' => muyu_get_current_country_from_subdomain() ];`
  (conservar nombre y guard `function_exists`; usan `$geo['country']` el modal
  `mu_should_show_country_modal` y `mu_country_modal_html`).
- Eliminar bloques `muyu_get_geolocation_cache_key` y `muyu_set_geolocation_cookie`.
- Verificar con grep que no quedan callers (actualmente solo aparecen dentro del
  codigo eliminado).

### 2. geo.php — selector por subdominio (P5)
- En `render_country_redirect_selector`: `$current_country_code = muyu_get_current_country_from_subdomain();`
- Agregar comentario aclaratorio (sin tildes) que subdominio y billing no deben
  divergir y que checkout redirige al subdominio al cambiar billing.

### 3. geo.php — helper nombre de pais (P6)
- Agregar `muyu_current_country_name()` junto a los helpers de pais:
  devuelve `$countries[ muyu_get_current_country_from_subdomain() ]['name'] ?? ''`.

### 4. digital-restriction.php — execute_redirect (P2)
- Reemplazar el bloque de prefijo por:
  `$country = muyu_get_current_country_from_subdomain()` (fallback 'AR');
  `$prefix = muyu_country_language_prefix($country)`;
  si `wp_parse_url($target_url)['host']` no vacio:
  `$target_url = muyu_country_url($host, $prefix, $target_url, '', $scheme ?? 'https')`.

### 5. cart-restriction.php (P2 + P3)
- `mu_cart_restriction_notice`: `$back_url = muyu_country_url('muyunicos.com', '', $request_uri)`
  (normaliza query; fallback a la URL base si falta el helper).
- `mu_cart_restriction_get_messages`: `$lang = muyu_get_current_language()` (fallback 'es')
  en vez de `countries[code]['lang']`.

### 6. seo-hreflang.php (P2 + P4 + P6)
- `mu_add_hreflang_tags`: por pais `$country_url = muyu_country_url($country_host, $prefix, $current_url)`;
  x-default con `muyu_country_url($main_host, '', $current_url)`. (Preserva query;
  los permalinks no llevan fragment.) Cambio de salida esperado y deseado: en la
  home de BR/US el hreflang pasa de `/pt/`|`/en/` a `/` (raiz sin prefijo, alineado
  con idioma-raiz); en rutas internas conserva prefijo.
- `mu_fix_canonical_url`: comparar con `muyu_normalize_host()` ambos lados; mantener
  el host crudo para el `str_replace` de salida.
- `mu_localize_document_title` y `mu_localize_meta_description`: usar
  `muyu_current_country_name()`.

### 7. ui.php — allowlist derivada (P3)
- `mu_wplng_body_class`: construir `$allowed_hosts` desde `muyu_get_countries_data()`
  tomando `host` de los paises con `muyu_country_language_prefix()` no vacio;
  fallback al array fijo `['us.muyunicos.com','br.muyunicos.com']` si faltan helpers.

### 8. reviews-identity.php (P4)
- Host del contrib: `muyu_normalize_host((string) $parts['host'])` (fallback actual).

### 9. country-scope.php — doc drift (P6)
- Actualizar docblock de `muyu_get_country_scope_redirect_url` para citar
  `muyu_country_url` (quitar referencia a "linea 1016" y a `muyu_clean_uri`).

### 10. feed-google.php — link canonico por pais (consistencia)
- `mu_feed_google_link`: construir con
  `$prefix = muyu_country_language_prefix($country)` y
  `$link = muyu_country_url($host, $prefix, $permalink)` (BR -> `/pt/`, US ->
  `/en/`, resto sin prefijo); luego anexar `wcpbc-man-country` como hoy.
- Verificar en staging que el link del feed coincide con la canónica del producto.

## Riesgos
- Eliminar `muyu_set_geolocation_cookie`/`_cache_key`: si un snippet externo los
  llama habria fatal. Mitigacion: grep previo; funciones internas, riesgo bajo.
- Refactor hreflang/canonical: verificar salida identica (diff en staging).
- `cart-restriction` back_url ahora normaliza query (mejora, cambio de salida).
- Allowlist ui derivada: confirmar que produce exactamente `us./br.` (orden/hosts).

## Validacion
- `php -l` en: geo, country-scope, digital-restriction, cart-restriction,
  seo-hreflang, ui, reviews-identity, feed-google.
- `php tests/precios-dominio.harness.php` (debe seguir 0 FAIL). Agregar casos
  nuevos para `muyu_country_url`: raiz BR/US sin prefijo, ruta interna con prefijo,
  normalizacion de query.
- `node tests/galeria.test.js`.
- Grep = 0: `muyu_set_geolocation_cookie`, `muyu_get_geolocation_cache_key`,
  `wc_get_customer_geolocation`.
- Verificacion manual (staging): hreflang de la home BR/US ahora `/` (no `/pt/`);
  selector marca subdominio; back_url de cart-restriction normaliza query; el link
  del feed BR incluye `/pt/` y coincide con la canónica del producto.
- `node tests/galeria.browser.js` requiere lab en localhost:8091 (opcional).

## Fuera de alcance
- Re-arquitectura de prefijos (quitar `/pt/` `/en/` de internas en subdominios):
  es cambio estructural con riesgo SEO (301, canónico, sitemap, hreflang); ir a un
  plan propio.
- Centralizar el patron defensivo `muyu_get_current_country_from_subdomain` en un
  wrapper unico (tocaria muchos archivos; bajo valor).
- `performance-monitor.php` (instrumentacion dormida).