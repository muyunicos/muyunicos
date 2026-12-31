# Plan: nonce vencido en `/cotizador/` (`motor:nonce:invalido`)

## Diagnóstico

Producción muestra `No pudimos leer tus ideas guardadas (motor:nonce:invalido)`.
No es un fallo del endpoint de ideas: `PMU_Cotizador::handle()` rechaza el `_wpnonce`
antes de entrar a `op=listar` (`personalizador-pdf/inc/class-pmu-cotizador.php:985-988`).

Causa raíz:

- El tema inyecta un nonce **en el HTML renderizado** desde el shortcode:
  `inc/cotizador.php:88-89` (`mu_cotizador_puente()` → `wp_create_nonce('personalizador_pdf_vista_previa')`).
- `/cotizador/` es una página cacheada por LiteSpeed Cache. El HTML cacheado
  conserva `WP_STICKER_DATA.pmu.nonce`; cuando el nonce vence (o se sirve HTML
  cacheado de otro estado de login), el bundle sigue mandando el mismo valor.
- `calculadora/src/core/wp.ts:66` expone `PMU_NONCE` como constante de módulo; no hay
  forma de renovarlo. Los POST de `useClientIdeas`, `useCotizadorPdf` y
  `DesignFields` lo copian tal cual.
- El tema ya resolvió este mismo patrón dos veces: `mu_onetap_nonce` (`inc/one-tap.php:85-93`)
  y `mu_auth_nonce_endpoint()` (`inc/auth-modal.php:263-270`) piden un nonce fresco
  por `admin-ajax.php`/`wc_ajax` porque `admin-ajax` no pasa por LiteSpeed.

No se debe desactivar la validación de nonce en el servidor ni aceptar nonces
vencidos; la solución es renovar el nonce por un endpoint no cacheado y reintentar
una sola vez.

## Decisión

- Endpoint canónico **en el plugin** (`wp_ajax_pmu_nonce` + `wp_ajax_nopriv_pmu_nonce`):
  devuelve `wp_create_nonce('personalizador_pdf_vista_previa')` con `nocache_headers()`.
  Es el mismo nonce que ya emiten la ficha y el cotizador; no entrega datos ni permisos
  nuevos (equivale al nonce que ya viaja en el HTML). Guardar bots con `mu_is_bot()` si existe.
- El tema expone `nonceAction: 'pmu_nonce'` en `WP_STICKER_DATA.pmu` (junto a `ajaxUrl`).
  `ajaxUrl` ya existe.
- En `calculadora`, convertir el nonce en un **valor mutable de sesión** en `src/core/wp.ts`:
  `getPmuNonce()`, `refrescarPmuNonce()` (deduplicado: una sola promesa en vuelo) y un
  wrapper `pedirPmuConNonce(url, crearCuerpo)` que hace el POST y, si responde
  `{success:false, data:'motor:nonce:invalido'}`, refresca el nonce y **reintenta una vez**.
  Al refrescar actualiza `PMU_TIENDA.nonceVistaPrevia` y `WP_STICKER_DATA.pmu.nonce` para
  los módulos diferidos del plugin.
- No hacer un bypass total de caché de `/cotizador/` como fix principal: el endpoint
  fresco resuelve también pestañas abiertas >24h y HTML cacheado con login distinto.
  (Opcional defensivo: confirmar que `admin-ajax.php` no está cacheado; el endpoint envía
  cabeceras `no-store`.)

## Tareas ordenadas

### 1. Plugin `personalizador-pdf`

- `personalizador-pdf.php`:
  - Registrar en el constructor:
    `wp_ajax_pmu_nonce` y `wp_ajax_nopriv_pmu_nonce` → `handle_nonce_vista_previa()`.
  - Implementar `handle_nonce_vista_previa()`:
    - si `function_exists('mu_is_bot') && mu_is_bot()` → `wp_send_json_error(['message' => 'No disponible.'], 403)`;
    - `nocache_headers()`;
    - `wp_send_json_success(['nonce' => wp_create_nonce('personalizador_pdf_vista_previa')])`.
  - No mover ni debilitar `PMU_Cotizador::handle()`.
- Tests:
  - Extender `tests/cotizador-contrato.test.js` (o `tests/texto_puente.php`) para verificar
    que el endpoint está registrado y que devuelve un nonce no vacío con action
    `personalizador_pdf_vista_previa`. En `texto_puente.php` hay stubs de
    `wp_create_nonce`/`wp_send_json_success`; usar el patrón de la fase `nonce`.
  - `php -l personalizador-pdf.php`.

### 2. Tema `muyunicos`

- `inc/cotizador.php` (`mu_cotizador_puente()`): agregar
  `'nonceAction' => 'pmu_nonce'` al array del puente.
- Test: agregar check en `tests/cotizador-assets.js` o `tests/galeria.test.js` de que
  `mu_cotizador_puente()` incluye `nonceAction` y que el endpoint del plugin usa el mismo
  nombre de acción (`pmu_nonce`) y el mismo nonce (`personalizador_pdf_vista_previa`).
- No bump de versión extra aquí salvo que ya corresponda al deploy del tema; recordar
  purgar LiteSpeed tras desplegar.

### 3. Calculadora `calculadora`

- `src/core/wp.ts`:
  - Cambiar `export const PMU_NONCE` por valor mutable interno + `export function getPmuNonce()`.
  - Leer `nonceAction` de `WP.pmu?.nonceAction || 'pmu_nonce'` y agregarlo al tipo
    `WpStickerData['pmu']`.
  - `PMU_DISPONIBLE`: permitir `PMU_AJAX` como vía de recuperación si falta nonce inicial:
    `!!(PMU_BASE && (PMU_POST || PMU_AJAX) && (inicial || PMU_AJAX))`.
  - Implementar `refrescarPmuNonce()`: POST `FormData` (`action=pmu_nonce`) a `PMU_AJAX`,
    `credentials: 'same-origin'`, `cache: 'no-store'`; parsear
    `data.nonce`; deduplicar con promesa en vuelo; actualizar el valor del módulo,
    `window.PMU_TIENDA.nonceVistaPrevia` (si existe) y `window.WP_STICKER_DATA.pmu.nonce`.
    Si falla, devolver el nonce anterior y permitir que el error original fluya.
  - Implementar wrapper genérico `pedirPmuConNonce(url, crearCuerpo)`:
    - construye `FormData` con `getPmuNonce()`;
    - `fetch` y parseo JSON;
    - si `json.data === 'motor:nonce:invalido'`: `await refrescarPmuNonce()`,
      reconstruir cuerpo con el nonce nuevo y reintentar **una sola vez**;
    - devolver `{ ok, json }` (o `json` parseado) para que cada caller conserve sus
      mensajes de error actuales (`cotizador:respuesta:invalida`, etc.).
- Reemplazar los POST duplicados por el wrapper:
  - `src/hooks/useClientIdeas.ts:60-85` (`post` de ideas/historial/favorito/borrar).
  - `src/hooks/useCotizadorPdf.ts:27-47` (`post` de mockups/pdfs).
  - `src/components/DesignFields.tsx:101-156` (subida `personalizador_pdf_subida` y
    `guardarMockup`; ambos usan `PMU_NONCE` y deben renovar/reintentar).
- `src/hooks/usePmuAssets.ts`:
  - `inyectarContexto()` debe usar `getPmuNonce()` en vez de la constante importada;
  - el contexto inyectado debe incluir/actualizar `nonceVistaPrevia` cuando se refresque;
  - revisar que los módulos diferidos del plugin (`biblioteca-pmu.js`, etc.) reciban el
    nonce renovado (el refresco actualiza `window.PMU_TIENDA.nonceVistaPrevia`; la
    biblioteca cachea config 5 min, así que si ya se abrió antes del refresco puede
    necesitar invalidación; como mínimo el flujo normal de carga inicial refresca antes
    de abrir el paso de diseño).
- Mejorar el mensaje visible si tras el reintento sigue fallando: traducir
  `motor:nonce:invalido` a un aviso accionable (p. ej. recargar), sin mostrar el código
  crudo si no se desea; mantener el error técnico en consola.
- Tests:
  - Agregar test con `fetch` mockeado (módulo/archivo nuevo de test o extensión del runner)
    verificando:
    1. primer POST responde `motor:nonce:invalido` → llama endpoint `pmu_nonce` → reintenta
       una vez con el nonce nuevo y devuelve éxito;
    2. dos llamadas concurrentes comparten un solo `refrescarPmuNonce()`;
    3. un error distinto (`cotizador:inactivo`, error de red) no dispara refresh ni reintento;
    4. si el endpoint falla, no hay loop infinito y se propaga el error original.
  - `npm run typecheck` y `npm test`.
  - `npm run build` y `npm run pub:tema` (actualiza `muyunicos/assets/...` y
    `assets/guardar_datos.php` no cambia).

### 4. Validación y despliegue

- PHP: `php -l` de archivos tocados del plugin; ejecutar la fase de tests que cubra el
  endpoint y las suites existentes (`node tests/cotizador-contrato.test.js`).
- Tema: `node tests/cotizador-assets.js`, `node tests/galeria.test.js`.
- Calculadora: `npm run typecheck`, `npm test`, `npm run build`, `npm run pub:tema`.
- Desplegar los tres repositorios (plugin primero, luego tema y bundle del cotizador) y
  purgar la caché de LiteSpeed de `/cotizador/` y de la ficha de producto (el bundle y
  `WP_STICKER_DATA` fueron cacheados con versiones viejas: la consola de producción
  mostraba `3.7.5.1798589273` y `calculadora_stickers.js?ver=1798597370`).
- Verificación manual en producción:
  - En `/cotizador/`, la tira de ideas carga sin `motor:nonce:invalido` y
    `op=listar`/`op=historial` responden `success:true`.
  - Con un nonce viejo simulado (o HTML cacheado antes de vencer), la red muestra un
    único POST fallido, un único POST a `admin-ajax.php?action=pmu_nonce`, y el reintento
    correcto; no hay tormenta de reintentos.
  - Un pedido con `_calculator_order_code` y otro con solo `_calculator_description`
    siguen mostrando lo del plan anterior.

## Riesgos / notas

- No guardar el nonce en `localStorage` ni en variables globales persistentes: es por
  usuario y tiene vencimiento.
- El endpoint de nonce es público a propósito (igual que el nonce embebido en el HTML);
  no debe devolver datos del usuario ni aceptar parámetros que cambien su acción.
- Si el endpoint no está desplegado todavía, el bundle mantiene el error original al
  reintentar: verificar orden de deploy o purgar caché del plugin.
- Los módulos JS del plugin que no pasan por el bundle (`biblioteca-pmu.js`, `tienda.js`)
  comparten el mismo nonce; el refresco actualiza `PMU_TIENDA`, pero si se detecta el
  mismo error en la ficha de producto, aplicar el mismo patrón de refresco+retry en esos
  módulos (fuera del alcance mínimo de este arreglo).