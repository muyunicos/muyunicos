# Cierre del incidente de checkout: caché 404/500 y error de pago

## Contexto y objetivo

Un cliente recibió el error genérico de WooCommerce al pagar:

> Se produjo un error al procesar tu pedido. Comprueba si hay cargos en tu método de pago y revisa tu historial de pedidos antes de volver a realizar el pedido.

Ese texto lo imprime `checkout.min.js` cuando el POST `?wc-ajax=checkout` devuelve `result: failure` sin mensajes, o cuando la respuesta HTTP falla o no es JSON válido (warning/notice PHP impreso, 500, timeout). No es un rechazo de tarjeta.

Durante la investigación se confirmaron dos defectos colaterales en producción:

1. LiteSpeed servía 404 cacheados en URLs localizadas (`/es/carrito/`, `/es/finalizar-compra/`), incluidos los generados por el fast-exit de bots. Evidencia: `x-mu-bot-404: fast-exit` + `x-litespeed-cache: hit` a un Chrome normal.
2. La validación del WhatsApp opcional bloqueaba el checkout cuando el campo quedaba con el prefijo automático `"+54 "`.

Además, un 404 normal de una URL aleatoria se cacheaba 3600 s (`X-LiteSpeed-Cache-Control: public,max-age=3600` en el primer request, `X-LiteSpeed-Cache: hit` en el segundo), lo que demostró que el `no-cache` de prioridad 5 del tema era sobrescrito por el plugin.

Objetivo del plan: cerrar el cacheo de 404/500, endurecer el checkout contra fallos silenciosos y diagnosticar con evidencia la causa del error de pago original.

## Decisiones tomadas

- Alcance: completo (caché + hardening + diagnóstico del pago).
- LiteSpeed: 404/500 TTL configurados en 0, pero en LSCWP 7.9.4 el `0` cae al TTL público (`604800`): `get_ttl()` lo trata como “sin valor”. Fijar **30** como cota hasta desplegar; la protección definitiva es la acción oficial `litespeed_control_set_nocache`.
- Mantener los dos cambios ya escritos en el working tree.
- Agregar defensa en código con la acción oficial de LiteSpeed, sin depender solo de la configuración.
- No commit, push, deploy ni pedidos reales sin autorización explícita.

## Estado actual del working tree

Sin commitear (2 archivos, +8/−1):

- `inc/compat-litespeed.php`
  - `mu_litespeed_bot_404_fast_exit()`: agrega `X-LiteSpeed-Cache-Control: no-cache` (línea ~203).
  - `mu_litespeed_bot_tag_filter_redirect()`: agrega el mismo header al 301 por User-Agent (línea ~283).
- `inc/checkout.php`
  - `mu_validate_checkout()`: solo bloquea el WhatsApp si hay más de 6 dígitos (líneas ~395-397), alineado con `mu_sanitize_posted_data()`.

Verificado: `php -l` sin errores en ambos. No hay tests PHP; `tests/` solo contiene `galeria.test.js`.

## Tareas, en orden

### Fase 0 — Operación (humano, antes del deploy)

1. En LiteSpeed Cache → Caché → TTL, dejar:
   - 404 TTL = **30** (no 0: en 7.9.4 el 0 cae a 604800).
   - 500 TTL = **30** (mismo motivo).
   La acción `litespeed_control_set_nocache` del tema es la que evita el cacheo; el TTL 30 es solo la cota de seguridad.
2. Purgar **toda** la caché:
   - Barra de admin → LiteSpeed Cache → Purge All, o Toolbox → Purge → Purge All.
   - No asumir que guardar el TTL invalida entradas viejas.
3. Verificar que la purga y el TTL funcionaron (ver Fase 4). No continuar al deploy si `/es/carrito/` o `/es/finalizar-compra/` siguen devolviendo 404.

### Fase 1 — Deploy (requiere autorización explícita del usuario)

4. Desplegar el tema con los dos cambios actuales. El deploy dispara el webhook del tema; no ejecutarlo sin pedido explícito.
5. Purgar toda la caché **después** del deploy.
6. Confirmar que producción corre el commit desplegado y que los headers nuevos aparecen en la respuesta del fast-exit.

### Fase 2 — Hardening de código (implementación)

7. `inc/compat-litespeed.php`: sumar la acción oficial del plugin además de los headers crudos.
   - En `mu_litespeed_nocache_404()` (prioridad 5): `do_action( 'litespeed_control_set_nocache', 'mu: 404 transitorio' );` antes de los `header()`.
   - En `mu_litespeed_bot_404_fast_exit()`: misma acción antes del `exit`, manteniendo `X-LiteSpeed-Cache-Control: no-cache`.
   - En `mu_litespeed_bot_tag_filter_redirect()`: misma acción antes del `wp_redirect`.
   - Motivo: el plugin emite `public,max-age=...` después de la prioridad 5 y sobrescribe el header crudo; con TTL 0, además, cae al público (604800). La acción hace que el propio plugin emita `no-cache`; los headers crudos quedan como fallback.
8. `inc/checkout.php`: endurecer el teléfono.
   - Solo calcular dígitos si `is_string( $_POST['billing_phone'] )`; si es array, tratarlo como inválido/vacío sin cast que emita warning.
   - Mantener el umbral actual (≤6 dígitos se ignora, campo opcional) para no cambiar el comportamiento ya validado.
9. `js/checkout.js`: alinear el umbral del cliente con el servidor.
   - Cambiar `cleanDigits.length < 6` por `cleanDigits.length <= 6` para que la UI no marque error en un número que el servidor descarta. Cambio cosmético; no altera qué pedidos pasan.
10. `inc/products-core.php`: evitar warnings/fatales en creación de pedido.
    - `mu_core_save_order_meta()` (~línea 157): agregar guarda `is_array( $lines )` antes del `foreach`, igual que ya hace la versión de carrito (~línea 128).
    - `mu_core_set_cart_price()` (~línea 116): validar `isset( $cart_item['data'] ) && is_object( $cart_item['data'] ) && method_exists( $cart_item['data'], 'set_price' )` antes de `set_price()`.
11. `inc/flexible-price.php`: mismos guards.
    - `mu_flexible_price_apply()` (~línea 134): objeto/método antes de `set_price()`.
    - `mu_flexible_price_check_cart()` (~línea 193): objeto/método antes de `get_name()`.
12. `inc/orders-files.php`: corregir la rehidratación del item en el email de processing.
    - Línea ~266: `function_exists( 'WC_Order_Factory' )` siempre es falso (es una clase). Cambiar a `class_exists( 'WC_Order_Factory' )`, conservando el fallback al `$item` original.
13. Lint obligatorio: `php -l` en cada PHP tocado y `node --check js/checkout.js`.

### Fase 3 — Diagnóstico del error de pago original

14. Reunir evidencia del pedido del cliente:
    - ID de pedido (si existe), fecha/hora aproximada, subdominio y pasarela elegida (Mercado Pago, Tarjeta, PayPal o Transferencia).
    - WooCommerce → Pedidos: estado, notas, `date_paid`, total y método.
    - Panel de Mercado Pago: si hubo intención de pago/cargo; **no** reintentar ni cobrar.
15. Revisar logs en WooCommerce → Estado → Registros:
    - `fatal-errors-*.log` y PHP del hosting en la ventana del incidente.
    - Log de `woocommerce-mercadopago` si está disponible (activar debug solo el tiempo necesario).
    - Buscar warnings/notices/deprecations, no solo fatales: un warning impreso antes del JSON produce exactamente el mensaje genérico.
16. Si hay reproducción controlada:
    - Preferir staging con credenciales sandbox de Mercado Pago.
    - En producción, solo con autorización explícita y pedido de bajo monto con plan de reembolso; nunca como primer paso.
    - Capturar DevTools → Network → respuesta de `?wc-ajax=checkout`: status, `Content-Type` y primeros bytes (debe empezar con `{`, no con `<` ni `Warning:`).
17. Cerrar según evidencia:
    - Warning/notice/fatal PHP durante creación de pedido, líneas o email → corregir el hook identificado (los guards de Fase 2 cubren los candidatos ya detectados).
    - 5xx/timeout de Mercado Pago → credenciales, IPN, firewall/CDN o versión del plugin; no es un fix del tema.
    - 403/502 del CDN/WAF → infraestructura/Hostinger.
    - `result: failure` sin mensajes con gateway → agregar logging temporal en `woocommerce_checkout_process`/gateway para capturar la excepción real.

### Fase 4 — Validación

18. Caché:
    - Dos GET con UA Chrome a una URL 404 nueva (`/__ttl404-probe-<timestamp>/`): el segundo **no** debe traer `X-LiteSpeed-Cache: hit` ni `public,max-age=...`.
    - Igual para una URL 500 de prueba, si se puede generar sin afectar tráfico.
    - UA Chrome a `/es/carrito/` y `/es/finalizar-compra/`: deben resolver 301/200, no 404.
    - UA bot a una URL inexistente: 404 con `X-MU-Bot-404: fast-exit`, `X-LiteSpeed-Cache-Control: no-cache` y sin `hit`.
19. Checkout:
    - POST de validación con campos vacíos (`?wc-ajax=checkout`) → 200 `application/json` con notices; no debe crear pedido.
    - Teléfono vacío con `"+54 "` → ya no debe bloquear.
    - Teléfono inválido de 7+ dígitos → debe seguir bloqueando.
    - Prueba end-to-end en staging: pedido físico AR con envío y pedido digital; verificar pedido, email, archivos y redirección a Mercado Pago sandbox.
20. Post-deploy: confirmar en producción que el pago de prueba en staging y el flujo real devuelven JSON válido.

### Fase 5 — Rollout y rollback

21. Orden: TTL 404/500=30 → purga → deploy → purga → validación → diagnóstico del pago.
22. Rollback del tema: revertir los dos archivos originales y purgar; restaurar TTL 404=3600/500=600 solo si se necesita el comportamiento anterior.
23. Rollback de hardening: quitar las líneas `do_action( 'litespeed_control_set_nocache', ... )`; los headers crudos y el TTL siguen protegiendo.

## Archivos afectados

- `inc/compat-litespeed.php` (headers actuales + acción oficial).
- `inc/checkout.php` (validación de WhatsApp + guard `is_string`).
- `js/checkout.js` (umbral `<= 6`, cosmético).
- `inc/products-core.php` (guards de `display_lines` y `data`).
- `inc/flexible-price.php` (guards de `data`).
- `inc/orders-files.php` (`class_exists` de `WC_Order_Factory`).

## Riesgos

- TTL 404/500=30 acota el daño, pero no sustituye la acción de nocache: con 0, LSCWP 7.9.4 cae al TTL público de 604800.
- Las entradas viejas siguen envenenadas hasta purgar; el TTL no las invalida.
- Habilitar la rehidratación real de `WC_Order_Factory` agrega lecturas de BD al email de processing; es el comportamiento previsto.
- El cambio de umbral JS a `<=6` solo afecta la señal visual; el servidor ya descarta esos números.
- No hay suite PHP automatizada: la validación es manual y con `php -l`.

## Fuera de alcance

- Refactor del módulo de checkout, actualización de WooCommerce/Mercado Pago, cambios de base de datos o infraestructura, y pagos reales sin aprobación.
- Cambiar la política de cacheo de 500 distinta de 0.
- Reproducir el pago en producción sin autorización y plan de reembolso.

## Evidencia recogida

- Producción: checkout clásico (WooCommerce 11.3.1), passarelas visibles: Mercado Pago 8.10.4 (preseleccionada), PayPal, Transferencia y Tarjeta. PHP 8.5.13.
- POST de validación con campos vacíos: 200, `application/json`, notices correctos; sin creación de pedido.
- 404 nuevo con 404 TTL=3600: primero `public,max-age=3600` + `miss`; segundo `hit`.
- Tras poner 404 TTL=0: primero `public,max-age=604800` + `miss`; segundo `hit`. En LSCWP 7.9.4, `get_ttl()` trata 0 como no definido y usa el TTL público; `check_error_codes()` no marca nocache si en ese instante el request aún no es cacheable.
- `/es/carrito/` y `/es/finalizar-compra/` ya resuelven 301/200 tras el cambio de TTL (entradas viejas purgadas/expiradas).
- `mu_litespeed_nocache_404` (prioridad 5) no impide el cacheo: el plugin emite `public,max-age=...` después.

## Preguntas abiertas

- ¿Existe el pedido del cliente? ID/hora/pasarela para cruzar logs.
- ¿Hay acceso a los logs de WooCommerce/PHP en producción o se reproduce en staging?
- ¿El usuario autoriza el deploy del tema y, si hace falta, un pedido de prueba de bajo monto?