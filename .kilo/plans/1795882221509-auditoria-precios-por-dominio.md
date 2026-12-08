# Restaurar el popup de sugerencia de pais (inyeccion client-side)

## Contexto / causa raiz (verificada en codigo)
- El popup existe: `mu_country_modal_enqueue` (geo.php:814), `mu_country_modal_html`
  (geo.php:842, render en `wp_footer` p100) y `js/country-modal.js`.
- `mu_should_show_country_modal()` (geo.php:784) deriva el pais de
  `muyu_get_cached_geolocation()`, cuya **prioridad 2** (geo.php:363) devuelve el
  pais del **dominio actual**. Ese pais siempre coincide con el host visitado, asi que
  la comparacion `$target['host'] === $current_domain` (geo.php:804) es siempre true
  => el modal **nunca se muestra**. La geolocalizacion se reoriento a "dominio primero"
  para los precios y dejo ciego al detector por IP.
- Ademas, renderizar el modal server-side depende del pais por IP, pero LiteSpeed
  cachea por subdominio (no por pais): re-habilitarlo asi provocaria cache poisoning.

## Decision
Inyeccion **client-side**: el HTML cacheado es agnostico; un JS pide el pais por IP a
un endpoint y decide si inyecta el modal. Sin config de servidor, cache-safe, y no
aparece en bots (no ejecutan JS).

## Tareas (ordenadas)

1. **Fuente de pais por IP (sin sombra de dominio)** — `inc/geo.php`
   - Nueva `muyu_get_ip_country()`: cachea SOLO la geolocalizacion IP de WooCommerce
     (`wc_get_customer_geolocation()`) en transient propio `muyu_ip_country` (TTL dia)
     y static por request. **Sin** fallback al pais del dominio (ese es el bug).
   - No alterar `muyu_get_cached_geolocation()` (los precios dependen de su prioridad
     "dominio primero").

2. **Endpoint AJAX para el JS** — `inc/geo.php`
   - `wp_ajax_nopriv_mu_ip_country` + `wp_ajax_mu_ip_country`: devuelve
     `{ success, data:{ country } }` usando `muyu_get_ip_country()`, con
     `check_ajax_referer('mu-geo-refresh','nonce')`. Reusar el nonce existente.

3. **Config localizada cache-safe** — `inc/geo.php`
   - `mu_country_modal_enqueue` (wp_enqueue_scripts p30): encolar SIEMPRE en front
     (quitar el gate `mu_should_show_country_modal`), con `muGeoData`:
     - `currentHost` = `muyu_normalize_host()` (minusculas, sin www/puerto).
     - `countries` = mapa `code => { name, flag, url }` con la URL **ya lista** por
       pais para la pagina actual (path base sin prefijo de idioma actual + prefijo del
       pais destino + query normalizada con `muyu_normalize_query_string`). Reusar
       `muyu_country_language_prefix()` / `muyu_get_current_language()` para armar el
       path base. Depende solo de host+path (cache por subdominio), no de IP.
     - `i18n` = textos (title/question con `%s`/stay) del idioma actual.
     - `stayCookie` = `muyu_stay_here`, `ajaxUrl`, `nonce`, `ipEndpoint`.
   - Eliminar el render server-side `mu_country_modal_html` (y su `add_action`
     wp_footer p100) y `mu_should_show_country_modal` (ya no se usan).

4. **Reescribir `js/country-modal.js`** (controlador config-driven)
   - Al cargar: leer `muGeoData`; si cookie `muyu_stay_here === currentHost` -> no-op.
   - Obtener pais IP: usar cache en `localStorage` (`muyu_ip_country`, 24 h) o pedir al
     endpoint; cachear resultado.
   - Si el pais IP esta en `countries` y `countries[code].host != currentHost`:
     construir el DOM del modal (clases base `mu-modal-overlay` / `mu-modal-container`,
     `is-visible`) con el `url` prearmado, inyectarlo en `body` y mostrarlo.
   - Handlers: cerrar, "quedarme aqui" (setea cookie `muyu_stay_here=currentHost`,
     domain `.muyunicos.com`, 1 año, SameSite=Lax), click en overlay, ESC.
   - Sin `window.location.reload()` (el endpoint devuelve cache; no forzar recarga).

5. **CSS** — `css/components/country-modal.css`
   - Verificar que el DOM inyectado use `#muyu-country-modal` y las clases base; el
     overlay base ya alterna con `.is-visible`. Sin cambios de tokens del tema.

## Cache-safety (invariantes)
- El HTML cacheado por LiteSpeed es identico para todos (sin logica de IP server-side).
- La config `muGeoData` varia por host/path (cache por subdominio), nunca por IP.
- `admin-ajax.php` (POST) no se cachea; el transient `muyu_ip_country` es server-side.

## Validacion (Playwright, cache caliente, sin purgar)
- IP AR en `es.muyunicos.com/tienda/` -> aparece modal sugiriendo `muyunicos.com`.
- IP AR en `muyunicos.com` -> NO aparece (dominio correcto).
- IP BR en `es.muyunicos.com` -> sugiere `br.muyunicos.com`.
- Click "quedarme aqui" -> cookie puesta; proxima visita NO aparece.
- Recargar la misma URL cacheada en dos "visitantes" (IP distinta) -> el HTML servido
  es identico; el modal lo decide el JS por IP.
- `php -l` de geo.php; `node --check js/country-modal.js`.

## Explicaciones pedidas

### Instrumentar `mu_apply_country_by_domain` y geolocalizacion con `mu_perf_log`
Hoy `mu_perf_is_enabled()` devuelve `false` (performance-monitor.php:29), asi que
`mu_perf_log` es no-op. Habilitarlo (solo admin o WP_DEBUG) permite medir en el
**primer request por pais**: si la geolocalizacion fue cache hit (dominio/cookie/
transient) o miss (llamada a DB) y cuanto tarda, y si `mu_apply_country_by_domain`
realmente cambio el pais o fue early-return. Sirve para confirmar si esos hooks suman
latencia real o son despreciables (loop de 10 + early-return; la unica escritura es
`WC()->customer->save()` en el primer request por sesion).

### Query Monitor
Plugin que lista, por request, el numero de queries SQL, las lentas, los hooks y sus
tiempos. Responde "que modulo/query domina el render" (WCPBC, navigation-chips,
digital-restriction, etc.) sin adivinar.

### DevTools -> Network (waterfall)
Separa **TTFB** (costo servidor: PHP/DB/WCPBC) de los **scripts de terceros**
(Google One Tap/GSI, Jetpack Search) que compiten por el 1er paint. Si el TTFB es alto,
el problema es servidor; si el TTFB es bajo pero el paint tarda, son terceros.

### LiteSpeed `X-LiteSpeed-Cache: hit/miss`
`hit` = la pagina vino de cache (rapido, no corre PHP); `miss` = se genero en PHP
(costo real: DB + WCPBC + tema). Permite saber si el costo es de generacion (miss) o
de otra cosa.

## Fuera de alcance
- Config del servidor/CDN, WCPBC, MaxMind/DB de geolocalizacion.
- No se toca la logica de precios por dominio (ya validada).

## Riesgos
- `wc_get_customer_geolocation()` requiere geolocalizacion de WooCommerce habilitada y
  base MaxMind; si no, `muyu_get_ip_country()` devuelve null y el modal no aparece.
- Reescribir `country-modal.js` puede afectar selectores/IDs usados por tests
  (`tests/galeria.browser.js` elimina `#muyu-country-modal-overlay`); mantener esos IDs.
- Push dispara webhook de despliegue: no pushear sin pedido explicito.