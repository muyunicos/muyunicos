<?php
/**
 * Muy Únicos - Reseñas y Testimonios Google
 *
 * Sección [mu_testimonios_section], importación, editor y handlers AJAX.
 *
 * @package GeneratePress_Child
 */

if ( ! defined( 'ABSPATH' ) ) exit;
// ============================================
// SHORTCODE TESTIMONIOS / RESEÑAS GOOGLE
// Uso: [mu_testimonios_section]
// API Key: define('MU_GOOGLE_PLACES_API_KEY','...') en wp-config.php
// ============================================

if ( ! function_exists( 'mu_can_manage_reviews' ) ) {
    /**
     * Gate único de la gestión de reseñas (editor del front + handlers AJAX).
     *
     * Antes era current_user_can('administrator'), un chequeo de ROL: quedaban
     * afuera los shop managers que sí administran Hero Banners. Se usa la misma
     * capability que el resto del panel (manage_woocommerce) con fallback a
     * manage_options.
     *
     * @return bool
     */
    function mu_can_manage_reviews() {
        return current_user_can( 'manage_options' ) || current_user_can( 'manage_woocommerce' );
    }
}

if ( ! function_exists( 'mu_testimonios_i18n' ) ) {
    /**
     * Cadenas fijas de la sección por idioma.
     *
     * 'es' es la base: si una clave falta en el idioma actual se usa la de
     * español (mismo fallback que las traducciones de cada reseña). El idioma
     * sale de muyu_get_current_language() (geo.php), nunca del navegador.
     *
     * @return array<string,string> Mapa clave => texto del idioma actual.
     */
    function mu_testimonios_i18n() {
        $strings = [
            'es' => [
                'sectionTitle'     => 'Clientes Felices',
                'ctaReview'        => 'Déjanos tu reseña',
                'loading'          => 'Cargando opiniones…',
                'empty'            => 'No hay opiniones para mostrar.',
                'rotateTitle'      => 'Ver otras opiniones',
                'purchasePhotoAlt' => 'Foto de la compra',
                'justNow'          => 'hace un momento',
            ],
            'pt' => [
                'sectionTitle'     => 'Clientes Satisfeitos',
                'ctaReview'        => 'Deixe sua avaliação',
                'loading'          => 'Carregando avaliações…',
                'empty'            => 'Não há avaliações para mostrar.',
                'rotateTitle'      => 'Ver outras avaliações',
                'purchasePhotoAlt' => 'Foto da compra',
                'justNow'          => 'há instantes',
            ],
            'en' => [
                'sectionTitle'     => 'Happy Customers',
                'ctaReview'        => 'Leave us a review',
                'loading'          => 'Loading reviews…',
                'empty'            => 'No reviews to show yet.',
                'rotateTitle'      => 'See other reviews',
                'purchasePhotoAlt' => 'Purchase photo',
                'justNow'          => 'just now',
            ],
        ];

        $lang = function_exists( 'muyu_get_current_language' ) ? muyu_get_current_language() : 'es';

        return function_exists( 'mu_i18n_pick' ) ? mu_i18n_pick( $strings, $lang ) : ( $strings[ $lang ] ?? $strings['es'] );
    }
}

if ( ! function_exists( 'mu_testimonios_enqueue' ) ) {
    function mu_testimonios_enqueue() {
        global $post;
        if ( ! is_a( $post, 'WP_Post' ) || ! has_shortcode( $post->post_content, 'mu_testimonios_section' ) ) return;

        $ver = wp_get_theme()->get( 'Version' );
        $dir = get_stylesheet_directory();
        $uri = get_stylesheet_directory_uri();

        // Cache-busting por filemtime: la Version del tema es fija, así que un
        // JS viejo podía convivir con el modal nuevo (inline, siempre fresco).
        // Mismo criterio que inc/hero-banners.php.
        $css_file = $dir . '/css/testimonials.css';
        $js_file  = $dir . '/js/testimonials.js';
        $css_ver  = file_exists( $css_file ) ? (string) filemtime( $css_file ) : $ver;
        $js_ver   = file_exists( $js_file ) ? (string) filemtime( $js_file ) : $ver;

        wp_enqueue_style( 'mu-testimonials', $uri . '/css/testimonials.css', [], $css_ver );
        wp_enqueue_script( 'mu-testimonials', $uri . '/js/testimonials.js', [], $js_ver, true );

        // Componente compartido (píldoras ES|PT|EN + botón "Traducir con IA") que
        // también usa el editor de hero banners: una sola definición para los dos.
        $pills_file = $dir . '/css/components/ai-translate-inline.css';
        $pills_ver  = file_exists( $pills_file ) ? (string) filemtime( $pills_file ) : $ver;

        wp_enqueue_style( 'mu-ai-translate-inline', $uri . '/css/components/ai-translate-inline.css', [], $pills_ver );

        // Editor de reseñas: archivo físico (constitución II: nada de JS inline en el
        // HTML de salida), solo para quien puede gestionar reseñas y con dependencia
        // explícita de mu-testimonials, que es quien define muTestimonials.
        if ( mu_can_manage_reviews() ) {
            $modal_file = $dir . '/js/reviews-admin-modal.js';
            $modal_ver  = file_exists( $modal_file ) ? (string) filemtime( $modal_file ) : $ver;

            wp_enqueue_script( 'mu-reviews-admin-modal', $uri . '/js/reviews-admin-modal.js', [ 'mu-testimonials' ], $modal_ver, true );
        }
        
        // Localize script en el enqueue, no en el shortcode
        if ( wp_script_is( 'mu-testimonials', 'enqueued' ) ) {
            $db_option_name = 'mu_reviews_master_db';
            wp_localize_script( 'mu-testimonials', 'muTestimonials', [
                'reviews' => get_option( $db_option_name, [] ),
                'ajaxUrl' => admin_url( 'admin-ajax.php' ),
                'nonce'   => wp_create_nonce( 'mu_review_nonce' ),
                'isAdmin' => mu_can_manage_reviews(),
                // Nonce del servicio de traducción con IA (botón "Traducir" del editor).
                'aiNonce' => wp_create_nonce( 'mu_ai_nonce' ),
                // Idioma de la URL actual + cadenas de la sección (el front elige
                // la traducción del comentario con fallback a español).
                'lang'    => function_exists( 'muyu_get_current_language' ) ? muyu_get_current_language() : 'es',
                'i18n'    => mu_testimonios_i18n(),
            ] );
        }
    }
    add_action( 'wp_enqueue_scripts', 'mu_testimonios_enqueue' );
}

if ( ! function_exists( 'mu_reviews_blocked_keys' ) ) {
    /**
     * Claves de las reseñas eliminadas a mano, para que la importación no las
     * reviva (Google devuelve siempre las mismas reseñas).
     *
     * @return array
     */
    function mu_reviews_blocked_keys() {
        $keys = get_option( 'mu_reviews_blocked', [] );

        return is_array( $keys ) ? $keys : [];
    }
}

if ( ! function_exists( 'mu_reviews_block_reimport' ) ) {
    /**
     * Recuerda una reseña eliminada a mano (huella y enlace de perfil).
     *
     * @param array $review
     */
    function mu_reviews_block_reimport( $review ) {
        $keys = mu_reviews_blocked_keys();

        foreach ( [ mu_review_link_key( $review ), mu_review_identity_key( $review ) ] as $key ) {
            if ( '' !== (string) $key ) {
                $keys[ (string) $key ] = time();
            }
        }

        // Se conservan las últimas 100 marcas (la base guarda hasta 200 reseñas).
        arsort( $keys );

        update_option( 'mu_reviews_blocked', array_slice( $keys, 0, 100, true ), false );
    }
}

if ( ! function_exists( 'mu_reviews_import_from_google' ) ) {
    /**
     * Importa las reseñas del lugar desde Google Places y aplica el merge.
     *
     * Única ruta de import: la usan el enlace manual (?force_reviews=1) y la tarea
     * programada semanal. Devuelve el resultado del merge, o null si no se pudo
     * consultar (sin clave, error de red o respuesta vacía).
     *
     * @return array|null
     */
    function mu_reviews_import_from_google() {
        $api_key  = defined( 'MU_GOOGLE_PLACES_API_KEY' ) ? MU_GOOGLE_PLACES_API_KEY : '';
        $place_id = 'ChIJ18LlLQPchJURqIDwiZM7t_E';

        if ( ! $api_key ) {
            return null;
        }

        $url = add_query_arg(
            [ 'placeid' => $place_id, 'fields' => 'reviews', 'key' => $api_key, 'language' => 'es' ],
            'https://maps.googleapis.com/maps/api/place/details/json'
        );

        $response = wp_remote_get( $url, [ 'timeout' => 10 ] );

        if ( is_wp_error( $response ) ) {
            return null;
        }

        $data  = json_decode( wp_remote_retrieve_body( $response ), true );
        $batch = $data['result']['reviews'] ?? [];

        if ( ! is_array( $batch ) || ! $batch ) {
            return null;
        }

        $option = 'mu_reviews_master_db';
        $merge  = mu_reviews_import_merge( get_option( $option, [] ), $batch, 200, mu_reviews_blocked_keys() );

        if ( $merge['added'] > 0 || $merge['deleted'] > 0 ) {
            update_option( $option, $merge['db'] );

            // El set de reseñas viaja embebido en el HTML cacheado: sin purga el
            // front sigue sirviendo el JSON viejo. Solo tras un cambio real.
            do_action( 'litespeed_purge_all' );
        }

        // Rastro para el panel: así se ve que el cron corrió y qué hizo.
        update_option( 'mu_reviews_last_import', [
            'time'    => time(),
            'added'   => (int) $merge['added'],
            'existed' => (int) $merge['existed'],
            'deleted' => (int) $merge['deleted'],
            'skipped' => (int) $merge['skipped'],
        ], false );

        return $merge;
    }
}

if ( ! function_exists( 'mu_reviews_schedule_import' ) ) {
    /**
     * Programa la importación semanal de reseñas (WP-Cron).
     *
     * WP-Cron corre "cuando alguien visita" el sitio; con el tráfico de una tienda
     * alcanza. Para hora exacta hace falta un cron real del hosting pegándole a
     * wp-cron.php, que se configura fuera del tema.
     */
    function mu_reviews_schedule_import() {
        if ( ! wp_next_scheduled( 'mu_reviews_weekly_import' ) ) {
            wp_schedule_event( time() + HOUR_IN_SECONDS, 'weekly', 'mu_reviews_weekly_import' );
        }
    }

    add_action( 'init', 'mu_reviews_schedule_import' );
    add_action( 'mu_reviews_weekly_import', 'mu_reviews_import_from_google' );
}

if ( ! function_exists( 'mu_reviews_import_notice' ) ) {
    /**
     * Aviso del import de reseñas: cuántas entraron, cuántas ya estaban y cuáles
     * quedaron marcadas como posible duplicado (con el nombre, para ubicarlas).
     *
     * @param array $merge Resultado de mu_reviews_import_merge().
     * @return string HTML del aviso ('' si no pasó nada relevante).
     */
    function mu_reviews_import_notice( $merge ) {
        $added    = (int) ( $merge['added'] ?? 0 );
        $existed  = (int) ( $merge['existed'] ?? 0 );
        $absorbed = (int) ( $merge['deleted'] ?? 0 );
        $skipped  = (int) ( $merge['skipped'] ?? 0 );
        $flagged  = (array) ( $merge['flagged'] ?? [] );

        if ( ! $added && ! $flagged && ! $absorbed && ! $skipped ) {
            return '';
        }

        $partes = [];

        if ( $added ) {
            $partes[] = sprintf( '%d agregada%s', $added, 1 === $added ? '' : 's' );
        }

        if ( $absorbed ) {
            $partes[] = sprintf( '%d manual absorbida y eliminada (enlace coincidente)', $absorbed );
        }

        if ( $existed ) {
            $partes[] = sprintf( '%d ya estaba%s', $existed, 1 === $existed ? '' : 'n' );
        }

        if ( $skipped ) {
            $partes[] = sprintf( '%d excluida%s por haberse borrado a mano', $skipped, 1 === $skipped ? '' : 's' );
        }

        $html = '<div style="background:#d4edda;color:#155724;padding:10px;text-align:center;border-radius:12px;margin-bottom:20px;font-size:0.9rem;">'
            . ( $added ? '✅ ' : 'ℹ ' ) . esc_html( implode( ' · ', $partes ) ) . '</div>';

        if ( $flagged ) {
            $nombres = [];

            foreach ( $flagged as $item ) {
                $nombre = trim( (string) ( $item['name'] ?? '' ) );
                if ( '' !== $nombre ) {
                    $nombres[] = $nombre;
                }
            }

            $detalle = $nombres ? ' (' . implode( ', ', $nombres ) . ')' : '';

            $html .= '<div style="background:#fdf6e3;color:#7a4b00;padding:10px;text-align:center;border-radius:12px;margin-bottom:20px;font-size:0.9rem;">'
                . '⚠ ' . esc_html( sprintf(
                    _n(
                        'Se importó %d reseña con el mismo nombre que una existente: la vieja quedó marcada como posible duplicado%s.',
                        'Se importaron %d reseñas con el mismo nombre que otras existentes: las viejas quedaron marcadas como posible duplicado%s.',
                        count( $flagged ),
                        'mu'
                    ),
                    count( $flagged ),
                    $detalle
                ) )
                . '</div>';
        }

        return $html;
    }
}

if ( ! function_exists( 'mu_testimonios_section' ) ) {
    function mu_testimonios_section() {
        $api_key        = defined( 'MU_GOOGLE_PLACES_API_KEY' ) ? MU_GOOGLE_PLACES_API_KEY : '';
        $place_id       = 'ChIJ18LlLQPchJURqIDwiZM7t_E';
        $db_option_name = 'mu_reviews_master_db';
        $max_reviews    = 200; // [Fix #4] Límite para evitar crecimiento ilimitado en wp_options.
        $msg_update     = '';

        if ( $api_key && mu_can_manage_reviews() && isset( $_GET['force_reviews'] ) ) {
            // Una sola ruta de import (la comparte la tarea programada semanal).
            $merge = mu_reviews_import_from_google();

            $msg_update = is_array( $merge ) ? mu_reviews_import_notice( $merge ) : '';
        }

        // Cadenas de la sección en el idioma de la URL (fallback: español).
        $i18n = mu_testimonios_i18n();

        ob_start();
        echo wp_kses_post( $msg_update );
        ?>
        <section class="mu-testimonials mu-section">
            <div class="mu-container">
                <h2 class="mu-section-title"><?php echo esc_html( $i18n['sectionTitle'] ); ?></h2>
                <?php
                // Resolución de posibles duplicados: solo para quien gestiona. La
                // importación agrega la reseña de Google (fuente de verdad) y marca
                // la copia vieja; acá se decide si se restaura o se elimina. Los
                // visitantes no ven las marcadas (js/testimonials.js).
                $mu_dups = [];

                if ( mu_can_manage_reviews() ) {
                    foreach ( (array) get_option( $db_option_name, [] ) as $mu_i => $mu_r ) {
                        if ( mu_review_is_flagged_duplicate( $mu_r ) ) {
                            $mu_dups[] = [ 'index' => $mu_i, 'review' => $mu_r ];
                        }
                    }
                }
                ?>
                <?php if ( $mu_dups ) : ?>
                    <div class="mu-dups" data-mu-dups>
                        <p class="mu-dups__title">
                            ⚠ <?php echo esc_html( sprintf( 'Posibles duplicados a revisar: %d', count( $mu_dups ) ) ); ?>
                        </p>
                        <ul class="mu-dups__list">
                            <?php foreach ( $mu_dups as $mu_dup ) : ?>
                                <li data-review-index="<?php echo esc_attr( $mu_dup['index'] ); ?>">
                                    <span class="mu-dups__info">
                                        <strong><?php echo esc_html( (string) ( $mu_dup['review']['author_name'] ?? '' ) ); ?></strong>
                                        <?php if ( ! empty( $mu_dup['review']['time'] ) ) : ?>
                                            <?php echo esc_html( ' · ' . date_i18n( 'd/m/Y', (int) $mu_dup['review']['time'] ) ); ?>
                                        <?php endif; ?>
                                        <?php echo esc_html( ' — ' . wp_html_excerpt( (string) ( $mu_dup['review']['text'] ?? '' ), 90, '…' ) ); ?>
                                    </span>
                                    <button type="button" class="button mu-dups__keep" data-accion="restaurar"><?php esc_html_e( 'No es duplicada', 'mu' ); ?></button>
                                    <button type="button" class="button mu-dups__delete" data-accion="eliminar"><?php esc_html_e( 'Eliminar', 'mu' ); ?></button>
                                </li>
                            <?php endforeach; ?>
                        </ul>
                    </div>
                <?php endif; ?>
                <?php
                // Botón de rotación en el marcado estático de la página (antes lo generaba
                // js/testimonials.js dentro del HTML que reescribe en cada rotación, y por
                // eso se destruía al cargar otras reseñas). El anillo que lo rodea es el
                // reloj: la duración vive en --mu-ring-duration (css/testimonials.css) y el
                // JS solo escucha el final de cada vuelta. Va fuera de la grilla justamente
                // para que el repintado no lo toque. El shell es la raíz de cada instancia:
                // si el shortcode se repite, cada una tiene su propio estado (sin IDs).
                // El botón nace oculto y el JS lo revela solo si hay más de 3 reseñas.
                ?>
                <div class="mu-reviews-shell" data-mu-reviews>
                    <div class="mu-grid-reviews" data-mu-reviews-grid></div>
                    <button class="mu-nav-btn refresh" data-mu-rotate type="button" hidden
                            title="<?php echo esc_attr( $i18n['rotateTitle'] ); ?>"
                            aria-label="<?php echo esc_attr( $i18n['rotateTitle'] ); ?>">
                        <span class="mu-refresh-ring" aria-hidden="true">
                            <svg viewBox="0 0 44 44" focusable="false">
                                <circle class="mu-refresh-ring-track" cx="22" cy="22" r="20"></circle>
                                <circle class="mu-refresh-ring-arc" cx="22" cy="22" r="20"></circle>
                            </svg>
                        </span>
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.3"/></svg>
                    </button>
                </div>
                <div class="mu-bottom-actions">
                    <a href="https://search.google.com/local/writereview?placeid=<?php echo esc_attr( $place_id ); ?>"
                       target="_blank" rel="noopener noreferrer" class="mu-btn mu-btn-secondary">
                        <span class="mu-btn-icon">⭐</span> <?php echo esc_html( $i18n['ctaReview'] ); ?>
                    </a>
                </div>
                <?php if ( mu_can_manage_reviews() ) : ?>
                    <div style="text-align:center;margin-top:20px;font-size:12px;opacity:0.6;">
                        <a href="?force_reviews=1" style="color:inherit;">↻ Admin: Actualizar desde Google</a>
                        <span style="margin:0 8px;">|</span>
                        <a href="#" onclick="openReviewModal();return false;" style="color:inherit;">✎ Manual</a>
                    </div>
                    <?php
                    // Rastro de la importación automática (semanal): es la forma de
                    // ver desde el panel que el cron corrió y qué hizo.
                    $mu_last = get_option( 'mu_reviews_last_import', [] );

                    if ( is_array( $mu_last ) && ! empty( $mu_last['time'] ) ) :
                        ?>
                        <p style="text-align:center;margin-top:8px;font-size:12px;opacity:0.6;">
                            <?php
                            echo esc_html( sprintf(
                                'Última importación automática: %s · %d agregadas · %d absorbidas · %d ya estaban · %d excluidas',
                                date_i18n( 'd/m/Y H:i', (int) $mu_last['time'] ),
                                (int) ( $mu_last['added'] ?? 0 ),
                                (int) ( $mu_last['deleted'] ?? 0 ),
                                (int) ( $mu_last['existed'] ?? 0 ),
                                (int) ( $mu_last['skipped'] ?? 0 )
                            ) );
                            ?>
                        </p>
                    <?php endif; ?>
                <?php endif; ?>
            </div>
        </section>
        
        <!-- Modal para agregar/editar reseñas manualmente -->
        <?php
        // Un solo modal por página: si el shortcode aparece dos veces (contenido +
        // plantilla, por ejemplo) duplicar los id rompería el editor, porque
        // getElementById devuelve siempre el primero. El guardia lo evita de raíz.
        static $mu_review_modal_printed = false;
        ?>
        <?php if ( mu_can_manage_reviews() && ! $mu_review_modal_printed ) : $mu_review_modal_printed = true; ?>
        <div id="mu-review-modal" style="display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;align-items:center;justify-content:center;">
            <div style="background:white;padding:30px;border-radius:12px;max-width:500px;width:90%;max-height:90vh;overflow-y:auto;">
                <div class="mu-review-modal-head">
                    <h3 id="mu-review-modal-title" style="margin:0;">Agregar Reseña</h3>
                    <span class="mu-lang-pills" role="group" aria-label="Idioma del comentario">
                        <button type="button" class="mu-lang-pill is-active" data-lang="es" title="Español">ES</button>
                        <button type="button" class="mu-lang-pill" data-lang="pt" title="Portugués (Brasil)">PT</button>
                        <button type="button" class="mu-lang-pill" data-lang="en" title="Inglés">EN</button>
                    </span>
                </div>
                <p id="mu-review-modal-loading" class="mu-review-modal-loading" style="display:none;"></p>
                <div id="mu-review-modal-error" class="mu-review-modal-error" role="alert" style="display:none;">
                    <p id="mu-review-modal-error-text" style="margin:0 0 10px;"></p>
                    <button type="button" onclick="window.muReviewModal.close()" style="padding:6px 14px;border-radius:4px;cursor:pointer;">Cerrar</button>
                </div>
                <form id="mu-review-form">
                    <input type="hidden" id="mu-review-index" name="review_index" value="">
                    
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:bold;">Nombre del cliente:</label>
                        <input type="text" id="mu-review-name" name="author_name" required style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
                    </div>
                    
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:bold;">Rating (1-5):</label>
                        <select id="mu-review-rating" name="rating" required style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
                            <option value="5">⭐⭐⭐⭐⭐ (5)</option>
                            <option value="4">⭐⭐⭐⭐ (4)</option>
                            <option value="3">⭐⭐⭐ (3)</option>
                            <option value="2">⭐⭐ (2)</option>
                            <option value="1">⭐ (1)</option>
                        </select>
                    </div>
                    
                    <div style="margin-bottom:15px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <label style="display:block;font-weight:bold;">Comentario:</label>
                            <span style="display:inline-flex;align-items:center;gap:8px;">
                                <span id="mu-review-translate-status" class="mu-ai-inline-status"></span>
                                <button type="button" id="mu-review-original-toggle" class="mu-ai-eye" hidden aria-expanded="false" aria-controls="mu-review-original" title="Ver el original en español">👁</button>
                                <?php // Botones numerados (1..5) que llena el JS cuando la traducción trae variantes. ?>
                                <span id="mu-review-variants" class="mu-ai-variants" role="group" aria-label="Variantes de la traducción"></span>
                                <button type="button" id="mu-review-translate" class="mu-ai-inline-btn" disabled title="Traduce el comentario en español al idioma activo">Traducir</button>
                            </span>
                        </div>

                        <?php
                        // [017] UN solo bloque: los tres idiomas son variantes del mismo campo
                        // (data-lang + hidden) y sólo la activa es visible. Los `name` no cambian
                        // y el ES conserva `required`, pero setLang lo activa sólo cuando el
                        // español está a la vista: un `required` oculto hace que el navegador
                        // bloquee el envío con un campo que no puede enfocar («not focusable»).
                        ?>
                        <div class="mu-review-lang-block">
                            <textarea id="mu-review-text" name="text" data-lang="es" required style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;min-height:100px;"></textarea>
                            <textarea id="mu-review-text-pt" name="text_pt" data-lang="pt" hidden style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;min-height:100px;"></textarea>
                            <textarea id="mu-review-text-en" name="text_en" data-lang="en" hidden style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;min-height:100px;"></textarea>
                        </div>
                    </div>

                    <?php // Comparador: el ojo del encabezado muestra u oculta el original en español. ?>
                    <div id="mu-review-original" class="mu-ai-original" hidden></div>

                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:bold;">Fecha (opcional):</label>
                        <input type="date" id="mu-review-date" name="time" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
                    </div>
                    
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:bold;">URL del perfil de Google (opcional):</label>
                        <input type="url" id="mu-review-profile-url" name="profile_url" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
                    </div>
                    
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:bold;">URL de la foto de perfil (opcional):</label>
                        <input type="url" id="mu-review-profile-photo" name="profile_photo_url" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
                    </div>
                    
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:bold;">Foto de la compra (upload):</label>
                        <input type="file" id="mu-review-purchase-photo" name="purchase_photo" accept="image/*" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
                        <input type="hidden" id="mu-review-purchase-photo-url" name="purchase_photo_url" value="">
                        <div id="mu-purchase-photo-preview" style="margin-top:10px;"></div>
                    </div>
                    
                    <div style="margin-bottom:15px;">
                        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                            <input type="checkbox" id="mu-review-hidden" name="hidden" value="1" style="width:auto;">
                            <span style="font-weight:bold;">Ocultar reseña (no se mostrará)</span>
                        </label>
                    </div>
                    
                    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px;">
                        <button type="button" id="mu-delete-review-btn" onclick="window.muReviewModal.deleteReview()" style="padding:10px 20px;background:#dc3232;color:white;border:none;border-radius:4px;cursor:pointer;display:none;">Eliminar</button>
                        <button type="button" onclick="window.muReviewModal.close()" style="padding:10px 20px;border:1px solid #5c5334;background: #daab02;border-radius:4px;cursor:pointer;">Cancelar</button>
                        <button type="submit" style="padding:10px 20px;background:#0073aa;color:white;border:none;border-radius:4px;cursor:pointer;">Guardar</button>
                    </div>
                </form>
            </div>
        </div>
        
        <?php endif; ?>
        
        <?php
        return ob_get_clean();
    }
    add_shortcode( 'mu_testimonios_section', 'mu_testimonios_section' );
}

// ============================================
// AJAX HANDLER PARA GUARDAR RESEÑAS
// ============================================

if ( ! function_exists( 'mu_ajax_save_review' ) ) {
    function mu_ajax_save_review() {
        check_ajax_referer( 'mu_review_nonce', 'nonce' );

        if ( ! mu_can_manage_reviews() ) {
            wp_send_json_error( 'No tienes permisos' );
        }

        $db_option_name = 'mu_reviews_master_db';
        $max_reviews    = 200;
        $current_db     = get_option( $db_option_name, [] );

        $review_index = isset( $_POST['review_index'] ) ? sanitize_text_field( wp_unslash( $_POST['review_index'] ) ) : '';
        $is_edit      = ( '' !== $review_index && isset( $current_db[ $review_index ] ) );

        // Índice que ya no existe (página cacheada, reseña borrada en otra
        // pestaña): error explícito. Antes caía en "nueva reseña" y duplicaba.
        if ( '' !== $review_index && ! $is_edit ) {
            wp_send_json_error( 'Reseña no encontrada. Recargá la página e intentá de nuevo.' );
        }

        // Base: la reseña existente. Conserva los campos que el formulario no
        // edita (relative_time_description, language, translated, etc.).
        $review = $is_edit ? (array) $current_db[ $review_index ] : [];

        $rating = intval( $_POST['rating'] ?? 0 );
        if ( $rating < 1 || $rating > 5 ) {
            $rating = 5;
        }

        $text = sanitize_textarea_field( wp_unslash( $_POST['text'] ?? '' ) );

        $review['author_name']       = sanitize_text_field( wp_unslash( $_POST['author_name'] ?? '' ) );
        $review['rating']            = $rating;
        $review['text']              = $text;
        $review['time']              = ! empty( $_POST['time'] ) ? strtotime( sanitize_text_field( wp_unslash( $_POST['time'] ) ) ) : time();
        $review['author_url']        = esc_url_raw( wp_unslash( $_POST['profile_url'] ?? '' ) );
        $review['profile_url']       = esc_url_raw( wp_unslash( $_POST['profile_url'] ?? '' ) );
        $review['profile_photo_url'] = esc_url_raw( wp_unslash( $_POST['profile_photo_url'] ?? '' ) );
        $review['hidden']            = isset( $_POST['hidden'] ) ? 1 : 0;

        // Traducciones del comentario ([sobrescritura dispersa]): se guarda ''
        // cuando el valor está vacío o es idéntico al español, así el front usa
        // el texto base y editar el español propaga a los idiomas sin traducción.
        foreach ( [ 'pt', 'en' ] as $lang ) {
            $value                     = sanitize_textarea_field( wp_unslash( $_POST[ 'text_' . $lang ] ?? '' ) );
            $review[ 'text_' . $lang ] = ( '' === $value || trim( $value ) === trim( $text ) ) ? '' : $value;
        }

        // Marca de origen por campo: guarda con qué español se tradujo, para poder
        // avisar "traducción desactualizada" cuando el comentario base cambia (FR-013).
        // Se recalcula SOLO si la traducción cambió en este guardado; si no cambió, se
        // conserva la marca anterior. Si se recalculara siempre, quedaría idéntica al
        // español recién guardado y el aviso no aparecería nunca.
        foreach ( [ 'pt', 'en' ] as $lang ) {
            $key      = 'text_' . $lang . '_hash';
            $has_text = ( '' !== (string) $review[ 'text_' . $lang ] );

            if ( ! $has_text ) {
                $review[ $key ] = '';
                continue;
            }

            if ( ! $is_edit ) {
                $review[ $key ] = function_exists( 'mu_ai_hash' ) ? mu_ai_hash( $text ) : '';
                continue;
            }

            $prev_text = (string) ( $current_db[ $review_index ][ 'text_' . $lang ] ?? '' );
            $changed   = ( $prev_text !== (string) $review[ 'text_' . $lang ] );

            $review[ $key ] = $changed
                ? ( function_exists( 'mu_ai_hash' ) ? mu_ai_hash( $text ) : '' )
                : (string) ( $current_db[ $review_index ][ $key ] ?? '' );
        }

        if ( ! isset( $review['purchase_photo_url'] ) ) {
            $review['purchase_photo_url'] = '';
        }

        // Manejar upload de foto de compra
        if ( isset( $_FILES['purchase_photo'] ) && isset( $_FILES['purchase_photo']['error'] ) && $_FILES['purchase_photo']['error'] === UPLOAD_ERR_OK ) {
            $upload = wp_handle_upload( $_FILES['purchase_photo'], [ 'test_form' => false ] );
            if ( ! isset( $upload['error'] ) ) {
                $review['purchase_photo_url'] = $upload['url'];
            }
        } elseif ( ! empty( $_POST['purchase_photo_url'] ) ) {
            $review['purchase_photo_url'] = esc_url_raw( wp_unslash( $_POST['purchase_photo_url'] ) );
        }

        if ( $is_edit ) {
            // Editar reseña existente
            $current_db[ $review_index ] = $review;
        } else {
            // [Duplicados] Al crear a mano, si ya hay una reseña del mismo autor no
            // se crea otra sin confirmación: el front no vuelve a verse duplicado y
            // tampoco hay que esperar a la próxima importación para descubrirlo.
            // El editor ofrece "Guardar igual" (es otra persona), que reenvía con
            // forzar_duplicado=1.
            if ( empty( $_POST['forzar_duplicado'] ) ) {
                $parecidas = mu_reviews_find_same_author( $current_db, $review );

                if ( $parecidas ) {
                    $primera = (array) $current_db[ $parecidas[0] ];
                    $cuando  = ! empty( $primera['time'] ) ? date_i18n( 'd/m/Y', (int) $primera['time'] ) : '';

                    wp_send_json_error( [
                        'code'    => 'duplicado_probable',
                        'index'   => $parecidas[0],
                        'message' => sprintf(
                            'Ya hay una reseña de %s%s. Si es la misma persona, editá la existente; si es otra con el mismo nombre, guardá igual.',
                            (string) ( $primera['author_name'] ?? '' ),
                            '' !== $cuando ? ' (' . $cuando . ')' : ''
                        ),
                    ] );
                }
            }

            // Nueva reseña
            $current_db[] = $review;
            // Mantener límite de reseñas
            $current_db = array_slice( $current_db, -$max_reviews );
        }

        update_option( $db_option_name, $current_db );

        // El set de reseñas viaja embebido en el HTML cacheado: sin purga, el
        // front sigue sirviendo el JSON viejo. Solo tras un cambio real
        // (Hash Gate, MIGRATION-GUIDE §7).
        do_action( 'litespeed_purge_all' );

        wp_send_json_success( 'Reseña guardada correctamente' );
    }
    add_action( 'wp_ajax_mu_save_review', 'mu_ajax_save_review' );
}

// ============================================
// AJAX HANDLER PARA ELIMINAR RESEÑAS
// ============================================

if ( ! function_exists( 'mu_ajax_delete_review' ) ) {
    function mu_ajax_delete_review() {
        check_ajax_referer( 'mu_review_nonce', 'nonce' );
        
        if ( ! mu_can_manage_reviews() ) {
            wp_send_json_error( 'No tienes permisos' );
        }
        
        $db_option_name = 'mu_reviews_master_db';
        $current_db = get_option( $db_option_name, [] );
        
        // Sin índice válido no se borra nada: antes el default 0 eliminaba la
        // primera reseña del listado.
        $review_index = isset( $_POST['review_index'] ) ? intval( wp_unslash( $_POST['review_index'] ) ) : -1;
        
        if ( isset( $current_db[ $review_index ] ) ) {
            // Lo borrado a mano no se reimporta: Google devuelve siempre las mismas
            // reseñas y la tarea semanal las traería de vuelta.
            mu_reviews_block_reimport( (array) $current_db[ $review_index ] );

            unset( $current_db[ $review_index ] );
            // Reindexar array para mantener continuidad
            $current_db = array_values( $current_db );
            update_option( $db_option_name, $current_db );

            // El set de reseñas viaja embebido en el HTML cacheado (Hash Gate).
            do_action( 'litespeed_purge_all' );

            wp_send_json_success( 'Reseña eliminada correctamente' );
        } else {
            wp_send_json_error( 'Reseña no encontrada' );
        }
    }
    add_action( 'wp_ajax_mu_delete_review', 'mu_ajax_delete_review' );
}

// ============================================
// AJAX HANDLER: TRAER UNA RESEÑA PARA EL EDITOR
// ============================================

if ( ! function_exists( 'mu_ajax_resolve_duplicate' ) ) {
    /**
     * Resuelve una reseña marcada como posible duplicado:
     *   restaurar → no era duplicada: se le saca la marca y vuelve a mostrarse
     *               (no toca `hidden`, que es una decisión aparte del mantenedor);
     *   eliminar  → se borra de la base.
     */
    function mu_ajax_resolve_duplicate() {
        check_ajax_referer( 'mu_review_nonce', 'nonce' );

        if ( ! mu_can_manage_reviews() ) {
            wp_send_json_error( 'Sin permisos.' );
        }

        $db_option_name = 'mu_reviews_master_db';
        $current_db     = get_option( $db_option_name, [] );
        $index          = isset( $_POST['review_index'] ) ? sanitize_text_field( wp_unslash( $_POST['review_index'] ) ) : '';
        $accion         = isset( $_POST['accion'] ) ? sanitize_text_field( wp_unslash( $_POST['accion'] ) ) : 'restaurar';

        if ( '' === $index || ! isset( $current_db[ $index ] ) ) {
            wp_send_json_error( 'Reseña no encontrada. Recargá la página e intentá de nuevo.' );
        }

        if ( 'eliminar' === $accion ) {
            array_splice( $current_db, (int) $index, 1 );
        } else {
            $current_db[ $index ]['posible_duplicado'] = false;
        }

        update_option( $db_option_name, array_values( $current_db ) );

        // El listado viaja en el HTML cacheado: sin purga el front sigue igual.
        do_action( 'litespeed_purge_all' );

        wp_send_json_success( 'ok' );
    }
    add_action( 'wp_ajax_mu_resolve_review_duplicate', 'mu_ajax_resolve_duplicate' );
}

if ( ! function_exists( 'mu_ajax_get_review' ) ) {
    /**
     * Devuelve una reseña de la base para el editor.
     *
     * El editor no puede depender del listado que quedó impreso en la página (puede
     * venir de caché o con índices viejos): esa dependencia era la causa del
     * formulario vacío al tocar «Editar». Acá la fuente de verdad es la base.
     *
     * @return void
     */
    function mu_ajax_get_review() {
        check_ajax_referer( 'mu_review_nonce', 'nonce' );

        if ( ! mu_can_manage_reviews() ) {
            wp_send_json_error( [ 'code' => 'forbidden', 'error' => 'No tenés permisos.' ] );
        }

        $index = isset( $_POST['review_index'] ) ? intval( wp_unslash( $_POST['review_index'] ) ) : -1;
        $db    = get_option( 'mu_reviews_master_db', [] );

        if ( ! isset( $db[ $index ] ) ) {
            wp_send_json_error( [ 'code' => 'not_found', 'error' => 'La reseña ya no está en el listado (¿se borró en otra pestaña?).' ] );
        }

        $review = (array) $db[ $index ];

        // Solo lo que el editor usa, con tipos explícitos.
        $out = [
            'author_name'        => (string) ( $review['author_name'] ?? '' ),
            'rating'             => (int) ( $review['rating'] ?? 5 ),
            'text'               => (string) ( $review['text'] ?? '' ),
            'time'               => (int) ( $review['time'] ?? 0 ),
            'author_url'         => (string) ( $review['author_url'] ?? '' ),
            'profile_url'        => (string) ( $review['profile_url'] ?? '' ),
            'profile_photo_url'  => (string) ( $review['profile_photo_url'] ?? '' ),
            'purchase_photo_url' => (string) ( $review['purchase_photo_url'] ?? '' ),
            'hidden'             => ! empty( $review['hidden'] ),
        ];

        $stale = [];

        foreach ( [ 'pt', 'en' ] as $lang ) {
            $out[ 'text_' . $lang ] = (string) ( $review[ 'text_' . $lang ] ?? '' );

            if ( function_exists( 'mu_ai_is_stale' ) && mu_ai_is_stale( $out['text'], $out[ 'text_' . $lang ], (string) ( $review[ 'text_' . $lang . '_hash' ] ?? '' ) ) ) {
                $stale[] = $lang;
            }
        }

        wp_send_json_success( [ 'index' => $index, 'review' => $out, 'stale' => $stale ] );
    }
    add_action( 'wp_ajax_mu_get_review', 'mu_ajax_get_review' );
}
