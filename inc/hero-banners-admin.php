<?php
/**
 * Muy Únicos - Hero Banners: Panel Admin
 *
 * Submenu WC → Marketing, enqueue de assets y editor de banners.
 *
 * @package GeneratePress_Child
 */

if ( ! defined( 'ABSPATH' ) ) exit;
// ==========================================
// 2. ADMIN — SUBMENU BAJO WC MARKETING
// ==========================================

if ( is_admin() ) {

    /**
     * Registra la submenu bajo WC → Marketing.
     * Parent slug 'woocommerce-marketing' produce id 'marketing_page_mu-hero-banners'.
     */
    add_action( 'admin_menu', function() {
        add_submenu_page(
            'woocommerce-marketing',
            __( 'Hero Banners', 'mu' ),
            __( 'Hero Banners', 'mu' ),
            'manage_woocommerce',
            MU_HERO_BANNERS_SCREEN,
            'mu_hero_banners_render_admin_page'
        );
    }, 60 );

    /**
     * Carga assets solo en la pantalla del plugin.
     */
    add_action( 'admin_enqueue_scripts', function( $hook ) {
        // Hook esperado: 'marketing_page_mu-hero-banners'.
        if ( false === strpos( (string) $hook, MU_HERO_BANNERS_SCREEN ) ) {
            return;
        }

        wp_enqueue_media();

        $uri = get_stylesheet_directory_uri();
        $dir = get_stylesheet_directory();
        $ver = wp_get_theme()->get( 'Version' );

        // Cache-busting por filemtime: evita que el navegador sirva una versión
        // vieja del CSS/JS del módulo tras desplegar cambios.
        $css_file = $dir . '/css/admin-hero-banners.css';
        $js_file  = $dir . '/js/admin-hero-banners.js';
        $css_ver  = file_exists( $css_file ) ? (string) filemtime( $css_file ) : $ver;
        $js_ver   = file_exists( $js_file ) ? (string) filemtime( $js_file ) : $ver;

        // Componente compartido con el editor de reseñas (píldoras ES|PT|EN + botón
        // "Traducir con IA"): una sola definición para los dos editores.
        $pills_file = $dir . '/css/components/ai-translate-inline.css';
        $pills_ver  = file_exists( $pills_file ) ? (string) filemtime( $pills_file ) : $ver;

        // [013] El MISMO componente CSS del front: así el lienzo del editor muestra el
        // banner con sus estilos reales (y admin-hero-banners.css lo ajusta a la columna).
        $hero_css = $dir . '/css/components/hero-promo.css';
        $hero_ver = file_exists( $hero_css ) ? (string) filemtime( $hero_css ) : $ver;
        wp_enqueue_style( 'mu-hero-promo', $uri . '/css/components/hero-promo.css', [], $hero_ver );

        // La tipografía del front la aporta el tema padre (handle 'generate-google-fonts').
        // Se reusa ese handle en vez de inventar una URL: si el padre no lo registró en el
        // admin, wp_enqueue_style() no hace nada y el lienzo degrada a la fuente de
        // reemplazo (deuda declarada en MIGRATION-GUIDE §8).
        wp_enqueue_style( 'generate-google-fonts' );

        wp_enqueue_style( 'mu-ai-translate-inline', $uri . '/css/components/ai-translate-inline.css', [], $pills_ver );
        wp_enqueue_style( 'mu-admin-hero-banners', $uri . '/css/admin-hero-banners.css', [], $css_ver );
        wp_enqueue_script( 'mu-admin-hero-banners-js', $uri . '/js/admin-hero-banners.js', [ 'jquery' ], $js_ver, true );

        if ( wp_script_is( 'mu-admin-hero-banners-js', 'enqueued' ) ) {
            wp_localize_script( 'mu-admin-hero-banners-js', 'muHeroBannersData', [
                'mediaTitle'  => __( 'Seleccionar imagen del banner', 'mu' ),
                'mediaButton' => __( 'Usar esta imagen', 'mu' ),
                'removed'     => __( 'Eliminado (se descarta al guardar) · clic para deshacer', 'mu' ),
                'remove'      => __( 'Eliminar', 'mu' ),
                // Servicio de traducción con IA (botón "Traducir con IA").
                'aiUrl'       => admin_url( 'admin-ajax.php' ),
                'aiNonce'     => wp_create_nonce( 'mu_ai_nonce' ),
                // Avisos del panel de fechas (formato y rango invertido).
                'fechasMalas'   => __( 'Inicio es posterior al fin: el banner no se verá en este país.', 'mu' ),
                'fechasFormato' => __( 'Usá el formato DDMMAAAA (8 dígitos) en Inicio y Fin.', 'mu' ),
                // [012] Aviso de la repetición anual incompleta (una sola fecha).
                'fechasAnualIncompleta' => __( 'Con «Se repite cada año» hacen falta las dos fechas: con una sola, el banner se muestra siempre.', 'mu' ),
                // [013] Lienzo del editor: defaults del badge (los del front) para que la
                // vista previa muestre lo mismo cuando los campos están vacíos.
                'badgeDefaults' => mu_hero_badge_defaults(),
            ] );
        }
    } );

    /**
     * Maneja POST del formulario antes de renderizar.
     */
    add_action( 'load-marketing_page_' . MU_HERO_BANNERS_SCREEN, 'mu_hero_banners_handle_save' );
}
if ( ! function_exists( 'mu_hero_banners_handle_save' ) ) {
    function mu_hero_banners_handle_save() {
        if ( 'POST' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) {
            return;
        }
        if ( ! current_user_can( 'manage_woocommerce' ) ) {
            return;
        }
        check_admin_referer( 'mu_hero_banners_save', 'mu_hero_banners_nonce' );

        $raw     = isset( $_POST['mu_banner'] ) && is_array( $_POST['mu_banner'] ) ? wp_unslash( $_POST['mu_banner'] ) : [];
        $cleaned = [];

        // Lo almacenado se lee ANTES de limpiar: además del [Hash Gate] de más abajo,
        // sirve para saber si la traducción de un idioma cambió en este guardado
        // (marca de origen, ver el bucle).
        $before = get_option( MU_HERO_BANNERS_OPTION, null );

        // Banners guardados indexados por id (slug), para comparar traducciones.
        $before_by_id = [];
        foreach ( (array) $before as $old ) {
            if ( is_array( $old ) && '' !== (string) ( $old['id'] ?? '' ) ) {
                $before_by_id[ (string) $old['id'] ] = $old;
            }
        }

        foreach ( $raw as $b ) {
            // Saltar filas marcadas como eliminadas o totalmente vacías.
            if ( ! empty( $b['_delete'] ) ) {
                continue;
            }
            if ( empty( $b['titulo'] ) && empty( $b['imagen'] ) && empty( $b['cta_url'] ) ) {
                continue;
            }

            $clean = mu_hero_banners_sanitize_one( $b );

            // [Marca de origen] Con qué español se tradujo cada idioma, para poder
            // avisar "traducción desactualizada" cuando el banner base cambie.
            $previous = ( '' !== (string) $clean['id'] && isset( $before_by_id[ (string) $clean['id'] ] ) )
                ? $before_by_id[ (string) $clean['id'] ]
                : null;

            $cleaned[] = mu_hero_banner_with_origin_marks( $clean, $previous );
        }

        // [Hash Gate] Comparar lo nuevo contra lo almacenado con maybe_serialize()
        // y actuar solo si cambió realmente. Evita invalidar el object cache y
        // purgar la caché de página en guardados sin cambios reales.
        if ( maybe_serialize( $before ) === maybe_serialize( $cleaned ) ) {
            // Sin cambios: no se toca la opción, ni el cache, ni la caché de página.
            wp_safe_redirect( add_query_arg( [
                'page'    => MU_HERO_BANNERS_SCREEN,
                'updated' => '1',
            ], admin_url( 'admin.php' ) ) );
            exit;
        }

        update_option( MU_HERO_BANNERS_OPTION, $cleaned, false );
        // update_option() dispara el hook 'update_option_' . MU_HERO_BANNERS_OPTION,
        // que llama a mu_hero_banners_purge_cache(): los transients por país
        // quedan invalidados sin necesidad de una purga explícita adicional.

        // Purga condicional de la caché de página: el Hero se renderiza en la home
        // de todos los subdominios, así que un cambio real en los banners exige
        // regenerarla. Condicionada por el Hash Gate, en línea con la norma
        // vigente (prohibido litespeed_purge_all() incondicional).
        do_action( 'litespeed_purge_all' );

        // Redirect PRG para evitar resubmit.
        wp_safe_redirect( add_query_arg( [
            'page'    => MU_HERO_BANNERS_SCREEN,
            'updated' => '1',
        ], admin_url( 'admin.php' ) ) );
        exit;
    }
}

if ( ! function_exists( 'mu_hero_banners_render_admin_page' ) ) {
    function mu_hero_banners_render_admin_page() {
        if ( ! current_user_can( 'manage_woocommerce' ) ) {
            wp_die( esc_html__( 'No tenés permisos para acceder a esta página.', 'mu' ) );
        }

        $banners = mu_get_hero_banners_raw();
        $updated = isset( $_GET['updated'] ) && '1' === $_GET['updated'];
        ?>
        <div class="wrap mu-hero-banners-wrap">
            <h1><?php esc_html_e( 'Hero Banners — Portada', 'mu' ); ?></h1>
            <p class="description">
                <?php esc_html_e( 'Gestioná los banners del slider principal de la home. Las fechas usan formato DDMMAAAA: si dejás ambas vacías, el banner se muestra siempre. Cada banner se muestra sólo en los países tildados. Las fechas generales (píldora "Global") valen para los países sin ventana propia: elegí la píldora de un país para darle fechas distintas y el punto marcará que tiene ventana propia. En los sitios en otro idioma se usa la versión traducida de cada campo cuando está cargada; los campos vacíos (o iguales al español) muestran el español. El punto en la píldora de idioma marca los idiomas que ya tienen contenido propio. Con «Se repite cada año» en un panel de fechas, esa ventana vuelve todos los años: se ignoran los años guardados y sólo cuentan el día y el mes.', 'mu' ); ?>
            </p>

            <?php
            // [015] Estado de la purga por borde: la prueba de que el cron corrió, sin leer logs.
            // En CLI (cron del hosting) error_log() va a stderr y el `2>&1 >/dev/null` lo
            // descarta, así que este renglón es la verificación de verdad. El detalle completo
            // queda en wp-content/uploads/mu-logs/hero-borde.log.
            $purga    = get_option( 'mu_hero_banner_ultima_purga', [] );
            $esperado = (int) get_option( 'mu_hero_banner_borde_esperado', 0 );
            $agendado = ( function_exists( 'wp_next_scheduled' ) ) ? (int) wp_next_scheduled( 'mu_hero_banner_purge_borde' ) : 0;
            $atrasado = ( $esperado > 0 && $esperado <= time() && ! $agendado );
            ?>
            <p class="description mu-hero-banners-purga<?php echo $atrasado ? ' is-alerta' : ''; ?>">
                <?php
                if ( is_array( $purga ) && ! empty( $purga['ts'] ) ) {
                    printf(
                        /* translators: 1: fecha y hora de la última purga, 2: cantidad de hosts, 3: modo de purga. */
                        esc_html__( 'Última purga por borde de fecha: %1$s · %2$d host(s) · %3$s', 'mu' ),
                        esc_html( ( new DateTimeImmutable( '@' . (int) $purga['ts'] ) )->setTimezone( wp_timezone() )->format( 'd/m/Y H:i' ) ),
                        (int) ( $purga['hosts'] ?? 0 ),
                        'all' === ( $purga['modo'] ?? '' )
                            ? esc_html__( 'purga TOTAL (el plugin no expone la purga por URL)', 'mu' )
                            : esc_html__( 'por URL, host por host', 'mu' )
                    );
                } else {
                    esc_html_e( 'Todavía no hubo purgas por borde de fecha.', 'mu' );
                }

                // [016] El evento agendado: la prueba de que el cron está armado, sin esperar
                // a que pase un borde ni leer logs.
                if ( $agendado > 0 ) {
                    printf(
                        /* translators: %s: fecha y hora del próximo borde de fecha. */
                        esc_html__( ' · Próximo borde: %s', 'mu' ),
                        esc_html( ( new DateTimeImmutable( '@' . $agendado ) )->setTimezone( wp_timezone() )->format( 'd/m/Y H:i' ) )
                    );
                } else {
                    echo ' ' . esc_html__( '· Sin borde agendado (ninguna ventana de fecha tiene fin).', 'mu' );
                }

                if ( $atrasado ) {
                    echo ' ' . esc_html__( '⚠ Hay un borde pasado sin purgar: revisá el cron del hosting (MIGRATION-GUIDE §2).', 'mu' );
                }
                ?>
            </p>

            <?php if ( $updated ) : ?>
                <div class="notice notice-success is-dismissible"><p><?php esc_html_e( 'Banners actualizados.', 'mu' ); ?></p></div>
            <?php endif; ?>

            <form method="post" action="">
                <?php wp_nonce_field( 'mu_hero_banners_save', 'mu_hero_banners_nonce' ); ?>

                <div id="mu-hero-banners-list" class="mu-hero-banners-list">
                    <?php foreach ( $banners as $i => $b ) : ?>
                        <?php mu_hero_banners_render_row( $i, $b, count( $banners ) > 1 ); ?>
                    <?php endforeach; ?>
                </div>

                <p>
                    <button type="button" class="button button-secondary" id="mu-hero-banners-add">
                        + <?php esc_html_e( 'Agregar banner', 'mu' ); ?>
                    </button>
                </p>

                <?php submit_button( __( 'Guardar cambios', 'mu' ) ); ?>
            </form>

            <template id="mu-hero-banner-template"><?php mu_hero_banners_render_row( '__INDEX__', [] ); ?></template>
        </div>
        <?php
    }
}

if ( ! function_exists( 'mu_hero_banners_render_row' ) ) {
    function mu_hero_banners_render_row( $index, $b, $colapsada = false ) {
        $b = wp_parse_args( $b, [
            // Globales (no cambian por idioma)
            'id'              => '',
            'inicio'          => '',
            'fin'             => '',
            'show_free_badge' => false,
            'paises'          => [ 'AR' ],
            'fechas'          => [],
            'idioma_activo'   => 'es',
            'traducir_pt'     => false,
            'traducir_en'     => false,
            // Campos base (español)
            'titulo'                 => '',
            'descripcion'            => '',
            'eyebrow'                => '',
            'imagen'                 => '',
            'cta_texto'              => '',
            'cta_url'                => '',
            'cta_secundario_texto'   => '',
            'cta_secundario_url'     => '',
            'free_badge_text'        => '',
            'free_badge_url'         => '',
            // Traducciones (portugués)
            'titulo_pt'              => '',
            'descripcion_pt'         => '',
            'eyebrow_pt'             => '',
            'imagen_pt'              => '',
            'cta_texto_pt'           => '',
            'cta_url_pt'             => '',
            'cta_secundario_texto_pt'=> '',
            'cta_secundario_url_pt'  => '',
            'free_badge_text_pt'     => '',
            'free_badge_url_pt'      => '',
            // Traducciones (inglés)
            'titulo_en'              => '',
            'descripcion_en'         => '',
            'eyebrow_en'             => '',
            'imagen_en'              => '',
            'cta_texto_en'           => '',
            'cta_url_en'             => '',
            'cta_secundario_texto_en'=> '',
            'cta_secundario_url_en'  => '',
            'free_badge_text_en'     => '',
            'free_badge_url_en'      => '',
        ] );
        $name = 'mu_banner[' . esc_attr( $index ) . ']';

        // Datos de país e idioma activo: los necesita el resumen (chips) y el cuerpo.
        $countries_data   = function_exists( 'muyu_get_countries_data' ) ? muyu_get_countries_data() : [];
        $idioma_activo_lc = $b['idioma_activo'];              // es | en | pt (píldora activa)

        $estado_banner = mu_hero_banner_estado( $b );
        $titulo_resumen = $b['titulo'] ? wp_kses_post( $b['titulo'] ) : esc_html__( 'Nuevo banner', 'mu' );
        $mini_resumen   = (string) ( $b['imagen'] ?? '' );
        ?>
        <div class="mu-hero-banner-row<?php echo $colapsada ? ' is-folded' : ''; ?>" data-index="<?php echo esc_attr( $index ); ?>">
            <?php
            // Resumen siempre visible (features 013/014): estado, miniatura, países tildados
            // y acciones. El resto (contenido, vigencia, lienzo) vive en __body, que se pliega
            // —y nace PLEGADO cuando hay más de un banner, para que la lista se pueda leer—.
            ?>
            <div class="mu-hero-banner-row__summary">
                <button type="button" class="mu-hero-banner-row__fold" data-role="plegar" aria-expanded="<?php echo $colapsada ? 'false' : 'true'; ?>" title="<?php esc_attr_e( 'Plegar o desplegar', 'mu' ); ?>"><span aria-hidden="true">▾</span></button>

                <?php if ( '' !== $mini_resumen ) : ?>
                    <img class="mu-hero-banner-row__mini" src="<?php echo esc_url( $mini_resumen ); ?>" alt="">
                <?php endif; ?>

                <h2 class="mu-hero-banner-row__title"><?php echo $titulo_resumen; ?></h2>
                <span class="mu-hero-banner-row__estado <?php echo esc_attr( $estado_banner['clase'] ); ?>" role="status"><?php echo esc_html( $estado_banner['texto'] ); ?></span>

                <?php
                // Chips de país (feature 013): el checkbox ES el chip, así que activar un país
                // y elegir el ámbito de sus fechas son el MISMO control. El punto (data-has-fechas)
                // marca los países con ventana propia, como antes.
                ?>
                <?php
                // Chips de país (014): SÓLO los tildados, que son los que importan de un
                // vistazo. Los que quedan libres viven en el selector "+N" (mismo checkbox,
                // así el POST no cambia: cada país aparece una sola vez, en un lugar o en el
                // otro). El punto (data-has-fechas) marca los que tienen ventana propia.
                $chip_markup = function ( $code, $c, $activo ) use ( $b, $name ) {
                    $ini  = (string) ( $b['fechas'][ $code ]['inicio'] ?? '' );
                    $fin  = (string) ( $b['fechas'][ $code ]['fin'] ?? '' );
                    $anu  = (string) ( $b['fechas'][ $code ]['anual'] ?? '' );
                    $pro  = ( '' !== $ini || '' !== $fin || '' !== $anu );
                    $titu = $c['name'] . ( $pro ? __( ' · tiene ventana propia', 'mu' ) : '' );
                    ?>
                    <label class="mu-hero-banner-chip<?php echo $activo ? ' is-active' : ''; ?>"
                           data-pais="<?php echo esc_attr( $code ); ?>"
                           data-has-fechas="<?php echo $pro ? '1' : '0'; ?>"
                           title="<?php echo esc_attr( $titu ); ?>">
                        <input type="checkbox" name="<?php echo esc_attr( $name ); ?>[paises][]" value="<?php echo esc_attr( $code ); ?>"<?php checked( $activo ); ?>>
                        <span><?php echo esc_html( $code ); ?></span>
                    </label>
                    <?php
                };

                $chips_on   = [];
                $chips_off  = [];
                foreach ( $countries_data as $code => $c ) {
                    if ( in_array( $code, $b['paises'], true ) ) {
                        $chips_on[ $code ] = $c;
                    } else {
                        $chips_off[ $code ] = $c;
                    }
                }
                ?>
                <span class="mu-hero-banner-chips" role="group" aria-label="<?php esc_attr_e( 'Países donde se muestra el banner', 'mu' ); ?>">
                    <?php foreach ( $chips_on as $code => $c ) { $chip_markup( $code, $c, true ); } ?>
                    <details class="mu-hero-banner-chips-mas"<?php echo $chips_off ? '' : ' hidden'; ?>>
                        <summary title="<?php esc_attr_e( 'Agregar países', 'mu' ); ?>">+<span data-role="chips-libres"><?php echo (int) count( $chips_off ); ?></span></summary>
                        <div class="mu-hero-banner-chips-lista">
                            <?php foreach ( $chips_off as $code => $c ) { $chip_markup( $code, $c, false ); } ?>
                        </div>
                    </details>
                </span>

                <span class="mu-hero-banner-row__acciones">
                    <button type="button" class="button-link mu-hero-banner-row__accion" data-role="duplicar"><?php esc_html_e( 'Duplicar', 'mu' ); ?></button>
                    <details class="mu-hero-banner-row__menu">
                        <summary title="<?php esc_attr_e( 'Más acciones', 'mu' ); ?>">⋯</summary>
                        <div class="mu-hero-banner-row__menu-lista">
                            <button type="button" class="button-link" data-role="subir">▲ <?php esc_html_e( 'Subir', 'mu' ); ?></button>
                            <button type="button" class="button-link" data-role="bajar">▼ <?php esc_html_e( 'Bajar', 'mu' ); ?></button>
                            <button type="button" class="button-link-delete mu-hero-banner-row__remove"><?php esc_html_e( 'Eliminar', 'mu' ); ?></button>
                        </div>
                    </details>
                </span>
                <input type="hidden" name="<?php echo esc_attr( $name ); ?>[_delete]" value="0" class="mu-hero-banner-row__delete-flag">
            </div>

            <div class="mu-hero-banner-row__body">
            <?php
            // [017] El toolbar de idioma (píldoras, variantes de IA y «Traducir») ya NO tiene
            // barra propia: vive en la línea del primer grupo de campos, dentro del bloque
            // único de idioma. Antes, con un bloque por idioma, cualquier cosa dentro de un
            // bloque se ocultaba al cambiar de idioma: por eso el toolbar tenía que estar
            // afuera. Acá queda sólo el idioma activo (lo lee el JS desde la fila).
            ?>
            <input type="hidden" name="<?php echo esc_attr( $name ); ?>[idioma_activo]" value="<?php echo esc_attr( $idioma_activo_lc ); ?>" class="mu-hero-banner-idioma-valor">


            <?php
            // [M4] Avisos de fecha visibles en la lista, sin abrir el panel: una fecha
            // inválida guardada se ignora (el banner se muestra siempre) y un rango
            // invertido hace que ese ámbito no lo vea nunca.
            $avisos = mu_hero_banner_avisos( $b );
            $rotular = function ( $ambito ) {
                return '' === $ambito ? __( 'Fechas generales', 'mu' ) : $ambito;
            };
            ?>
            <?php if ( $avisos['invalidas'] || $avisos['invertidas'] || $avisos['anuales_incompletas'] ) : ?>
            <p class="mu-hero-banner-row__alert" role="status">
                <?php if ( $avisos['invalidas'] ) : ?>
                    <span>
                        <?php
                        printf(
                            /* translators: %s: ámbito (país o fechas generales). */
                            esc_html__( '%s: hay una fecha inválida guardada; se ignora hasta corregirla.', 'mu' ),
                            esc_html( implode( ', ', array_map( $rotular, $avisos['invalidas'] ) ) )
                        );
                        ?>
                    </span>
                <?php endif; ?>
                <?php if ( $avisos['invertidas'] ) : ?>
                    <span>
                        <?php
                        printf(
                            /* translators: %s: ámbito (país o fechas generales). */
                            esc_html__( '%s: el inicio es posterior al fin; ese ámbito no ve el banner.', 'mu' ),
                            esc_html( implode( ', ', array_map( $rotular, $avisos['invertidas'] ) ) )
                        );
                        ?>
                    </span>
                <?php endif; ?>
                <?php if ( $avisos['anuales_incompletas'] ) : ?>
                    <span>
                        <?php
                        printf(
                            /* translators: %s: ámbito (país o fechas generales). */
                            esc_html__( '%s: la repetición anual quedó con una sola fecha, así que el banner se muestra siempre; completá Inicio y Fin.', 'mu' ),
                            esc_html( implode( ', ', array_map( $rotular, $avisos['anuales_incompletas'] ) ) )
                        );
                        ?>
                    </span>
                <?php endif; ?>
            </p>
            <?php endif; ?>

            <div class="mu-hero-banner-row__grid">
                <?php
                // Lienzo del editor (feature 013): el banner REAL, renderizado con la MISMA
                // pieza que el front (mu_hero_slide_render) y sincronizado con el formulario
                // por el JS (data-mu). No guarda nada: es vista.
                $anchos = [
                    '1280' => __( 'Escritorio', 'mu' ),
                    '390'  => __( 'Móvil', 'mu' ),
                ];
                ?>
                <div class="mu-hero-banner-canvas-block mu-hero-banner-row__full">
                    <div class="mu-hero-banner-canvas-head">
                        <strong><?php esc_html_e( 'Vista previa editable', 'mu' ); ?></strong>
                        <span class="mu-hero-banner-canvas-widths" role="group" aria-label="<?php esc_attr_e( 'Ancho de la vista previa', 'mu' ); ?>">
                            <?php foreach ( $anchos as $ancho => $etiqueta ) : ?>
                                <button type="button"
                                        class="mu-hero-banner-canvas-w<?php echo '1280' === (string) $ancho ? ' is-active' : ''; ?>"
                                        data-ancho="<?php echo esc_attr( $ancho ); ?>"><?php echo esc_html( $etiqueta ); ?></button>
                            <?php endforeach; ?>
                        </span>
                        <span class="mu-lang-hint"><?php esc_html_e( 'Se actualiza mientras escribís y sigue el idioma activo. Clic en el banner para ir a su campo.', 'mu' ); ?></span>
                    </div>
                    <div class="mu-hero-banner-canvas" data-mu-canvas data-ancho="1280" data-idioma="<?php echo esc_attr( $idioma_activo_lc ); ?>">
                        <div class="mu-hero-banner-canvas-inner">
                            <div class="mu-hero-promo-slider">
                                <?php
                                echo mu_hero_slide_render( $b, $idioma_activo_lc, [
                                    'index' => 0,
                                    'first' => true,
                                    'mu'    => true,
                                ] );   // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML escapado dentro del renderer.
                                ?>
                            </div>
                        </div>
                    </div>
                </div>

                <?php
                // Los 10 campos que existen por idioma (base ES + sufijos _pt / _en).
                // Se declaran una sola vez para que el bloque de español y las
                // réplicas de cada idioma sean idénticos.
                $lang_fields = [
                    'titulo'               => [ 'type' => 'text',     'label' => __( 'Título (HTML permitido — <span class="mu-highlight">…</span>)', 'mu' ) ],
                    'descripcion'          => [ 'type' => 'textarea', 'label' => __( 'Descripción', 'mu' ) ],
                    'eyebrow'              => [ 'type' => 'text',     'label' => __( 'Eyebrow', 'mu' ) ],
                    'imagen'               => [ 'type' => 'image',    'label' => __( 'Imagen de fondo', 'mu' ) ],
                    'cta_texto'            => [ 'type' => 'text',     'label' => __( 'CTA principal — texto', 'mu' ) ],
                    'cta_url'              => [ 'type' => 'text',     'label' => __( 'CTA principal — URL o ruta relativa', 'mu' ) ],
                    'cta_secundario_texto' => [ 'type' => 'text',     'label' => __( 'CTA secundario — texto', 'mu' ) ],
                    'cta_secundario_url'   => [ 'type' => 'text',     'label' => __( 'CTA secundario — URL o ruta relativa', 'mu' ) ],
                    'free_badge_text'      => [ 'type' => 'text',     'label' => __( 'Badge — Texto (HTML permitido)', 'mu' ) ],
                    'free_badge_url'       => [ 'type' => 'text',     'label' => __( 'Badge — URL o ruta relativa', 'mu' ) ],
                ];
                $full_fields = [ 'titulo', 'descripcion', 'eyebrow', 'imagen', 'free_badge_text', 'free_badge_url' ];

                // [014] Agrupación y ORDEN del contenido: los campos se muestran agrupados por
                // lo que SON y en el orden en que aparecen en el banner (eyebrow → título →
                // descripción → botones → imagen), no en el orden en que se guardan. Antes los
                // 10 campos salían en una lista plana y con el mismo peso.
                $grupos_campos = [
                    __( 'Texto', 'mu' )   => [ 'eyebrow', 'titulo', 'descripcion' ],
                    __( 'Botones', 'mu' ) => [ 'cta_texto', 'cta_url', 'cta_secundario_texto', 'cta_secundario_url', 'free_badge_text', 'free_badge_url' ],
                    __( 'Imagen', 'mu' )  => [ 'imagen' ],
                ];

                // [017] UN solo bloque de idioma: cada campo trae sus TRES variantes (es, pt, en)
                // dentro de un .mu-hero-banner-variante y sólo la activa es visible. Se oculta con
                // `hidden` y NUNCA con `disabled`: un campo deshabilitado no viaja en el POST y se
                // perderían las traducciones al guardar. Los `name` no cambian (…[titulo],
                // …[titulo_pt], …[titulo_en]): el contrato con el guardado queda intacto.
                $variantes = [ '' => 'es', '_pt' => 'pt', '_en' => 'en' ];

                // Toolbar de idioma: píldoras ES|PT|EN, variantes de IA y «Traducir». Vive en la
                // línea del primer grupo de campos: no necesita barra propia y, al estar dentro
                // del bloque único, no puede quedar oculto por el cambio de idioma.
                $render_toolbar_idioma = function () use ( $b, $idioma_activo_lc ) {
                    ?>
                    <span class="mu-hero-banner-row__head">
                        <span class="mu-lang-pills" role="group" aria-label="<?php esc_attr_e( 'Idioma del banner', 'mu' ); ?>">
                            <?php
                            foreach ( [ 'es' => 'Español', 'pt' => 'Portugués (Brasil)', 'en' => 'Inglés' ] as $code => $label ) :
                                $tiene = 'es' !== $code && mu_hero_banner_lang_has_translation( $b, $code );
                                ?>
                                <button type="button"
                                        class="mu-lang-pill<?php echo $idioma_activo_lc === $code ? ' is-active' : ''; ?>"
                                        data-lang="<?php echo esc_attr( $code ); ?>"
                                        data-has-translation="<?php echo $tiene ? '1' : '0'; ?>"
                                        title="<?php echo esc_attr( $label ); ?>"><?php echo esc_html( strtoupper( $code ) ); ?></button>
                            <?php endforeach; ?>
                        </span>

                        <?php
                        // Variantes (una versión por persona): los botones numerados los llena el
                        // JS cuando la respuesta del servicio trae más de una versión. Mismo
                        // componente que el editor de reseñas.
                        ?>
                        <span class="mu-ai-variants" data-role="ai-variants" role="group" aria-label="<?php esc_attr_e( 'Variantes de la traducción', 'mu' ); ?>"></span>

                        <?php // Traduce del español al idioma activo; nunca guarda. ?>
                        <span class="mu-hero-banner-ai">
                            <span class="mu-ai-inline-status" data-role="ai-status"></span>
                            <button type="button"
                                    class="mu-ai-inline-btn mu-hero-banner-ai-btn"
                                    data-role="ai-btn"
                                    data-fields="<?php echo esc_attr( implode( ',', mu_hero_banner_lang_fields() ) ); ?>"
                                    data-source-lang="es"
                                    title="<?php esc_attr_e( 'Traduce los textos del banner del español al idioma activo', 'mu' ); ?>"
                                    <?php echo 'es' === $idioma_activo_lc ? 'disabled' : ''; ?>>
                                <?php esc_html_e( 'Traducir', 'mu' ); ?>
                            </button>
                        </span>
                    </span>
                    <?php
                };

                // Renderiza un campo con sus tres variantes de idioma. El `name` de cada una es el
                // de siempre ('' para ES, '_pt' y '_en' para las traducciones).
                $render_campo = function ( $field ) use ( $name, $b, $lang_fields, $full_fields, $variantes, $idioma_activo_lc ) {
                    $type  = $lang_fields[ $field ]['type'];
                    $label = $lang_fields[ $field ]['label'];
                    $full  = in_array( $field, $full_fields, true ) ? ' mu-hero-banner-row__full' : '';
                    $clase = trim( 'mu-hero-banner-campo' . $full . ( 'image' === $type ? ' mu-hero-banner-row__image' : '' ) );
                    ?>
                    <p class="<?php echo esc_attr( $clase ); ?>">
                        <label><strong><?php echo esc_html( $label ); ?></strong></label>
                        <?php
                        foreach ( $variantes as $suffix => $idioma ) :
                            $key    = $field . $suffix;
                            $value  = isset( $b[ $key ] ) ? (string) $b[ $key ] : '';
                            $input  = $name . '[' . $key . ']';
                            $data   = ' data-field="' . esc_attr( $field ) . '"';
                            $activo = ( $idioma_activo_lc === $idioma );
                            ?>
                            <span class="mu-hero-banner-variante" data-lang="<?php echo esc_attr( $idioma ); ?>"<?php echo $activo ? '' : ' hidden'; ?>>
                                <?php if ( 'image' === $type ) : ?>
                                    <span class="mu-hero-banner-row__image-controls">
                                        <input type="text" name="<?php echo esc_attr( $input ); ?>" value="<?php echo esc_attr( $value ); ?>"<?php echo $data; ?> class="large-text mu-hero-banner-row__image-url" placeholder="/wp-content/uploads/...">
                                        <button type="button" class="button mu-hero-banner-row__image-pick"><?php esc_html_e( 'Elegir imagen', 'mu' ); ?></button>
                                    </span>
                                    <img src="<?php echo esc_url( $value ); ?>" alt="" class="mu-hero-banner-row__image-preview"<?php echo $value ? '' : ' style="display:none;"'; ?>>
                                <?php elseif ( 'textarea' === $type ) : ?>
                                    <textarea name="<?php echo esc_attr( $input ); ?>" rows="2"<?php echo $data; ?> class="large-text"><?php echo esc_textarea( $value ); ?></textarea>
                                <?php else : ?>
                                    <input type="text" name="<?php echo esc_attr( $input ); ?>" value="<?php echo esc_attr( $value ); ?>"<?php echo $data; ?> class="large-text">
                                <?php endif; ?>
                            </span>
                        <?php endforeach; ?>
                    </p>
                    <?php
                };
                ?>

                <!-- [017] Bloque ÚNICO de idioma: los tres idiomas viven acá dentro, como variantes
                     de cada campo. El toolbar (píldoras + variantes de IA + «Traducir») va en la
                     línea del primer grupo: no necesita barra propia y no puede quedar oculto al
                     cambiar de idioma. Un campo vacío o igual al español no se guarda, y el front
                     muestra el español: el punto de la píldora sale de ese contenido guardado. -->
                <div class="mu-hero-banner-lang-block">
                    <?php // Avisos del idioma que se está editando (cada uno viaja con su idioma). ?>
                    <?php foreach ( [ 'pt', 'en' ] as $lang ) : ?>
                        <?php if ( mu_hero_banner_lang_is_stale( $b, $lang ) ) : ?>
                            <p class="mu-lang-hint mu-hero-banner-stale" data-lang="<?php echo esc_attr( $lang ); ?>"<?php echo $idioma_activo_lc === $lang ? '' : ' hidden'; ?> role="status">
                                <?php esc_html_e( 'El texto en español cambió después de esta traducción: conviene revisarla (o volver a traducirla con IA).', 'mu' ); ?>
                            </p>
                        <?php endif; ?>
                    <?php endforeach; ?>

                    <?php $primer_grupo = true; ?>
                    <?php foreach ( $grupos_campos as $titulo_grupo => $campos_grupo ) : ?>
                        <p class="mu-hero-banner-group-title">
                            <span class="mu-hero-banner-group-title__texto"><?php echo esc_html( $titulo_grupo ); ?></span>
                            <?php if ( $primer_grupo ) { $render_toolbar_idioma(); } ?>
                        </p>
                        <div class="mu-hero-banner-fields-grid">
                            <?php foreach ( $campos_grupo as $field ) { $render_campo( $field ); } ?>
                        </div>
                        <?php $primer_grupo = false; ?>
                    <?php endforeach; ?>

                    <?php // Recordatorio del idioma activo. ?>
                    <?php foreach ( [ 'pt', 'en' ] as $lang ) : ?>
                        <p class="mu-lang-hint" data-lang="<?php echo esc_attr( $lang ); ?>"<?php echo $idioma_activo_lc === $lang ? '' : ' hidden'; ?>>
                            <?php esc_html_e( 'Lo que dejes vacío (o igual al español) muestra el español en el sitio.', 'mu' ); ?>
                        </p>
                    <?php endforeach; ?>
                </div>

                <!-- Bloque global: no cambia por idioma -->
                <div class="mu-hero-banner-globals-block">
                    <?php
                    // Identidad de la fila (feature 013): el ID y la casilla del badge. Las
                    // FECHAS se mudaron a la tabla de vigencia, que muestra todos los ámbitos
                    // a la vez (antes había una píldora = pestaña por país).
                    ?>
                    <p class="mu-hero-banner-globals-title">
                        <strong><?php esc_html_e( 'Ajustes de la fila (iguales en todos los idiomas)', 'mu' ); ?></strong>
                        <span class="mu-lang-hint"><?php esc_html_e( 'Identidad y badge. El TEXTO del badge se edita por idioma, en el grupo «Botones».', 'mu' ); ?></span>
                    </p>

                    <?php
                    // Campo de fecha (DDMMAAAA). El nombre completo se arma afuera: las
                    // generales usan [inicio]/[fin] y cada país [fechas][PAIS][inicio].
                    //
                    // SIN `pattern`: los paneles se ocultan al cambiar de píldora y un
                    // campo oculto con formato inválido bloquea el envío con un
                    // "not focusable" que no se ve. El formato lo avisa el JS (aviso del
                    // panel) y lo sanea el servidor, igual que antes.
                    $render_fecha = function ( $field, $label, $input, $valor, $placeholder ) {
                        ?>
                        <span class="mu-hero-banner-fechas-field">
                            <label><strong><?php echo esc_html( $label ); ?></strong></label>
                            <input type="text" name="<?php echo esc_attr( $input ); ?>" value="<?php echo esc_attr( $valor ); ?>" data-fecha="<?php echo esc_attr( $field ); ?>" maxlength="8" inputmode="numeric" placeholder="<?php echo esc_attr( $placeholder ); ?>" class="regular-text">
                        </span>
                        <?php
                    };
                    ?>
                    <div class="mu-hero-banner-fields-grid">
                        <p>
                            <label><strong><?php esc_html_e( 'ID (slug)', 'mu' ); ?></strong></label>
                            <input type="text" name="<?php echo esc_attr( $name ); ?>[id]" value="<?php echo esc_attr( $b['id'] ); ?>" class="regular-text">
                        </p>
                        <!-- Las fechas generales viven en la tabla de vigencia (feature 013) -->
                        <p>
                            <label>
                                <input type="checkbox" name="<?php echo esc_attr( $name ); ?>[show_free_badge]" value="1" <?php checked( ! empty( $b['show_free_badge'] ) ); ?>>
                                <strong><?php esc_html_e( 'Mostrar badge promo', 'mu' ); ?></strong>
                            </label>
                        </p>

                    <?php
                    // VIGENCIA (feature 013): todos los ámbitos a la vez, en una tabla. Antes
                    // había que elegir una píldora por país para ver cada ventana; ahora se ven
                    // juntas y la columna «Se ve» dice qué resulta con lo guardado, en el huso
                    // del ámbito (la pregunta «¿medianoche de dónde?», respondida a la vista).
                    $render_fila_vigencia = function ( $ambito ) use ( $render_fecha, $b, $name, $countries_data ) {
                        $es_global = ( '' === $ambito );
                        $c         = $es_global ? [ 'name' => '' ] : ( $countries_data[ $ambito ] ?? [ 'name' => '' ] );
                        $tildado   = $es_global || in_array( $ambito, $b['paises'], true );

                        $campo_ini = $es_global ? $name . '[inicio]' : $name . '[fechas][' . $ambito . '][inicio]';
                        $campo_fin = $es_global ? $name . '[fin]' : $name . '[fechas][' . $ambito . '][fin]';
                        $campo_anu = $es_global ? $name . '[anual]' : $name . '[fechas][' . $ambito . '][anual]';

                        $ini = $es_global ? (string) $b['inicio'] : (string) ( $b['fechas'][ $ambito ]['inicio'] ?? '' );
                        $fin = $es_global ? (string) $b['fin'] : (string) ( $b['fechas'][ $ambito ]['fin'] ?? '' );

                        // Las generales quedan como placeholder de cada país: se VE la herencia.
                        $ph_ini = ( '' !== (string) $b['inicio'] ) ? (string) $b['inicio'] : '01012026';
                        $ph_fin = ( '' !== (string) $b['fin'] ) ? (string) $b['fin'] : '31122026';

                        $tz        = mu_hero_banner_pais_tz( $ambito );
                        $ventana_e = mu_hero_banner_ventana_instantes( $b, $ambito );
                        $nota      = mu_hero_banner_anual_efectivo( $b, $ambito ) ? ' · ' . __( 'cada año', 'mu' ) : '';

                        // [014] ¿Este ámbito tiene ventana propia? Las que no, se ocultan: la
                        // tabla muestra Global + excepciones (con "ver todos" se ven igual).
                        $es_exc = ! $es_global && mu_hero_banner_pais_es_excepcion( $b, $ambito );
                        $clase  = 'mu-hero-banner-fechas-block'
                            . ( $tildado ? '' : ' is-inactivo' )
                            . ( $es_global ? '' : ( $es_exc ? ' is-excepcion' : ' is-hereda' ) );
                        ?>
                        <tr class="<?php echo esc_attr( $clase ); ?>"
                            data-pais="<?php echo esc_attr( $ambito ); ?>"
                            data-tildado="<?php echo $tildado ? '1' : '0'; ?>"
                            data-es-excepcion="<?php echo $es_exc ? '1' : '0'; ?>">
                            <th scope="row">
                                <?php if ( $es_global ) : ?>
                                    <strong><?php esc_html_e( 'Global', 'mu' ); ?></strong>
                                <?php else : ?>
                                    <strong><?php echo esc_html( $ambito ); ?></strong>
                                    <span class="mu-lang-hint"><?php echo esc_html( $c['name'] ); ?></span>
                                <?php endif; ?>
                            </th>
                            <td><?php $render_fecha( 'inicio', __( 'Inicio', 'mu' ), $campo_ini, $ini, $ph_ini ); ?></td>
                            <td><?php $render_fecha( 'fin', __( 'Fin', 'mu' ), $campo_fin, $fin, $ph_fin ); ?></td>
                            <td>
                                <label class="mu-hero-banner-anual-field">
                                    <input type="hidden" name="<?php echo esc_attr( $campo_anu ); ?>" value="0">
                                    <input type="checkbox" name="<?php echo esc_attr( $campo_anu ); ?>" value="1" data-role="anual" <?php checked( mu_hero_banner_anual_efectivo( $b, $ambito ) ); ?>>
                                    <span class="screen-reader-text"><?php esc_html_e( 'Se repite cada año', 'mu' ); ?></span>
                                </label>
                            </td>
                            <td class="mu-hero-banner-vigencia-ver">
                                <?php
                                if ( null === $ventana_e ) {
                                    esc_html_e( 'Siempre', 'mu' );
                                } else {
                                    echo esc_html( sprintf(
                                        '%1$s → %2$s (%3$s)%4$s',
                                        ( new DateTimeImmutable( '@' . $ventana_e[0] ) )->setTimezone( $tz )->format( 'd/m/Y' ),
                                        ( new DateTimeImmutable( '@' . $ventana_e[1] ) )->setTimezone( $tz )->format( 'd/m/Y' ),
                                        // [014] En Global el "huso" es el del sitio, que suele estar
                                        // configurado por offset: "-03:00" no dice nada.
                                        $es_global ? __( 'huso del sitio', 'mu' ) : $tz->getName(),
                                        $nota
                                    ) );
                                }
                                ?>
                                <span class="mu-lang-hint mu-hero-banner-fechas-warning" data-role="fechas-warning" hidden></span>
                            </td>
                            <td>
                                <button type="button" class="mu-hero-banner-vigencia-limpiar" data-role="limpiar-ventana" title="<?php esc_attr_e( 'Borrar las fechas de este ámbito', 'mu' ); ?>">&times;</button>
                            </td>
                        </tr>
                        <?php
                    };
                    ?>

                    <div class="mu-hero-banner-vigencia mu-hero-banner-row__full">
                        <p class="mu-hero-banner-globals-title">
                            <strong><?php esc_html_e( 'Vigencia (fechas DDMMAAAA)', 'mu' ); ?></strong>
                            <span class="mu-lang-hint"><?php esc_html_e( 'Medianoche LOCAL de cada país. Lo que dejés vacío (o igual a Global) hereda de Global; con los dos campos vacíos el banner se muestra siempre en ese ámbito.', 'mu' ); ?></span>
                        </p>
                        <div class="mu-hero-banner-tabla-scroll">
                        <table class="mu-hero-banner-tabla">
                            <thead>
                                <tr>
                                    <th scope="col"><?php esc_html_e( 'Ámbito', 'mu' ); ?></th>
                                    <th scope="col"><?php esc_html_e( 'Inicio', 'mu' ); ?></th>
                                    <th scope="col"><?php esc_html_e( 'Fin', 'mu' ); ?></th>
                                    <th scope="col"><?php esc_html_e( 'Cada año', 'mu' ); ?></th>
                                    <th scope="col"><?php esc_html_e( 'Se ve', 'mu' ); ?></th>
                                    <th scope="col"><span class="screen-reader-text"><?php esc_html_e( 'Limpiar', 'mu' ); ?></span></th>
                                </tr>
                            </thead>
                            <tbody>
                                <?php
                                $render_fila_vigencia( '' );

                                $n_exc = count( mu_hero_banner_excepciones( $b ) );
                                ?>
                                <tr class="mu-hero-banner-vigencia-acciones">
                                    <td colspan="6">
                                        <span class="mu-lang-hint">
                                            <?php
                                            printf(
                                                /* translators: 1: países que heredan, 2: total de países. */
                                                esc_html__( 'La ventana general la usan %1$d de %2$d países.', 'mu' ),
                                                count( $countries_data ) - $n_exc,
                                                count( $countries_data )
                                            );
                                            ?>
                                        </span>
                                        <span class="mu-hero-banner-vigencia-controles">
                                            <label class="mu-lang-hint">
                                                <input type="checkbox" data-role="ver-todos">
                                                <?php esc_html_e( 'ver todos los países', 'mu' ); ?>
                                            </label>
                                            <details class="mu-hero-banner-excepcion-add">
                                                <summary><?php esc_html_e( '+ excepción por país', 'mu' ); ?></summary>
                                                <div class="mu-hero-banner-chips-lista">
                                                    <?php
                                                    foreach ( $countries_data as $code => $c ) :
                                                        if ( mu_hero_banner_pais_es_excepcion( $b, $code ) ) {
                                                            continue;   // ya tiene ventana propia
                                                        }
                                                        ?>
                                                        <button type="button" class="mu-hero-banner-chip" data-role="nueva-excepcion" data-pais="<?php echo esc_attr( $code ); ?>" title="<?php echo esc_attr( $c['name'] ); ?>"><?php echo esc_html( $code ); ?></button>
                                                    <?php endforeach; ?>
                                                </div>
                                            </details>
                                        </span>
                                    </td>
                                </tr>
                                <?php
                                foreach ( array_keys( $countries_data ) as $code ) {
                                    $render_fila_vigencia( (string) $code );
                                }
                                ?>
                            </tbody>
                        </table>
                        </div>
                    </div>
                    </div>
                </div>
            </div>
            </div><!-- /.mu-hero-banner-row__body -->
        </div>
        <?php
    }
}
