# Plan — Modal de país: cache-safe, por visitante y a prueba de bots

## Contexto y encuadre
El modal de sugerencia de país es una **ayuda UX por visitante**: se muestra una
vez a quien entra a la tienda equivocada (su IP ≠ el país del subdominio) para
invitarlo a ir a su tienda. **No define nada de la tienda y no debe cachearse.**
Debe ser **a prueba de bots/indexadores** (un bot nunca debe verlo ni disparar
trabajo de geolocalización).

Estado actual (ya en `main`, commit `1ec9555`):
- El modal se inyecta **client-side** (`js/country-modal.js`) y la decisión IP la
  toma un endpoint AJAX `mu_ip_country` (`inc/geo.php`). Correcto: la decisión es
  por visitante y no se cachea.
- Problema: el config `muGeoData` se hornea en el HTML vía `wp_localize_script`
  e incluye un **nonce** (`inc/geo.php:778`). Ese HTML **sí lo cachea LiteSpeed**.
  El nonce expira (~12h) → `check_ajax_referer` (`inc/geo.php:434`) muere → el
  modal deja de aparecer en páginas cacheadas viejas. Éste es el caveat a resolver.

## Decisiones
1. **Quitar el nonce del endpoint `mu_ip_country`.** Es de **solo lectura** (devuelve
   el país por IP del propio visitante; no muta estado ni expone datos de terceros).
   Así el config cacheado deja de tener un dato time-sensitive y el modal funciona
   siempre, sin depender de la caché.
2. **A prueba de bots**: el endpoint añade guarda `mu_is_bot()` (ya existe en
   `inc/compat-litespeed.php`) y responde error sin hacer geolocalización. Los bots
   no ejecutan JS, así que nunca ven el modal; la guarda evita que rastreadores
   golpeen `admin-ajax` y hagan trabajo de MaxMind.
3. **Idioma del mensaje = idioma del país del visitante (por IP)**, no el de la
   página. Escenario objetivo: visitante en `us.` (página en inglés) detectado en
   Brasil → mensaje en **portugués**. Es cache-safe porque el idioma es un dato
   **estático por país** (va en el config cacheado junto al mapa de países); lo
   único por-visitante es *qué país* (lo resuelve el AJAX). Se añade `lang` a cada
   país del `countries_map` y el JS elige `i18n[lang]` del país destino (IP).
4. **Sin render server-side del modal** (ya no existe): nada que un bot pueda ver en
   el HTML cacheado.

## Tareas (ordenadas)
1. `inc/geo.php` — `mu_ip_country_endpoint()` (~L432-445):
   - Eliminar `check_ajax_referer( 'mu-geo-refresh', 'nonce' );`.
   - Añadir al inicio: `if ( function_exists( 'mu_is_bot' ) && mu_is_bot() ) { wp_send_json_error( [ 'message' => 'bot' ] ); }`.
   - Actualizar el docblock: endpoint público de solo lectura, cacheado por IP en
     transient, con guarda anti-bot.
2. `inc/geo.php` — `mu_country_modal_enqueue()` (~L757-780):
   - Añadir `'lang' => $data['lang']` a cada entrada de `$countries_map`.
   - Pasar el **mapa i18n completo** (es/pt/en) en `i18n` en vez de un solo idioma:
     usar un helper `muyu_country_modal_i18n_map()` (nuevo, devuelve el array
     completo) o inline. Quitar `'nonce' => wp_create_nonce( 'mu-geo-refresh' )`.
     (currentHost, countries, ajaxUrl, ipEndpoint siguen cache-safe por host+path.)
3. `js/country-modal.js`:
   - `fetchIpCountry()` (~L64-67): dejar de enviar `&nonce=` (el endpoint ya no lo
     exige). Mantener `action=mu_ip_country`.
   - `buildModal()` (~L120-160): elegir `var i18n = (CFG.i18n && CFG.i18n[target.lang]) || CFG.i18n.es || {...}`; usar `i18n.title/question/stay`. `target.lang`
     es el idioma del país por IP (el que invita), no el de la página.
4. (Opcional, si se quiere "una sola vez" estricta) `js/country-modal.js`: al
   cerrar con X / overlay / Esc (no solo "Quedarme"), fijar la cookie
   `muyu_stay_here` (mismo dominio `.muyunicos.com`, 1 año) para no re-mostrar.
   Decisión por defecto: **incluir**, porque el enunciado dice "lo ve una vez".
5. Verificación wpLingua (sin cambios de código): confirmar que los textos del
   modal (`muyu_country_modal_i18n_map`) son literales (no pasan por gettext) y que
   wpLingua no reescribe scripts inline. El idioma lo decide `target.lang` (país por
   IP), no `muyu_get_current_language()`.

## Riesgos y mitigaciones
- **Endpoint sin nonce**: queda público. Mitiga: es lectura del país del propio
  caller, sin PII de terceros; el transient por IP (`muyu_get_ip_country`) cachea
  1 día; guarda `mu_is_bot()` corta crawlers. Riesgo residual bajo.
- **Config cacheado**: sin nonce, todo `muGeoData` depende solo de host+path/idioma
  → cache-safe por subdominio y por URL.
- **Comportamiento "una vez"**: si se omite la tarea 4, el modal reaparece tras
  cerrar con X (no con "Quedarme"). Mitigado incluyendo la tarea 4.

## Validación
- `php -l inc/geo.php` y `node --check js/country-modal.js`.
- `php tests\precios-dominio.harness.php` (debe seguir 56 OK / 0 FAIL; el harness
  ya no referencia el nonce).
- Manual con curl: `POST /wp-admin/admin-ajax.php` con `action=mu_ip_country` **sin
  nonce** → `{success:true,data:{country:".."}}`.
- Manual con UA de bot (p. ej. `curl -A "GPTBot" ...`) → `{success:false}` sin
  geolocalización.
- Prueba de caché: visitar una página, esperar >12h (o forzar purge/re-cache) y
  confirmar que el modal sigue apareciendo (antes fallaba por nonce expirado).
- Idioma: en `us.` (página en) con IP de Brasil → mensaje en **pt**; en `br.`
  (página pt) con IP de US → mensaje en **en**; con IP del mismo país → sin modal.
  Verificar que no haya doble traducción (los textos son literales, no gettext).

## Fuera de alcance
- Caché del propio modal (explícitamente no se cachea).
- El warning `[DOM] Multiple forms` del `form#mu-auth-form` (preexistente, markup
  del modal de login) y los logs de GSI/FedCM (externos al tema).