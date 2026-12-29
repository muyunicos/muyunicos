# Revisión de reseñas Google — bugs de diseño/UX y plan de corrección

## Contexto

Ya está aplicado en el working tree (sin commit) el fix del botón que no aparecía en `/cotizador/`:
- `css/shop.css`: eliminado el bloque legacy duplicado de carrusel/`.mu-nav-btn` (pisaba con `display:none` el sistema de `css/components/global-ui.css`).
- `css/testimonials.css`: `.mu-nav-btn.refresh` declara `display: flex` como resguardo.

El resto de bugs detectados son de la sección de reseñas (`inc/ui.php`, `js/testimonials.js`, `css/testimonials.css`, `js/reviews-admin-modal.js`). No requieren datos nuevos ni cambios en `mu_reviews_master_db`.

## Hallazgos y decisiones de diseño

| # | Bug | Evidencia | Cambio de diseño |
|---|---|---|---|
| 1 | El hover del botón rota también el SVG del anillo, no solo el icono (contradice spec 007: «solo gira el icono (`> svg`), no el anillo»). | `css/testimonials.css:335` usa `.mu-nav-btn.refresh:hover svg` (descendiente). Le gana en especificidad a `.mu-nav-btn .mu-refresh-ring svg` (`rotate(-90deg)`), así que al pasar el mouse el reloj salta a 180°. | Selector directo `.mu-nav-btn.refresh:hover > svg`. |
| 2 | La rotación repite reseñas antes de agotar el set. Con 4–5 visibles puede mostrar el mismo trío varias veces; con 28, al llegar a 1–2 no vistas reinicia la memoria y puede repetir las recién mostradas. | `js/testimonials.js:82-129`: si `unseenReviews.length < count`, resetea `shownReviews` y elige al azar de todas. | Mazo/cola barajada por ronda: mostrar las no vistas; si faltan para completar 3, completar con vistas excluyendo las de la tanda anterior; recién al agotar todas se rebaraja. Sin repetir en la misma tanda ni saltar pendientes. |
| 3 | Auto-rotación cada 10 s destruye el foco de teclado y no se pausa con foco. `container.innerHTML = html` recrea las tarjetas y si el usuario tabuló a una reseña pierde el foco; solo hay pausa por `mouseenter` (hover). | `js/testimonials.js:326` y `329-410`; harness 007 solo prueba mouseenter. | Pausar con `focusin` en la sección y reanudar con `focusout` cuando el foco sale del shell. Mantener la decisión de spec 007 sobre `prefers-reduced-motion`. |
| 4 | Un solo booleano `rotatePaused` no sirve para pausas simultáneas. Al agregar foco (o si se cruzan hover + fuera de pantalla + pestaña oculta), un `mouseleave`/`focusout` puede reanudar aunque siga oculta o fuera de pantalla. Además una pestaña que carga ya oculta arranca el reloj. | `js/testimonials.js:249-261`, `400-407`. | Reemplazar booleano por un conjunto/contador de motivos (`hover`, `focus`, `offscreen`, `hidden`): pausar agrega motivo, reanudar quita motivo y el reloj solo corre con el set vacío. Arrancar pausado si `document.hidden` o el observer inicial está fuera de vista. |
| 5 | Render inseguro: los campos de reseña se concatenan crudos en HTML (`author_name`, `text`, `text_pt/en`, URLs). Una reseña con `<`, comillas o `&` rompe el marcado o permite inyección; `href`/`src` no validan protocolo; el `onerror` inline puede entrar en bucle si falla el avatar por defecto. | `js/testimonials.js:276-326` (especialmente 306-316); `js/reviews-admin-modal.js:268-270` y `406-407` también concatenan URLs en `innerHTML`. | Escapar todo texto/atributo con helper `esc()` (o construir con `createElement`/`textContent`); aceptar URLs solo `http(s)` (fallback `#`/sin enlace); manejar imágenes rotas con listener delegado en captura sobre el contenedor y marca de «fallback aplicado» (sin `onerror` inline). En el modal admin, crear `<img>` con DOM API y asignar `src`. |
| 6 | Tarjeta con URL ausente: el JS usa `href="#"`, así que la tarjeta parece enlace a Google pero lleva al tope de la página. Además el botón «Editar» (admin) queda anidado dentro de `<a>` (HTML interactivo inválido). | `js/testimonials.js:306` (`author_url || profile_url || '#'`), `291-293` y `306`. | Si no hay URL, renderizar la tarjeta como `<div>`/`<article>` (misma clase visual `.mu-review-card`, sin `target` ni `title="Ver en Google"`). Para el botón de admin, moverlo fuera del `<a>` (wrapper con la tarjeta como enlace y el botón hermano) o cambiar la tarjeta a contenedor con enlace interno; delegación existente sigue funcionando. |
| 7 | Estados vacíos rotos: sin reseñas queda «Cargando opiniones…» para siempre; si todas están ocultas/marcadas para el visitante, la grilla queda vacía con botón visible; con 1–3 visibles el botón gira y vuelve a mostrar lo mismo. El botón se pinta siempre en PHP y CSS ya lo muestra con `display:flex`, así que si JS falla o no hay reseñas queda un botón muerto. | `inc/ui.php:789-802`; `js/testimonials.js:263-270`; `getRandomReviews` devuelve `[]` con visibles vacío. | Estado explícito: (a) 0 visibles → mensaje i18n de vacío (agregar `empty` a `mu_testimonios_i18n()` es/pt/en) y botón oculto; (b) ≤3 visibles → mostrar todas, sin auto-rotación y botón oculto (no hay nada más que rotar); (c) >3 → reloj normal. Botón nace oculto en el marcado (clase/atributo `hidden` con regla CSS explícita que le gane a `display:flex`) y el JS lo revela solo cuando corresponde. |
| 8 | Shortcode duplicado en una página: PHP solo protege el modal (static), no la sección. Dos instancias generan IDs repetidos (`#mu-reviews-container`, `#mu-btn-rotate`) y el JS (`getElementById`) solo inicializa la primera; la segunda queda vacía o con botón muerto. | `inc/ui.php:789-802` vs `844-846`; `js/testimonials.js:22,62`. | Convertir el marcado a atributos/clases de instancia (`data-mu-reviews`, `.mu-reviews-shell`, botón `data-mu-rotate`) e inicializar cada shell con `querySelectorAll` en su propio scope (estado de reloj, mazo y pausas por instancia). El modal admin sigue siendo único (guardia actual). `muTestimonials.reviews/lang/i18n` siguen siendo compartidos. |
| 9 | (Menor, admin) El modal tiene HTML inline con estilos y handlers `onclick=` en `inc/ui.php:940-942`; es código admin, no visitante. No bloquea el front. | `inc/ui.php:846-948`. | Opcional en este plan; si se toca, mantener el alcance admin separado. |

### Encolado de assets (observación)

`mu_testimonios_enqueue()` solo detecta el shortcode en `$post->post_content` (`inc/ui.php:482`). En `/cotizador/` funciona porque está en la descripción del producto. Si el shortcode se renderiza desde plantilla/widget/bloque reutilizable, no se encolan CSS/JS. Recomendado: extraer `mu_testimonios_ensure_assets()` y llamarla también al renderizar el shortcode (los scripts van en footer, así que alcanza); verificar antes si hay algún uso fuera de `post_content`. Si no, dejar como nota y no ampliar el alcance.

## Plan de implementación (ordenado)

1. **CSS del reloj y botón** (`css/testimonials.css`)
   - `.mu-nav-btn.refresh:hover > svg` (solo icono).
   - Regla explícita para el estado oculto del botón (`.mu-nav-btn.refresh[hidden]`, `.mu-nav-btn.refresh.is-hidden` o el mecanismo elegido) que gane a `display: flex`.
   - Mantener el `display: flex` agregado y el bloque eliminado de `css/shop.css` ya presentes en el working tree.
   - Añadir `:focus-visible` visible para el botón (outline con `--primario`/`--secundario`) para navegación por teclado.

2. **Estado y mazo de reseñas** (`js/testimonials.js`)
   - Calcular `visibleReviews` una vez por render (respetando `isAdmin`: el mantenedor ve `hidden`/`posible_duplicado`).
   - Implementar mazo por ronda sin repeticiones prematuras ni pendientes salteados (hallazgo 2).
   - Manejar 0 visibles (mensaje vacío i18n) y ≤3 visibles (sin botón ni auto-rotación) (hallazgo 7).
   - Añadir `empty` en `mu_testimonios_i18n()` (`inc/ui.php:445-471`) para es/pt/en.

3. **Reloj y pausas por motivos** (`js/testimonials.js`, `inc/ui.php`)
   - Reemplazar `rotatePaused` por set de motivos; helpers `addPause(reason)` / `removePause(reason)` / `isPaused()`.
   - Motivos: `hover` (botón y contenedor), `focus` (`focusin`/`focusout` en shell y botón), `offscreen` (IntersectionObserver), `hidden` (`visibilitychange`). Estado inicial según `document.hidden` y observer.
   - Clic manual sigue rotando en el acto y reiniciando anillo; evitar doble render si ya hay `is-loading` (guardia contra clics/iteraciones concurrentes).
   - Mantener spec 007: `prefers-reduced-motion` sigue rotando con temporizador; solo se oculta el anillo.

4. **Render seguro y semántica de tarjetas** (`js/testimonials.js`, `js/reviews-admin-modal.js`)
   - Helper de escape y saneo de URL (`http/https`).
   - Tarjeta sin URL como contenedor no clickeable; tarjeta con URL como enlace.
   - Botón «Editar» admin fuera del `<a>` (wrapper flex/posición equivalente visual).
   - Fallback de imágenes rotas sin `onerror` inline (listener delegado en captura).
   - Modal admin: preview de foto de compra con `document.createElement('img')`.

5. **Multi-instancia del shortcode** (`inc/ui.php`, `js/testimonials.js`)
   - Marcado con clases/`data-*` en lugar de IDs para contenedor y botón; shell como raíz de instancia.
   - `initSection(shell)` con estado local (mazo, reloj, pausas, observer, listeners) y bucle `querySelectorAll('[data-mu-reviews]')`.
   - Mantener el guardia único del modal admin y los IDs del modal.

6. **Tests y verificación**
   - Extender `specs/007-tarjetas-reloj-resenas/harness/seccion-resenas.js` (o crear `tests/testimonials.test.js` con el mismo DOM simulado):
     - Con 5 visibles, en dos tandas consecutivas no se repite ninguna de la tanda anterior hasta agotar las 5.
     - `focusin` pausa y pausa simultánea con `mouseenter`/fuera de pantalla no se libera con un solo `mouseleave`/`focusout`; al liberar todos los motivos reanuda.
     - Sin visibles: mensaje de vacío y botón oculto; con 3 visibles: todas visibles, botón oculto y sin timers.
     - Texto con `<img onerror>` se muestra escapado y no crea nodo; reseña sin URL no genera `<a href="#">`.
     - Dos shells montados renderizan ambos y cada botón rota su propio contenedor.
   - Regresión CSS en `tests/galeria.test.js`: `shop.css` sin selectores `.mu-nav-btn`; `testimonials.css` usa `:hover > svg` y tiene regla de ocultamiento del botón.
   - Comandos: `node --check js/testimonials.js`; `node --check js/reviews-admin-modal.js`; `php -l inc/ui.php`; `node specs/007-tarjetas-reloj-resenas/harness/seccion-resenas.js`; `node tests/galeria.test.js` (nota: en este worktree ese test aborta en `tests/galeria.test.js:660` por faltar el repo hermano `calculadora`; correrlo desde el checkout principal o reconocer el fallo ambiental).
   - Verificación manual/Playwright en `/cotizador/` tras desplegar: botón visible junto al grid; hover no altera `transform` del SVG del anillo; Tab a una reseña deja `is-paused` y el anillo detenido; móvil 390px sin solapamiento ni overflow horizontal; consola sin errores.

## Riesgos / límites

- El refactor a multi-instancia toca marcado + JS; conservar clases visuales y el modal admin. Hacerlo en un solo paso para no dejar la sección a medias.
- No cambiar el ciclo de 10 s ni la decisión de `prefers-reduced-motion` de spec 007 sin pedido explícito.
- No commitear ni pushear sin pedido explícito (push dispara el webhook del tema).
- Esta planificación no modifica código; requiere un agente de implementación.