# Plan: arreglo de "Pedidos" en la galería (descripción, precio, Personalizar e imagen por defecto)

## Objetivo

En la tira de sugerencias, los ítems de origen `historial` (`COMPRADO`, ej. Pedido 29140) deben:
- Mostrar imagen (propia si existe o imagen por defecto configurable/generica).
- Mostrar descripción real del pedido, no solo la fecha.
- Mostrar precio/unidades recalculados con el código del pedido.
- Hacer que "Personalizar" cargue el pedido en el cotizador; si no hay código recuperable, no mostrar un botón que no hace nada.

La galería sigue siendo independiente del cotizador: solo al usar un ítem se reemplaza la selección del cotizador.

## Causa raíz verificada (Pedido 29140)

- `personalizador-pdf/inc/class-pmu-cotizador.php:635-695` `historial()` lee solo `_calculator_order_code`. El pedido 29140 no tiene ese meta; el código está congelado dentro de `_calculator_description` (`... | Código: v1.m10.s30.q5.c6.f1.d0`).
- Por eso `diseno.order` llega vacío a `calculadora/src/components/TiraIdeas.tsx:97-107` (`order: pedido.diseno?.order`).
- `pricingDe()` devuelve `null` con `order` vacío → no hay precio ni unidades.
- `usarTira()` en `calculadora/src/App.tsx:664-668` hace `if (item.order)` → clic muerto sin feedback.
- `historial()` no devuelve descripción del producto; `TiraIdeas` usa solo `pedido.fecha` como descripción.
- `imagen` de un pedido no existe → `TiraIdeas` pasa `''`; `muyunicos/js/galeria.js:1732-1736` pinta `<img src="">` sin fallback.
- Al arreglar el código, el título actual (`Pedido ${order_code || order_id}`) pasaría a mostrar el código en vez de "Pedido 29140"; debe usar siempre `order_id`.

## Decisiones

- **Descripción**: el backend devuelve una descripción compacta del ítem del pedido (excluyendo el código). La tarjeta muestra esa descripción + fecha como respaldo/contexto; el visor conserva el texto completo como `caption`.
- **Precio**: se sigue calculando con `getPricing(orderCode, extractSheets(orderCode))` (precio vigente para la cantidad de planchas del pedido). Con el código recuperado, el Pedido 29140 (q5) mostrará su precio y unidades.
- **Personalizar**: se muestra solo si hay código de pedido válido. Si no se puede recuperar, la tarjeta se ve completa (imagen/descripción/fecha) pero sin botón muerto.
- **Imagen por defecto**: campo configurable `galleryDefaultImage` (URL o ruta relativa a assets, con selector de biblioteca de medios) en Admin > Galería, guardado en `datos_config.json`. Vacío = `DEFAULT_GALLERY_IMAGE` existente. Además el motor de galería agrega fallback/placeholder visual si la URL falta o falla.
- **Cotizador**: no se toca ninguna fórmula de precio.

## Tareas ordenadas

### 1. Backend `personalizador-pdf`

En `inc/class-pmu-cotizador.php`:
- Agregar helpers privados:
  - `codigo_item_pedido($item)`: usar `_calculator_order_code`; si está vacío, parsear `_calculator_description` con regex tolerante a tilde (`Código:`/`Codigo:`) buscando `v\d+(?:\.[A-Za-z0-9_-]+)+`. Devolver `''` si no aparece.
  - `descripcion_item_pedido($item)`: priorizar `_calculator_resumen` (pedidos nuevos) armando texto compacto con el mismo orden que el carrito: planchas (`5 planchas de 60` si aplica) · unidades · medida · material · formato; si no existe, parsear el formato viejo `Clave: valor | ...` de `_calculator_description` y construir el mismo texto sin etiquetas ni `Código`; si es texto compacto nuevo, usarlo tal cual quitando cualquier `Código: ...`. Recortar a ~240 caracteres.
- En `historial()`:
  - Para el primer ítem con `_mu_diseno_id`, resolver `$codigo = codigo_item_pedido($item)` y `$descripcion = descripcion_item_pedido($item)`.
  - Poner `diseno.order = $codigo` (aunque vacío) y agregar `'descripcion' => $descripcion` a cada entrada.
  - Mantener `order_code` como identificador de respaldo (`código o order_id`), `fecha`, etc.
- Pruebas: agregar caso en `tests/texto_puente.php` (o fixture equivalente) con un ítem falso que tenga solo `_calculator_description` viejo con `Código:` → verificar código y descripción extraídos; caso `_calculator_resumen`; caso sin código (descripción pero `order` vacío). `php -l`.

### 2. Frontend `calculadora`

- `src/hooks/useClientIdeas.ts`: agregar `descripcion?: string` a `HistorialPedido`; permitir `diseno.order` vacío.
- `src/components/TiraIdeas.tsx`:
  - Título de historial: ``Pedido ${pedido.order_id}``.
  - `order`: `pedido.diseno?.order` con respaldo si `order_code` parece código `v\d+...`; `descripcion`: descripción del pedido + fecha (o solo fecha si no hay).
  - `imagen`: si el ítem no trae imagen, usar la imagen por defecto recibida por prop.
  - Incluir en `acciones` "Personalizar" solo cuando `item.order` sea válido; guardar también en `usarTira`/`onUsar` (no no-op silencioso).
  - Asegurar que el efecto del motor se refresque cuando cambian `order`, `descripcion`, `imagen` o `precio` (ampliar la firma/dependencias si hace falta).
  - Pasar la imagen por defecto/placeholder también a los ítems del visor.
- `src/core/tiraDatos.ts` / helpers puros: agregar función testeable para la descripción de historial (descripción + fecha, fallback fecha) si se extrae de TiraIdeas.
- Imagen por defecto configurable:
  - `src/types/index.ts`: `galleryDefaultImage?: string` en `AppData`.
  - `src/core/validation.ts`: sanear `galleryDefaultImage` (string opcional, trim, tope de largo); en `normalizeAppData` usarlo como imagen de ítems de galería sin imagen (fallback a `DEFAULT_GALLERY_IMAGE`).
  - `src/hooks/useConfig.ts`: estado `galleryDefaultImage`, carga/normalización, dirty check, payload de guardado y snapshot (mismo patrón que `tiraNombre`).
  - `assets/guardar_datos.php`: whitelist `galleryDefaultImage` (string, trim, tope ~500) y agregar al arreglo `$clean`.
  - `src/components/AdminGalleryPanel.tsx`: input con label "Imagen por defecto (pedidos/ítems sin foto)", URL + botón de biblioteca de medios similar al de las fotos; aclarar que aplica a la galería y no al cotizador.
  - `src/App.tsx`: pasar `defaultImage` (resuelta con `resolveImage(galleryDefaultImage || DEFAULT_GALLERY_IMAGE)`) a `TiraIdeas` y `MiniGallery`; pasar `galleryDefaultImage` y su setter al panel.
  - `src/components/MiniGallery.tsx`: usar la imagen por defecto cuando `item.image` está vacío y para el motor/visor.
- Pruebas (`tests/core.test.js` y/o nuevos tests puros):
  - Validación/saneo de `galleryDefaultImage`.
  - Mapeo de historial: título por `order_id`, descripción con fecha, acción solo con código.
  - No altera `calcularPrecio` (la galería sigue separada).
  - Regenerar bundle y publicar con `npm run typecheck`, `npm test`, `npm run build`, `npm run pub:tema`.

### 3. Motor de galería en el tema `muyunicos`

- `js/galeria.js` `construirCelda` (`:1729-1736`):
  - Resolver `src = item.thumb || item.url || o.imagenPorDefecto || ''`.
  - Si el ítem no tiene imagen o la imagen dispara `error`, aplicar `imagenPorDefecto` (una sola vez para evitar loops) y/o agregar clase `mu-gal-item--sin-imagen` a la caja para mostrar placeholder; nunca dejar un `<img src="">` visible.
  - Documentar la nueva opción `imagenPorDefecto` en el contrato/comentario de `MU.coleccion`.
- CSS (`css/components/galeria.css` o `galeria-temas.css`): estilo de placeholder para `.mu-gal-item--sin-imagen` (fondo neutro + icono/leyenda) compatible con el tema cotizador.
- `tests/galeria.test.js`: checks del fallback de imagen y de la clase de placeholder; actualizar/añadir browser test si corresponde.
- Publicar los cambios de JS/CSS del tema y correr `node tests/galeria.test.js`, `node tests/visor.browser.js`, `php -l` de archivos tocados.

### 4. Verificación end-to-end

- En la tira con el Pedido 29140:
  - Aparece COMPRADO, título "Pedido 29140", imagen por defecto, descripción con planchas/unidades/medida y fecha, precio y unidades.
  - "Personalizar" carga `v1.m10.s30.q5.c6.f1.d0` en el cotizador (paso 3, mismas opciones).
  - Click en la tarjeta abre el visor con descripción y precio.
- Pedido nuevo con `_calculator_order_code` y `_calculator_resumen`: sin regresión.
- Ítem sin imagen usa la imagen por defecto configurada; si está vacía o falla, se ve el placeholder; si se configura una URL inválida, no queda un hueco vacío.
- Pedido sin código recuperable: tarjeta visible con descripción/fecha y sin botón Personalizar.
- `node tests/cotizador-assets.js` en el tema y suites de `calculadora` en verde. Sin commit/push/deploy.

## Riesgos / bordes

- El pedido viejo tiene el código solo en texto libre; el regex debe aceptar tanto `Código:` como `Codigo:` y no capturar el `|` final.
- Los pedidos con múltiples ítems del cotizador hoy generan una sola entrada (primer `_mu_diseno_id`); no cambiar ese contrato en este arreglo.
- `galleryDefaultImage` es un campo nuevo: actualizar saneador, hook de guardado, endpoint PHP y tests para que no se pierda al guardar.
- La imagen por defecto no debe intervenir en el cálculo de precios; test explícito de que `calcularPrecio` no cambia.