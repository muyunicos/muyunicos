# Plan: soluciones a los hallazgos del cargador de imágenes

## Objetivo

Corregir los hallazgos de la auditoría del cargador de imágenes en el plugin
`C:\Users\Jonatan\Documents\GitHub\personalizador-pdf` (repo hermano) y un ajuste
menor de UX en el tema `muyunicos`. La política elegida para invitados es:
**entregar el pedido invitado y reclamarlo al iniciar sesión**.

## Decisiones

1. **Receta en la subida**: corregir el llamado desalineado a `guardar_subida()` para que
   la receta v2 se estampe al subir, no depender de que llegue recién en el add-to-cart.
2. **Invitados**: mantener checkout sin cuenta (spec 014). Al pagar, marcar el item de
   sesión con `manifest.pedido`, generar el PDF en el item de sesión y publicar la URL
   protegida por `order_key` en `_urls_files`. Esos items quedan exentos de TTL mientras
   el pedido exista. Al iniciar sesión/crear cuenta, reclamar el pedido (`customer_id`)
   y moverlo al árbol `orders/{uid}/{order_id}/{item_key}/`.
3. **Originales en promoción**: mantener `mover_originales()` como red de seguridad
   idempotente (pedidos invitados reclamados, pedidos manuales, etc.); documentar que la
   migración primaria ocurre al login (`migrar_uploads_a_cliente()`).
4. **Borrado desde el pedido (tema)**: el archivo físico no se borra a propósito porque
   puede ser biblioteca compartida o URL de Media Library. Solo se quita la referencia
   de `_urls_files`; aclarar la confirmación en la UI.

## Tareas (ordenadas)

### Fase 1 — Correcciones puntuales

1. **Plugin — parámetros de subida**
   - Archivo: `personalizador-pdf.php` (~línea 2103), `handle_subida()`.
   - Cambiar `$sesion->guardar_subida($sid, $item, $bytes, '', $paramsSubida)` por
     `$sesion->guardar_subida($sid, $item, $bytes, $paramsSubida)` (4º argumento = `$params`).
   - Verificar que la fila `manifest.subidas[]` nace con `receta` y `params` cuando llega
     un `params` válido (la firma vigente es `guardar_subida($sid, $item_key, $bytes, $params = [])`).
   - Regresión: agregar una verificación en `tests/texto_puente.php` que ejerza el
     handler/`guardar_subida()` con `params` (o, si el handler no es instanciable en el
     harness, una verificación contractual que impida el 5º argumento). Validar con
     `php -l` y la suite PHP.

2. **Tema — texto de quitar archivo del pedido**
   - Archivo: `js/admin-order-files.js` (~línea 156) y, si hace falta, `inc/orders-files.php`.
   - Cambiar la confirmación a `¿Quitar del pedido? El archivo sigue en la biblioteca.`
   - No agregar borrado físico: `mu_update_item_files()` sigue quitando solo la URL de
     `_urls_files`. Validar con `node --check js/admin-order-files.js` y `php -l inc/orders-files.php`.

3. **Admin — aclaración de imágenes de prueba**
   - Archivo: `admin/test.php`.
   - Agregar una nota visible en las secciones de prueba de IA: las imágenes de prueba no
     se guardan en WordPress; se procesan en memoria y se envían al servicio de la PC.
   - Sin cambios de lógica ni de almacenamiento.

### Fase 2 — Entrega de pedidos invitados (checkout sin cuenta)

4. **Guardar identidad de sesión en el pedido**
   - Archivo: `personalizador-pdf.php`, `pedido_item_crear()` (~3110).
   - Además de `_pmu_sid`/`_pmu_item_key` en el line item, escribir en el pedido
     `_pmu_sid` (primer sid PMU, solo si `$order` es objeto válido y aún no existe).
   - Mantener `_pmu_items` en el pedido; no tocar el flujo de cliente logueado.

5. **Promoción invitado en `pedido_promover()`**
   - Archivo: `personalizador-pdf.php` (~3351).
   - Eliminar el `return` temprano por `clave_valida($clave)` falso. Calcular
     `$invitado = !$this->pmu_uploads()->clave_valida($clave);`.
   - Para cada line item PMU, si `$invitado`:
     - resolver `$sid = (string)$lineItem->get_meta('_pmu_sid', true)` y `$itemKey`;
     - validar que `dir_sesion_item($sid, $itemKey)` y su `manifest.json` existan;
     - `mutar_manifest($sid, $itemKey)` para fijar `manifest.pedido = (int)$order_id`
       (y no escribir `manifest.cliente` todavía);
     - marcar `$cambios = true`;
     - llamar a `entregar_por_tema($order, $itemKey, $sid)` y
       `congelar_bonus_item($order, $lineItem, $oid, $itemKey, $sid)`;
     - `try/catch` por item: un fallo se registra con `log_pedido()` y no bloquea el pedido.
   - Para cliente logueado: conservar el flujo actual (`promover_order`,
     `entregar_por_tema`, `congelar_bonus_item`).
   - Al final, el bloque existente de `_pmu_items` + `$order->save()` debe ejecutarse también
     para invitados (hoy está detrás de `$cambios`), de modo que `handle_item_descargar()`
     encuentre el item.

6. **Resolución de item/PDF para invitados**
   - Extender con `$sid = ''` opcional:
     - `manifest_item($clave, $order_id, $item_key, $sid = '')`: si `$clave` no es válida y
       hay `$sid`, leer `dir_sesion_item($sid,$item_key)/manifest.json` y exigir
       `(int)($manifest['pedido'] ?? 0) === $order_id`; si no coincide, devolver `null`.
     - `item_generar_pdfs($clave, $order_id, $item_key, $sid = '')`: resolver `$dir` al item
       de sesión cuando `$clave` no es válida; en `materializar_composiciones()` pasar
       `$clave = ''` y `$sid`; validar `manifest.pedido === order_id` antes de generar.
     - `item_generar_pdf($clave, $order_id, $item_key, $pdf = '', $sid = '')`: propagar `$sid`.
     - `entregar_por_tema($order, $item_key, $sid = '')` y
       `congelar_bonus_item($order, $lineItem, $order_id, $item_key, $sid = '')`: propagar `$sid`.
   - `handle_item_descargar()` (~3560): si `customer_id` no es válido, obtener `$sid`
     desde order meta `_pmu_sid` o desde el line item (`_pmu_item_key` === `item_key` →
     `_pmu_sid`), y llamar `item_generar_pdf($cliente, $order_id, $itemKey, $pdfSol, $sid)`.
     La autorización se mantiene: dueño, `order_key` (`clave` en la URL) o admin.
   - `handle_item_regenerar()` (~3792): mismo fallback de `$sid` para pedidos invitados.
   - `pedidos_completados()` (~3723) y `admin/pedidos.php`: incluir items de sesión con
     `manifest.pedido > 0` (partiendo de `tmp/sesion-*/{item}/`), listándolos como invitado
     para que la consola los muestre, regenere y descargue.

7. **TTL y borrado protegen al pedido invitado pagado**
   - Archivo: `inc/class-pmu-sesion.php`, `limpiar_ttl()` (~1836) y `borrar_item()` (~1740).
   - En el barrido de drafts: si `manifest.pedido > 0`, no borrar.
   - En el barrido de items de sesión: si `manifest.pedido > 0`, tratarlo como vivo
     (`$vivos++`), recolectar sus `ids_originales()` y no aplicar el horizonte de 30 días.
     `podar_uploads_sesion()` conservará los originales referenciados.
   - En `borrar_item()` / `carrito_quitar`: no borrar un item con `manifest.pedido > 0`
     (protege el entregable si Woo dispara la limpieza del carrito después de pagar).
   - No agregar una purga de `orders/` ni tocar `orders/{uid}/uploads/`.

8. **Reclamar pedido invitado al iniciar sesión**
   - Archivo: `personalizador-pdf.php`, `vinculo_sid_usuario()` (~2215).
   - Después de `migrar_uploads_a_cliente($sid, $uid)`, llamar a un helper privado
     `reclamar_pedidos_invitado($sid, $uid)` dentro de `try/catch` (nunca bloquear login).
   - Buscar pedidos invitados recientes con `customer_id = 0` y `_pmu_sid === $sid`
     (estados `processing`, `completed`, `on-hold`, `pending`; límite acotado, p. ej. 50;
     usar consulta HPOS-compatible si está disponible, si no comparar el meta en la lista
     acotada). Como respaldo, escanear `tmp/sesion-{sid}/*/manifest.json` con
     `manifest.pedido > 0` y usar esos order IDs.
   - Para cada pedido candidato: asignar `customer_id = $uid`, `save()`, y si el estado es
     `processing`/`completed` (o `is_paid()`), llamar `pedido_promover($order_id)` para
     mover item y originales al árbol del cliente (`promover_order` + `entregar_por_tema` +
     `congelar_bonus_item`). Registrar fallos por pedido sin abortar el login.
   - Idempotente: si el pedido ya tiene `customer_id > 0` o el destino ya existe, no hacer nada.

### Fase 3 — Alineación documental

9. **Documentar la regla real de originales**
   - `AGENTS.md` del plugin (sección de storage/retención) y comentarios de
     `promover_order()` / `migrar_uploads_a_cliente()`: indicar que al login se migran los
     originales y que `mover_originales()` en promoción es la red de seguridad idempotente;
     los pedidos invitados pagados viven en `tmp/sesion-{sid}` con `manifest.pedido` hasta
     ser reclamados.
   - Si corresponde, actualizar `specs/035-fotos-originales-cliente/spec.md` (D4/D8) o
     `specs/040-catalogo-uploads/spec.md` (FR-016) con una nota de enmienda; no hace falta
     tocar specs históricas si se documenta en `AGENTS.md`.

## Validación

Desde `C:\Users\Jonatan\Documents\GitHub\personalizador-pdf`:

```powershell
php -l personalizador-pdf.php
Get-ChildItem admin, engine, inc -Filter *.php | ForEach-Object { php -l $_.FullName }
php tests/texto_puente.php
php tests/motor_smoke.php
php tests/parity.php
php tests/envolturas.php
php tests/campos_migracion.php
php tests/certificacion_hoja.php
node tests/cargador-estado.test.js
node tests/cargador-lote.test.js
node tests/cargador-recetas.test.js
node tests/fotos-contrato.test.js
```

Casos nuevos a cubrir en el harness/validación:
- **Subida con receta**: `handle_subida()` con `params` v2 deja `manifest.subidas[]` con
  `receta` y `params` (regresión del 5º argumento).
- **Invitado entrega**: pedido con `customer_id=0` y `_pmu_sid`; `pedido_promover()` marca
  `manifest.pedido`, genera `{pdf}_procesado.pdf` en el item de sesión y publica
  `_urls_files` con `order_key`; `handle_item_descargar()` con `order_key` sirve el PDF.
- **Invitado TTL**: `limpiar_ttl()` con horizonte vencido no borra item con
  `manifest.pedido > 0` ni sus originales referenciados.
- **Reclamo al login**: `vinculo_sid_usuario()` con sid de un pedido invitado pagado
  asigna `customer_id`, mueve item a `orders/{uid}/{order_id}/{item_key}/` y los
  originales ya están en `orders/{uid}/uploads/`; reintento idempotente.
- **Cliente logueado**: flujo actual sin cambios (promoción directa a `orders/{uid}/...`).
- **Tema**: `php -l inc/orders-files.php`, `node --check js/admin-order-files.js`; la
  confirmación aclara que el archivo permanece en la biblioteca.

Validación manual con Woo real (cuando esté disponible):
1. Invitado agrega item personalizado, paga en un gateway que deje el pedido en
   `processing`; verificar PDF descargable desde email/gracias/Mi cuenta y log sin
   `promover:sin-cliente` bloqueante.
2. Con `on-hold`, iniciar sesión con la misma cookie `pmu_sid`: el pedido se reclama y,
   al pasar a `processing`, se promueve al árbol del cliente.
3. Revisar `uploads/pmu/tmp/sesion-{sid}` y `uploads/pmu/orders/{uid}` antes/después.

## Riesgos y cuidados

- **Compatibilidad PHP 7.4** (hosting): no usar `str_contains`, `match`, nullsafe ni
  tipado de PHP 8. Seguir el estilo existente, mensajes en español sin tildes en código,
  sin comentarios nuevos salvo pedido explícito.
- **No romper el flujo logueado** ni el checkout real: el fallback invitado solo aplica
  cuando `clave_valida($clave)` es falso.
- **Seguridad de invitado**: el acceso al PDF sigue autorizado por `order_key` (o dueño/admin);
  el `sid` de resolución sale del meta del pedido/line item, nunca de un parámetro del cliente.
- **TTL**: el item invitado pagado y sus originales quedan exentos; revisar que la sesión
  no se borre por el barrido de drafts ni por `woocommerce_remove_cart_item`.
- **No tocar DB/credenciales/servicios externos**; no commitear/pushear/desplegar sin pedido.
- **No crear ámbitos ni catálogos nuevos** en `uploads/pmu/`; `manifest.pedido` y
  `_pmu_sid` son extensiones de datos existentes.