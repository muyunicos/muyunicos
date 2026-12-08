# Plan — Restaurar modal de pais (MaxMind) + limpieza geo/idioma/precios

## Contexto
Re-auditoria posterior a la limpieza previa (plan `1795993859451-...`). Se hallaron 9
puntos; el usuario decidio **restaurar el modal de sugerencia de pais con MaxMind** como
excepcion UX explicita a la regla host-based (specs/004-country-scope/spec.md:186). El
resto de hallazgos se tratan preservando la funcionalidad valiosa (fallbacks WC, skip de
hosts desconocidos, cookie `muyu_stay_here`).

Decisiones tomadas con el usuario:
- #1 Modal: **restaurar con MaxMind** (no eliminar). Se documenta como excepcion a
  "el pais lo define el host"; solo afecta al modal, jamas a precios/impuestos/checkout
  (que siguen usando el subdominio via `muyu_get_current_country_from_subdomain()`).

## Hallazgos vs codigo actual (que se conserva y por que)
- #1 Modal muerto: `mu_should_show_country_modal()` (geo.php:631) compara
  `target['host'] === $current_domain`; como `muyu_get_cached_geolocation()` (geo.php:360)
  ahora devuelve el subdominio, siempre es false. Se restaura con IP (MaxMind).
- #2 `mu_get_customer_country()` (checkout.php:639): usa billing/shipping. **Se conserva**
  (es la fuente semantica de pagos; converge con el subdominio porque el servidor fuerza
  billing=subdominio). Solo se agrega comentario aclaratorio. Sin cambio de conducta.
- #3 Mapa host->pais inline en `mu_apply_country_by_domain()` (geo.php:442-449): se
  extrae helper cacheado y se reutiliza en `muyu_country_from_host()`. Se preserva el
  "skip de hosts desconocidos" con guarda `isset()` (no se fuerza AR en subdominios raros).
- #4 `mostrar_nombre_pais_facturacion()` (geo.php:608): usa `muyu_current_country_name()`
  como fuente primaria y **conserva el fallback WC** si vacio (no se pierde nada).
- #5 `js/checkout.js:119-128`: manejo de raiz (`/` no se prefija) para no crear `/pt/`.
- #6 performance-monitor.php: **dormido** (`mu_perf_is_enabled()` === false). Se emiten
  los hooks `muyu_geolocation_cache_hit/miss` desde la nueva funcion IP (2 lineas) para no
  dejar instrumentacion desconectada; sin efecto visible.
- #7 Wrapper defensivo `function_exists(...)` repetido (~40x): **fuera de alcance**.
- #8 Fallback de `mu_wplingua_normalize_query` (compat-wplingua.php:100): **se conserva**.
- #9 Doc drift: corregir refs de linea (country-scope.php:49 "864" -> 839).
- #10 `muyu_get_cached_geolocation()` (geo.php:357-371): **muerta** tras el #1. Su unico
  consumidor era el modal (ya migrado a `mu_geo_country_by_ip()`); no hay otros callers en
  el repo. Ademas es redundante con `muyu_get_current_country_from_subdomain()` (misma
  semantica). Se elimina y se corrige el comentario que la cita (geo.php:379).

## Tareas (ordenadas)

### 1. geo.php — nueva geolocalizacion por IP (MaxMind)
- Agregar `mu_geo_country_by_ip()` (guard `function_exists`):
  - `class_exists('WC_Geolocation')` y `WC_Geolocation::get_ip_address()`; si vacio -> ''.
  - Clave `mu_geo_ip_ . md5($ip)`; `get_transient` -> hit (emite `do_action('muyu_geolocation_cache_hit','ip')`).
  - `WC_Geolocation::geolocate_ip($ip)` -> `strtoupper($geo['country'])`; `set_transient(..., DAY_IN_SECONDS)`; emite `_miss`.
  - Static cache por request para que `should_show` (enqueue p30 + footer p100) no duplique.
- `muyu_get_cached_geolocation()` queda **muerta** tras migrar el modal a IP (ver #10): se elimina en la tarea 11.

### 2. geo.php — `mu_should_show_country_modal()` invertida
- `$ip_country = mu_geo_country_by_ip()`; `$host_country = muyu_get_current_country_from_subdomain()`.
- Retorna false si: `'' === $ip_country`, `$ip_country === $host_country`, `$ip_country` no esta en `muyu_get_countries_data()`, o cookie `muyu_stay_here == $current_domain` (host crudo, igual que hoy).
- Filtro `mu_country_modal_enabled` (default true) para poder apagarlo (consentimiento UE / QA).
- Guardas de request tecnico (admin/ajax/cron/rest/cli/json) al inicio.

### 3. geo.php — `mu_country_modal_html()` usa el pais por IP
- Reemplazar `$user_country` (hoy de `muyu_get_cached_geolocation()`) por `mu_geo_country_by_ip()`.
- Conservar `$current_domain` crudo para `data-current-domain` y la cookie (no normalizar: el JS compara contra ese valor).
- `mu_country_modal_enqueue()` y el `add_action` se mantienen (ya gatean por `should_show`).

### 4. js/country-modal.js — quitar codigo muerto
- Eliminar `GEO_CACHE_KEY`, `getCachedGeolocation()`, `cacheGeolocation()`, `refreshGeolocation()` y `window.muyuRefreshGeo` (nadie los llama; `muGeoData` ya no se localiza).
- Conservar `init/showModal/hideModal/savePreference/hasSavedPreference` y la cookie `muyu_stay_here`.

### 5. geo.php — helper mapa host->pais (dedup #3)
- Agregar `muyu_host_to_country_map()` (static): `[ 'muyunicos.com'=>'AR', 'br.muyunicos.com'=>'BR', ... ]` derivado de `muyu_get_countries_data()`.
- `muyu_country_from_host()`: `return muyu_host_to_country_map()[ muyu_normalize_host($host) ] ?? 'AR';` (equivalente; el harness lo valida).
- `mu_apply_country_by_domain()`: `$map = muyu_host_to_country_map(); if (!isset($map[$current_host])) return false; $detected = $map[$current_host];` (preserva skip de desconocidos).

### 6. geo.php — `mostrar_nombre_pais_facturacion()` (#4)
- Primario `muyu_current_country_name()`; si '' y hay `WC()->customer`, fallback a `WC()->countries->get_countries()` como hoy. `esc_html()`.

### 7. checkout.php — comentario #2
- Documentar que `mu_get_customer_country()` es billing/shipping a proposito (reglas de pago) y que converge con el subdominio. Sin cambio de codigo.

### 8. js/checkout.js — raiz (#5)
- En el redirect: si `path` es '/' (o '') dejar '/'; solo prefijar en rutas internas.

### 9. country-scope.php — doc (#9)
- Corregir "geo.php (linea 864)" -> 839; revisar otras refs "linea NNN" en el archivo.

### 10. (Opcional) performance-monitor
- Sin cambios; los hooks emitidos en #1 alimentan sus listeners dormidos. No tocar.

### 11. geo.php — eliminar `muyu_get_cached_geolocation()` (#10)
- Borrar el bloque `if ( ! function_exists( 'muyu_get_cached_geolocation' ) ) {...}` (geo.php:357-371).
- Corregir el comentario de `mu_geo_country_by_ip()` (geo.php:379) que la cita: referenciar
  `muyu_get_current_country_from_subdomain()`.
- Verificar `grep -rc muyu_get_cached_geolocation` = 0 en todo el repo (salvo este plan).

## Riesgos
- MaxMind: 1 lectura `.mmdb`/IP/dia (transient) + posible consentimiento UE (ES). Mitiga el
  filtro `mu_country_modal_enabled` y cachear por request.
- Refactor `muyu_country_from_host()` (#5): debe seguir pasando el harness (todos los hosts).
- Cambio de conducta visible: el modal vuelve a aparecer a visitantes de otro pais; validar
  cookie `muyu_stay_here` (1 anio, `.muyunicos.com`) y que no reaparezca tras "Quedarme".
- No tocar `muyu_get_cached_geolocation()` ni la logica de precios/impuestos.

## Validacion
- `php -l inc/geo.php inc/checkout.php inc/country-scope.php`.
- `php tests/precios-dominio.harness.php` (0 FAIL). Agregar casos de `muyu_host_to_country_map()`
  (todos los hosts + desconocido -> AR) y de la decision del modal (IP==host -> false;
  IP!=host y configurado -> true; IP no configurado -> false) con stubs de `WC_Geolocation`.
- `node --check js/checkout.js` y `node --check js/country-modal.js`.
- Grep = 0: `refreshGeolocation`, `muyuRefreshGeo`, `getCachedGeolocation` en js/.
- Manual (staging con MaxMind activo): IP de otro pais en un subdominio -> aparece modal;
  "Quedarme" -> cookie y no reaparece; IP del mismo pais -> no aparece; raiz `/` no genera `/pt/`.

## Fuera de alcance
- Centralizar el patron `function_exists` (#7).
- Configurar MaxMind / consentimiento UE (ya activo; se decide en wp-admin).
- Specs: documentar la excepcion en specs/004 (doc del mantenedor, opcional).