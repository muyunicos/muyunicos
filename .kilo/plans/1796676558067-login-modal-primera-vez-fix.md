# Fix — El modal de login dice "Primera vez por aquí" a un usuario existente

## Síntoma y causa raíz

Flujo actual: paso 1 toma el texto y llama a `?wc-ajax=mu_check_user`
(`js/modal-auth.js:177-231`, `inc/auth-modal.php:185-196`). Si la respuesta no es
un "existe" explícito, el JS muestra el paso de registro.

Dos defectos se combinan:

1. **Nonce vencido en HTML cacheado (causa principal).** El nonce se incrusta en el
   HTML vía `wp_localize_script` (`functions.php:44-59`) y las páginas de invitado
   las cachea LiteSpeed. Cuando el nonce expira, `check_ajax_referer()` mata la
   petición con `-1`/403. `?wc-ajax=` define `DOING_AJAX` (WC `define_ajax`, hook
   `init` p0), así que el body es literalmente `-1`; `JSON.parse("-1")` devuelve el
   número `-1`, `response.success` es `undefined` (falsy) y el JS cae en el `else`
   → muestra "Primera vez por aquí" + campo email (`js/modal-auth.js:204-223`).
   Este mismo patrón (nonce horneado en HTML cacheado) ya está documentado y
   resuelto para el endpoint de país en `.kilo/plans/1795999160410-...`.

2. **Lookup demasiado literal (causa secundaria).** `mu_check_user_exists` sólo
   prueba `get_user_by('email')` o `get_user_by('login')` con el texto tal cual
   (`inc/auth-modal.php:187-188`). El registro guarda el username ya pasado por
   `sanitize_user()` (`inc/auth-modal.php:221`), así que un username con espacios,
   acentos o caracteres recortados puede no encontrarse al tipearlo igual. El
   login luego usa el texto crudo (`state.user`), repitiendo el desajuste.

El JS además no distingue un error de protocolo (`-1`, HTML, 403) de un "no
existe" legítimo, y por eso el fallo se disfraza de "primera vez".

## Supuesto a verificar en Fase 0

Se asume que la cuenta es un **usuario WordPress** (aparece en WP → Usuarios). Si
sólo existe como **pedido de invitado** (email en pedidos, sin usuario), este fix
no la crea: requiere un flujo aparte (reclamar cuenta), fuera de alcance.

## Decisiones

1. `mu_check_user` es de **sólo lectura**: quitarle el nonce (mismo criterio que el
   endpoint de país), añadir guarda `mu_is_bot()` y rate limit con el helper ya
   existente `mu_ajax_rate_limit_check()` (`functions.php:285`).
2. Mantener nonce (CSRF) en login, registro y reset, pero obtenerlo **fresco por
   AJAX** al abrir el modal. Endpoint nuevo `mu_auth_nonce` (sólo lectura), porque
   el HTML cacheado nunca puede garantizar un nonce vigente.
3. Canonicalizar el lookup y devolver `user_login`; el JS lo usa para el login.
   Nada de buscar por `display_name` (ambiguo y facilita enumeración).
4. El JS sólo avanza a registro con un contrato explícito
   (`success === true` y `data.exists === false`). Cualquier otra respuesta
   (no-JSON, `-1`, error HTTP) muestra un mensaje accionable y no cambia de paso.

## Tareas (ordenadas)

### Fase 0 — Diagnóstico (sin cambios de código)

1. Reproducir con DevTools → Network → `?wc-ajax=mu_check_user`:
   - body `-1` / HTML / 403 → confirma nonce vencido.
   - body `{"success":true,"data":{"exists":false}}` → confirma desajuste de datos:
     anotar en WP → Usuarios el `user_login`, `user_email` y `display_name` exactos.
2. Comparar con una URL con cache-buster o tras purgar la caché: si ahí funciona,
   confirma caché + nonce.
3. Confirmar que la cuenta es usuario WP y no sólo pedido de invitado.

### Fase 1 — Backend (`inc/auth-modal.php`)

4. Nuevo helper `mu_auth_find_user( $input )`:
   - `trim`, `wp_unslash`, descartar vacío.
   - si `is_email()` → `get_user_by('email')`.
   - si no → `get_user_by('login')`.
   - fallbacks si sigue sin aparecer: `sanitize_user($input)` y
     `sanitize_user($input, true)` (por si el registro lo transformó).
   - devolver `WP_User|false`.
5. `mu_check_user_exists()` (`:185-195`):
   - quitar `check_ajax_referer`.
   - guarda `if ( function_exists('mu_is_bot') && mu_is_bot() ) wp_send_json_error(...)`.
   - rate limit opcional `mu_ajax_rate_limit_check('mu_check_user', 20, 60)`.
   - validar que `$_POST['user_input']` sea string; responder
     `exists`, `display_name` y `user_login` (canónico).
6. Nuevo handler `mu_auth_nonce_endpoint()` en `wc_ajax_mu_auth_nonce`:
   - sin nonce; guarda `mu_is_bot()`; `wp_send_json_success([ 'nonce' => wp_create_nonce('mu_auth_nonce') ])`.
7. Endurecer mutadores (`:198-267`):
   - leer `$_POST[...] ?? ''` y verificar `is_string()` antes de sanitizar (evita
     warnings que rompan el JSON).
   - `mu_handle_login`: aceptar `user_login` canónico resuelto por
     `mu_auth_find_user` (permite email y username ya normalizado).
   - `mu_handle_register`: comprobar `username_exists()` antes de crear y devolver
     "Ese usuario ya existe. Probá iniciar sesión." (hoy el error sale genérico).

### Fase 2 — Frontend (`js/modal-auth.js`)

8. Estado: `state.login` (login canónico) y `state.nonce` (inicial desde
   `muAuthData.nonce` si existe; fallback).
9. `utils.fetchNonce()`: llama a `mu_auth_nonce` sin nonce, memoiza la promesa y
   guarda `state.nonce`. `modalManager.open()` lo dispara al abrir.
10. Refactor `utils.wcAjax` (`:90-119`):
    - esperar `fetchNonce()` antes de cada llamada (excepto el propio nonce);
    - `response.text()` + `JSON.parse` en try/catch;
    - validar `response.ok` y que el JSON sea objeto con `success` booleano;
    - si no cumple, rechazar con `err.userMessage` ("No pudimos conectar. Recargá
      la página e intentá de nuevo.") y refrescar nonce.
11. `handleContinue` (`:177-231`): transición sólo si
    `response.success === true && response.data && typeof response.data.exists === 'boolean'`.
    Guardar `state.login = response.data.user_login || userInput`. Cualquier otra
    respuesta → mensaje de error, sin avanzar.
12. `handleLogin` (`:236-267`): enviar `user_login: state.login`.
13. No tocar textos ni estilos; no cambiar el flujo social.

### Fase 3 — Validación

14. Lint: `php -l inc/auth-modal.php`, `php -l functions.php`,
    `node --check js/modal-auth.js`.
15. Simular nonce vencido: en DevTools, antes de abrir, setear
    `muAuthData.nonce = 'vencido'`; el modal debe funcionar igual (refresco).
16. Contratos AJAX:
    - `POST /?wc-ajax=mu_check_user` **sin nonce** con usuario existente →
      `{"success":true,"data":{"exists":true,"user_login":"..."}}`.
    - mismo con UA de bot (`curl -A GPTBot`) → `success:false`.
    - `POST /?wc-ajax=mu_auth_nonce` → nonce nuevo.
    - Respuestas no deben traer `X-LiteSpeed-Cache: hit` (WC envía `wc_nocache_headers`).
17. Flujo completo: usuario existente → contraseña → dentro; usuario nuevo →
    registro → cuenta creada; email/username/email con mayúsculas; reset envía.
18. Regresión: login social, auto-open desde `billing_email` en checkout y
    "Cambiar usuario"/"Volver".

### Fase 4 — Despliegue y rollback

19. Bump de `Version` en `style.css` (formato timestamp actual) para invalidar
    `modal-auth.js?ver=` en navegadores. Deploy sólo con pedido explícito (el push
    dispara el webhook del tema).
20. Tras deploy: Purge All de LiteSpeed y verificar en una URL cacheada que el
    modal resuelve un usuario existente.
21. Rollback: revertir `inc/auth-modal.php`, `js/modal-auth.js` y `functions.php`
    (si se tocó), bump de versión y purga.

## Riesgos

- **Enumeración de usuarios** al quitar el nonce de `mu_check_user`: ya existía;
  se mitiga con `mu_is_bot()` + rate limit. No añadir más datos que
  `display_name`/`user_login`.
- **Endpoint de nonce público**: es barato; guarda anti-bot. No muta estado.
- **Caché**: el HTML cacheado seguirá trayendo un nonce viejo como fallback; sólo
  se usa si falla el refresco. El refresco es la fuente real.
- **Si la cuenta es de invitado** (sin usuario WP), el fix no la crea; hay que
  definir un flujo de reclamo por separado.

## Fuera de alcance

- Reclamar cuentas de pedidos de invitado.
- Cambios en Nextend Social Login / login social.
- Política de contraseñas o bloqueo por fuerza bruta.
- Warning preexistente `[DOM] Multiple forms` del `form#mu-auth-form`.