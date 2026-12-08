# Limpieza y refactor del subsistema pais/geo

## Contexto (evidencia verificada, 2da revision)

Alcance: `inc/geo.php`, `inc/country-scope.php`, `inc/idioma-raiz.php`,
`inc/compat-wplingua.php`, `inc/jetpack-search-integration.php`, `inc/ui.php`,
`inc/digital-restriction.php`, `js/country-modal.js`, `css/components/country-modal.css`.

### Codigo muerto (sin callers, efectos no leidos)
- `muyu_refresh_geolocation()` + `add_action wp_ajax_mu_refresh_geolocation/nopriv`
  (geo.php:489-520). Sin callers en JS tras el rewrite. Ademas sus efectos (cookie
  `muyu_geo_country`, transient `mu_geo_*`) no los lee nadie:
  `muyu_get_cached_geolocation()` cortocircuita en "dominio primero" (rama 2) y
  `muyu_get_ip_country()` usa su propio transient `muyu_ip_country_*`.
- `muyu_country_modal_text($code,$type)` (geo.php:293-325). Sin callers; indexa por
  idioma del **pais destino** (intencion vieja). Strings duplicados inline en el
  enqueue (geo.php:894-910), que indexa por idioma del **request** (correcto).

### Host: normalizacion fragmentada (7 sitios identidad + 5 crudos)
- `muyu_normalize_host()` (geo.php:32) = canonico: trim, quita `:puerto`, `^www\.`
  anclado, `strtolower`; puro (acepta `$host`) y testeado.
- Reimplementaciones de identidad (a unificar): `muyu_get_current_host`
  (country-scope:103), cookie geo:467, jetpack home 50-51, jetpack `currentHost`
  155-156, digital-restriction 150-153, ui.php:33 (allowlist), compat-wplingua:341.
- **Bugs latentes por no normalizar**: digital-restriction compara host sin lower
  contra `main_domain` lower (`WWW.` → "restricted" erroneo); ui.php compara
  HTTP_HOST crudo contra allowlist exacta (con `www.`/puerto/mayus no matchea →
  `mu-wplng-hide` erroneo); jetpack pasa `currentHost` sin lower al JS (comparacion
  de hosts inconsistente); compat-wplingua compara dos hosts sin quitar `www.`.
- Host crudo para URL absoluta (intencion distinta, NO tocar): auth-modal:85,
  seo-hreflang:273 (canonico), digital-restriction:903, compat-litespeed:223/277,
  feed-google:178.

### URL destino: 3 builders con path+query (no 2) + 1 home-only
- modal enqueue (geo.php:878-891), selector header (geo.php:963-972),
  `muyu_get_country_scope_redirect_url` (country-scope:352-384). Mismo patron:
  `is_root ? '/' : muyu_clean_uri(prefix,path)` + `scheme://host + path + qs`.
- jetpack home (jetpack:50-67): home-only, sin path/query, sin barra final.

## Decisiones

- **D1 — Borrar muertos**: `muyu_refresh_geolocation` + hooks (geo:489-520) y
  `muyu_country_modal_text` (geo:293-325). Conservar `muyu_get_geolocation_cache_key`.
- **D2 — i18n una sola fuente**: nuevo `muyu_country_modal_i18n($lang)` con la tabla
  `pt/en/es` (title/question/stay); `mu_country_modal_enqueue` lo consume con
  `$lang = muyu_get_current_language()` y se borra el inline (geo:894-910).
- **D3 — Host = `muyu_normalize_host()`**: delegar/armar los 7 sitios de identidad
  con el helper (corregir `muyu_get_current_host` para que use el regex anclado y
  `strtolower`). Corrige los 4 bugs case/www. Crudos de URL intactos.
- **D4 — Helper URL `muyu_country_url($host,$prefix,$path,$qs='',$scheme='https')`**:
  encapsula `is_root ? '/' : muyu_clean_uri(prefix,path)` + concatenacion + qs.
  Lo usan modal y selector (bucle por pais, host+prefix del pais) y country-scope
  redirect (host+prefix actuales). Jetpack home se queda home-only.

## Tareas (ordenadas)

1. **geo.php — muertos**: borrar `muyu_country_modal_text` (293-325) y
   `muyu_refresh_geolocation` + hooks (489-520).
2. **geo.php — i18n**: agregar `muyu_country_modal_i18n($lang)`; en
   `mu_country_modal_enqueue` reemplazar el array inline (894-910) por
   `$i18n = muyu_country_modal_i18n( muyu_get_current_language() )`.
3. **geo.php — helper URL**: agregar `muyu_country_url(...)` junto a
   `muyu_clean_uri`/`muyu_normalize_query_string`; refactorizar modal (878-891) y
   `render_country_redirect_selector` (963-972) para usarlo.
4. **geo.php — host**: `muyu_set_geolocation_cookie` (467) usa `muyu_normalize_host()`.
5. **country-scope.php**: `muyu_get_current_host` (103) delega en
   `muyu_normalize_host`; `muyu_get_country_scope_redirect_url` (352-384) usa
   `muyu_country_url`; docstring de `muyu_get_current_country` como alias.
6. **jetpack-search-integration.php**: host 50-51 y 155-156 via
   `muyu_normalize_host` (home-only se conserva).
7. **digital-restriction.php / ui.php / compat-wplingua.php**: reemplazar los inline
   de identidad por `muyu_normalize_host` (341 compara ambos lados normalizados).
8. **Validacion**.

## Riesgos

- `muyu_country_url` debe preservar el caso raiz (BR/US sin prefijo) y el 301
  canonico (ver `muyu_normalize_query_string`); cubrir con los casos del plan previo.
- `muyu_get_country_scope_redirect_url` usa host/pais ACTUALES (no destino): el
  helper recibe `host+prefix` genericos, no un `$code`.
- Lowercasing en digital-restriction/ui/jetpack cambia comportamiento (benigno,
  hostnames case-insensitive) pero probar login/carrito/restricciones.
- No tocar prioridad "dominio primero" ni `muyu_get_ip_country`.
- Push dispara webhook: no pushear sin pedido explicito.

## Validacion

- `php -l`: geo, country-scope, jetpack-search, digital-restriction, ui,
  compat-wplingua. `node --check js/country-modal.js`.
- Grep repo: `mu_refresh_geolocation` y `muyu_country_modal_text` => 0.
- `node tests/galeria.browser.js` (quita `#muyu-country-modal-overlay`, ID intacto).
- Smoke: modal (IP AR en `es/tienda/` sugiere `muyunicos.com`; raiz no aparece);
  selector y redirect country-scope con prefijo correcto; `homeUrl` Jetpack sin
  trailing-slash; login/carrito OK con host normalizado.

## Fuera de alcance

- `mu_perf_is_enabled()`/performance-monitor (instrumentacion dormida).
- Los 41 modulos restantes del tema.
- Logica de precios por dominio (validada).

## Implementacion

Requiere agente con permisos de escritura (code). Este plan es solo lectura.