# Etiquetas v2 — plan de ajustes post-revisión

Origen: revisión completa de la implementación v2 (`inc/addon-etiquetas-v2.php`, `js/addon-etiquetas-v2.js`, `css/product-builder-v2.css`, `tests/etiquetas-v2.test.js`). Se aprueban los 8 hallazgos. No tocar `inc/addon-etiquetas.php`, `js/addon-etiquetas.js`, `inc/products-core.php` ni `inc/addon-nombre.php`. Mantener el flag `mu_etiquetas_v2_modo` en `off` hasta cerrar QA y canary.

## Decisiones cerradas

- `aplicar()` debe resetear la v1 **solo cuando haga falta**, no en cada cambio de cantidad/texto.
- El modo v1 distinto de `personalizar` es siempre no representable para el asistente (aun con `packQty = 0`).
- Todo texto visible de la v2 (incluidos badges/eyebrow/ayudas) pasa a `>= 16px`.
- Los estados visuales del body quedan: `mu-v2-ready` (panel v2 visible) o `mu-v2-detalle` (v1 visible + retorno al asistente). Son mutuamente excluyentes.
- La purga de caché normaliza IDs guardados como array o string y también cubre borrado de options.
- El precio del vinilo se muestra desde `MU_Config.extras_definitions.vinilo.precio` (no hardcodear).

## Tareas ordenadas

### Fase A — Adapter v1/estado (puntos 1 y 4)

1. **Reset condicional de v1 en `js/addon-etiquetas-v2.js`**
   - Agregar función pura `necesitaResetV1(prevState, snapshot)` y exponerla en `puro`:
     - `true` si `prevState.mode` no es `personalizar` (o `packQty > 0` / algún `packRopa[k].qty > 0`).
     - `true` si algún ítem previo con `qty > 0` no existe en `snapshot.items`.
     - `true` si un ítem conservado pierde alguna clave de `extras` respecto de las que tenía el estado previo.
     - `false` en el resto (cambio de qty, material, corte, materias, texto o alta de ítem).
   - En `aplicar()` (`js/addon-etiquetas-v2.js:924-930`), tomar `var prev = global.MU.state;` antes de armar el snapshot y:
     - llamar `MU.resetStateGlobal()` solo si `necesitaResetV1(prev, snap)`;
     - siempre `MU.restoreState(snap)` y `MU.calculate()`;
     - mantener `sincronizarControlesV2()`.
   - Motivo: evita el `jQuery('input[type="checkbox"]').prop('checked', false)` global y las colas `slideUp/slideDown` de v1 en cada interacción (`js/addon-etiquetas.js:195-205`, `:249-256`).

2. **Modo no-personalizar en `resincronizarDesdeMu()`**
   - Antes de `tieneItemsMu()`, si `MU.state` existe y `(MU.state.mode || 'personalizar') !== 'personalizar'`:
     - tratar como no representable: `modoDetalle = true; salirV2(false); mostrarVolver(); mostrarNoRepresentable(); return false;`.
     - Esto cubre `super_pack` con `packQty = 0` y cualquier modo ajeno, en vez de re-aplicar un preset v2 encima.
   - Dejar el camino de estado `personalizar` vacío como está (preserva etapa/preset según corresponda).

### Fase B — Purga de caché (punto 2)

3. **Normalización de IDs y hooks de borrado en `inc/addon-etiquetas-v2.php`**
   - Crear `mu_etiquetas_v2_normalizar_ids($valor)`: acepta array o string separado por comas, aplica `absint`, filtra y devuelve únicos.
   - Reutilizarla en `mu_etiquetas_v2_ids()`.
   - En `mu_etiquetas_v2_on_ids_change()` y el callback de `add_option_`, normalizar `$old_value` y `$value` con el helper antes de unirlos. Mantener: si `mu_etiquetas_v2_modo() === 'all'` → `purge_all`; si no, purgar URLs del union.
   - Agregar hooks `delete_option_mu_etiquetas_v2_modo` y `delete_option_mu_etiquetas_v2_ids` que hagan purga total (`mu_etiquetas_v2_purge_para_ids([], true)`), por ser evento único y evitar páginas cacheadas con v2 retirada. (Si se confirma la firma de `delete_option_{$option}` con el valor viejo, opcionalmente se puede usar el helper de IDs; purga total es aceptable y segura.)

### Fase C — CSS / accesibilidad / estado visual (puntos 3, 6 y 7)

4. **Subir todo texto de v2 a `>= 16px` en `css/product-builder-v2.css`**
   - Llevar a `16px` (o más) los `font-size` actuales de 11–15px, incluidos:
     - `.mu-v2-preview-eyebrow` (11), `.mu-v2-nota` (14), `.mu-v2-aviso` (15),
     - `.mu-v2-etapa-copy` (13),
     - `.mu-v2-line-presentacion` / `.mu-v2-line-uso` / `.mu-v2-line-meta` (13–14), `.mu-v2-line-status` (12),
     - `.mu-v2-units` / `.mu-v2-hint` / `.mu-v2-vacio` (12–14),
     - `.mu-v2-options-legend` / `.mu-v2-option-note` / `.mu-v2-option-help` / `.mu-v2-opcion-texto` / `.mu-v2-price-badge` (12–15),
     - `.mu-v2-mas-sugerencia` (14), `.mu-v2-total-label` y `.mu-v2-ahorro-*` (13), `.mu-v2-volver-aviso` (14).
   - Ajustar padding/line-height de badges si hace falta para que no desborden en 360–430px.

5. **Clase de estado `mu-v2-detalle` y scope CSS**
   - En JS:
     - `entrarReady()`: `body.classList.add('mu-v2-ready')` y `remove('mu-v2-detalle')`.
     - `entrarDetalle()` / `elegirYo()` / fallo de representabilidad: `remove('mu-v2-ready')` y `add('mu-v2-detalle')`, mostrar volver.
     - `salirV2(ocultarRetorno)`: siempre quitar `mu-v2-ready`; si `ocultarRetorno === true` quitar también `mu-v2-detalle` y ocultar volver; si es `false` agregar `mu-v2-detalle`.
     - `volverAlAsistente()` exitoso / `reiniciarYVolver()`: al volver a `mu-v2-ready`, quitar `mu-v2-detalle`.
   - En CSS:
     - Selectores del retorno (`mu-v2-volver-wrap`, `mu-v2-btn-volver`, `mu-v2-btn-reset`, aviso) bajo `body.mu-v2-detalle ...`.
     - `:focus-visible` y `[hidden]` incluir ambos scopes (`body.mu-v2-detalle .mu-v2-volver-wrap [hidden]`).
     - Los controles internos del panel (`.mu-v2-btn-sec`, etc.) quedan bajo `.mu-v2 ...`.
     - Verificar que no queden selectores de nivel superior `.mu-v2-volver-wrap` ni `.mu-v2-btn-*` sueltos.

6. **Aviso de materias nace oculto**
   - En `crearOpcionesLinea` (`js/addon-etiquetas-v2.js:592-596`) setear `avisoMat.hidden = true` al construir. La sincronización posterior lo muestra solo si `st.materias && texto vacío`.

### Fase D — Vinilo con recargo visible (punto 5)

7. **Badge de precio en el radio de vinilo**
   - En la construcción de radios de material (`js/addon-etiquetas-v2.js:524-548`), cuando `matKey === 'vinilo'` y `precioExtra('vinilo') > 0`, agregar dentro del `<label>` un `span.mu-v2-price-badge` con `'+ ' + dinero(precioExtra('vinilo')) + '/u'`.
   - Mantener el texto “Vinilo (agua fría)” y la nota de cuidado; no duplicar precios en PHP.

### Fase E — Tests y QA (punto 8)

8. **Ampliar `tests/etiquetas-v2.test.js`**
   - Tests puros de `necesitaResetV1`:
     - estado vacío/presete inicial → `false`;
     - qty/material/corte/materias/texto con mismas claves → `false`;
     - desactivar línea o cambiar etapa → `true`;
     - estado previo `super_pack` (incluido `packQty = 0`) → `true`;
     - extra previo ausente en el nuevo snapshot → `true`.
   - Test de `mapearEstadoMu` con `mode: 'super_pack', packQty: 0` → `ok === false`.
   - Asserts estructurales: helper `mu_etiquetas_v2_normalizar_ids` usado por `mu_etiquetas_v2_ids` y ambos handlers; hooks `delete_option_*` presentes; `avisoMat.hidden = true`; vinilo usa `precioExtra('vinilo')`.
   - Escaneo CSS: dentro de selectores v2/volver no debe haber `font-size` en px menor a 16; selectores del retorno scopeados bajo `body.mu-v2-detalle`.
   - **Anti-drift de config PHP:** agregar harness `tests/etiquetas-v2-config.php` (stubs mínimos de WP: `ABSPATH`, `mu_core_is_active`, `add_action`, `add_filter`, `apply_filters`, `get_option`, `has_action`, `do_action`, `taxonomy_exists`; requiere el módulo y devuelve `mu_etiquetas_v2_get_config()` en JSON). Desde el test Node, si `php` está disponible, spawnearlo y comparar contra el fixture: `lineas[].item/unidades/material_default/corte/materias`, y etapas `etapas[slug].lineas[id]` (activa/qty/min/material/hint); si `php` no está, avisar skip explícito.

9. **Puerta de navegador (`tests/etiquetas-v2.browser.js`, opcional pero aprobada)**
   - Seguir patrón `tests/galeria.browser.js`: `pendiente()` si no está Chrome o el lab no responde.
   - Precondición externa: producto de etiquetas con flag v2 activo (`ids` o `all`) en el lab.
   - Cubrir:
     - Jardín default: total/“Detalle”/2x1.5 de ropa;
     - stepper, material papel↔vinilo, corte, materias vacío/con texto;
     - “Ver y ajustar” ida/vuelta y caso no representable (Super Pack) con aviso/reiniciar;
     - variable: sin variación, digitales oculta v2, impresas la muestra, alternancia preserva estado;
     - preview con `<script>` y nombre con acentos;
     - fallo JS v2 (bloquear `js/addon-etiquetas-v2.js`) deja v1 visible/comprable;
     - viewport 390px sin scroll horizontal, total sticky sin tapar CTA, foco/teclado.
   - Si el lab no está disponible, ejecutar el checklist manual de la sección 6 del plan original y registrar resultado.

## Validación final (implementación)

- `php -l inc/addon-etiquetas-v2.php` y `php -l functions.php`.
- `node --check js/addon-etiquetas-v2.js` (y `node --check tests/etiquetas-v2.browser.js` si se crea).
- `node tests/etiquetas-v2.test.js` en verde (incluye checks nuevos).
- `node tests/galeria.test.js` en verde.
- `php tests/etiquetas-v2-config.php` válido y comparado por el test Node.
- QA manual/browser según checklist; confirmar flag `off` por defecto y no commit/push sin pedido explícito.

## Riesgos / notas

- No modificar `js/addon-etiquetas.js` ni `inc/addon-etiquetas.php`: todo el arreglo va en v2.
- El reset condicional debe probarse especialmente al cambiar etapa y al desactivar/reactivar líneas; si se omite un caso, puede quedar UI residual de v1 en “Ver y ajustar”.
- La purga con LiteSpeed debe probarse como visitante deslogueado; el fallback `litespeed_purge_all` cubre ausencia de `litespeed_purge_url`.
- Rollback: `mu_etiquetas_v2_modo = off` + purga.