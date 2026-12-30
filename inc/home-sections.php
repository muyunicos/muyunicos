<?php
/**
 * Muy Únicos - Secciones de Home
 *
 * Shortcodes [mu_bestsellers_section], [mu_popcat_section] y [mu_hero_section].
 *
 * @package GeneratePress_Child
 */

if ( ! defined( 'ABSPATH' ) ) exit;
// ============================================
// SHORTCODES HOME — ENQUEUE CONDICIONAL
// Carga css/home.css + js/hero.js solo en is_front_page().
// El carrusel de bestsellers/popcat ya está cubierto por js/global-ui.js.
// ============================================

if ( ! function_exists( 'mu_home_sections_enqueue' ) ) {
    function mu_home_sections_enqueue() {
        if ( ! is_front_page() ) return;

        // El marcado y los estilos del HERO son un componente compartido con el panel de
        // banners (lienzo del editor): viven en css/components/hero-promo.css.
        $dir      = get_stylesheet_directory();
        $hero_css = $dir . '/css/components/hero-promo.css';
        $hero_ver = file_exists( $hero_css ) ? (string) filemtime( $hero_css ) : '1.0.0';

        wp_enqueue_style( 'mu-hero-promo', get_stylesheet_directory_uri() . '/css/components/hero-promo.css', [ 'mu-base' ], $hero_ver );

        wp_enqueue_script( 'mu-hero', get_stylesheet_directory_uri() . '/js/hero.js', [], '1.0.0', true );
    }
    add_action( 'wp_enqueue_scripts', 'mu_home_sections_enqueue' );
}

// ============================================
// SHORTCODE BESTSELLERS
// Uso: [mu_bestsellers_section]
// CSS: css/home.css | Carrusel JS: js/global-ui.js (initCarousels)
// ============================================

if ( ! function_exists( 'mu_bestsellers_section' ) ) {
    function mu_bestsellers_section() {
        // Obtener país actual para evitar cross-linking
        $current_country = function_exists( 'muyu_get_current_country_from_subdomain' ) 
            ? muyu_get_current_country_from_subdomain() 
            : 'AR';
        
        // Verificar si es usuario restringido (no Argentina) para filtrar productos digitales
        $is_restricted = function_exists( 'muyu_is_restricted_user' ) && muyu_is_restricted_user();
        
        // Cache key específico por país y restricción
        $cache_key = 'mu_bestsellers_html_' . $current_country . '_' . ( $is_restricted ? 'restricted' : 'all' );
        $cached    = get_transient( $cache_key );
        if ( $cached ) return $cached;

        $query_args = [
            'post_type'      => 'product',
            'posts_per_page' => 8,
            'meta_key'       => 'total_sales',
            'orderby'        => 'meta_value_num',
            'order'          => 'DESC',
            'post_status'    => 'publish',
            'tax_query'      => [ [
                'taxonomy' => 'product_visibility',
                'field'    => 'name',
                'terms'    => 'exclude-from-catalog',
                'operator' => 'NOT IN',
            ] ],
        ];
        
        // Si es usuario restringido, filtrar solo productos digitales
        if ( $is_restricted ) {
            $digital_ids = function_exists( 'muyu_get_digital_product_ids' ) 
                ? muyu_get_digital_product_ids() 
                : [];
            
            if ( ! empty( $digital_ids ) ) {
                $query_args['post__in'] = array_map( 'intval', $digital_ids );
            }
        }
        
        $query = new WP_Query( $query_args );

        ob_start();
        ?>
        <section class="mu-bestsellers mu-section">
            <div class="mu-container">
                <h2 class="mu-section-title"><?php echo esc_html__( 'Nuestros Productos Más Vendidos', 'mu' ); ?></h2>
                <div class="mu-carousel-wrapper">
                    <button class="mu-nav-btn prev" aria-label="Anterior">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><polyline points="15 18 9 12 15 6"></polyline></svg>
                    </button>
                    <button class="mu-nav-btn next" aria-label="Siguiente">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    </button>
                    <div class="mu-carousel-track">
                        <?php
                        if ( $query->have_posts() ) :
                            while ( $query->have_posts() ) : $query->the_post();
                                global $product;
                                $image_id  = $product->get_image_id();
                                $image_url = $image_id ? wp_get_attachment_image_url( $image_id, 'woocommerce_thumbnail' ) : wc_placeholder_img_src();
                                ?>
                                <div class="mu-carousel-item">
                                    <a href="<?php echo esc_url( get_permalink() ); ?>" class="mu-product-card can-hover">
                                        <?php if ( $product->is_on_sale() ) : ?>
                                            <span class="mu-product-badge">Oferta</span>
                                        <?php endif; ?>
                                        <img src="<?php echo esc_url( $image_url ); ?>" class="mu-product-image"
                                             alt="<?php echo esc_attr( get_the_title() ); ?>"
                                             width="300" height="300" loading="lazy">
                                        <h3 class="mu-product-title"><?php the_title(); ?></h3>
                                        <span class="mu-product-price"><?php echo $product->get_price_html(); ?></span>
                                        <span class="mu-product-btn"><?php echo esc_html__( 'Ver Producto', 'mu' ); ?></span>
                                    </a>
                                </div>
                            <?php endwhile;
                        else : ?>
                            <p style="text-align:center;width:100%;"><?php echo esc_html__( 'No hay productos destacados por el momento.', 'mu' ); ?></p>
                        <?php endif;
                        wp_reset_postdata();
                        ?>
                    </div>
                </div>
                <div class="mu-bestsellers-footer">
                    <a href="<?php echo esc_url( add_query_arg( 'orderby', 'popularity', wc_get_page_permalink( 'shop' ) ) ); ?>" class="mu-btn mu-btn-primary"><?php echo esc_html__( 'Ver Todos', 'mu' ); ?></a>
                </div>
            </div>
        </section>
        <?php
        $html = ob_get_clean();
        set_transient( $cache_key, $html, 12 * HOUR_IN_SECONDS );

        return $html;
    }
    add_shortcode( 'mu_bestsellers_section', 'mu_bestsellers_section' );
}

// ============================================
// SHORTCODE CATEGORÍAS POPULARES
// Uso: [mu_popcat_section]
// CSS: css/home.css | Carrusel JS: js/global-ui.js (initCarousels)
// ============================================

if ( ! function_exists( 'mu_popcat_section' ) ) {
    function mu_popcat_section() {
        // Verificar si es usuario restringido (no Argentina) para filtrar categorías
        $is_restricted = function_exists( 'muyu_is_restricted_user' ) && muyu_is_restricted_user();
        
        $current_country = function_exists( 'muyu_get_current_country_from_subdomain' ) ? muyu_get_current_country_from_subdomain() : 'AR';
        $cache_key = 'mu_popcat_html_' . $current_country . '_' . ( $is_restricted ? 'restricted' : 'all' ) . '_' . filemtime( __FILE__ );
        $cached = get_transient( $cache_key );
        if ( $cached ) return $cached;

        $all_categories = [
            [ 'href' => '/tienda/escolares/',     'img' => '/wp-content/uploads/2026/02/catescolares.webp', 'alt' => 'Etiquetas Escolares',  'title' => 'Etiquetas Escolares',  'desc' => 'Más de 150 diseños' ],
            [ 'href' => '/tienda/decoracion/',    'img' => '/wp-content/uploads/2026/02/catstickers.webp',  'alt' => 'Stickers Decorativos', 'title' => 'Stickers Decorativos', 'desc' => 'Planchas y packs' ],
            [ 'href' => '/tienda/emprendimientos/', 'img' => '/wp-content/uploads/2026/02/catetiquetas.webp', 'alt' => 'Emprendedores',       'title' => 'Emprendedores',        'desc' => 'Todo para tu marca' ],
            [ 'href' => '/tienda/outlet/',        'img' => '/wp-content/uploads/2026/02/catoutlet.webp',    'alt' => 'Outlet',               'title' => 'Outlet',               'desc' => 'Productos en oferta' ],
      ];
        
        // Categoría especial solo para países restringidos (no Argentina)
        $restricted_only_categories = [
            [
                'href' => 'https://br.muyunicos.com/eventos/', 
                'img' => '/wp-content/uploads/2026/02/catetiquetas.webp', 
                'alt' => 'Eventos', 
                'title' => 'Eventos', 
                'desc' => 'Personaliza tu evento'
            ]
        ];
        
        // Si es usuario restringido, filtrar solo categorías con productos digitales
        $categories = $all_categories;
        if ( $is_restricted ) {
            // Agregar categorías especiales para países restringidos
            $categories = array_merge( $categories, $restricted_only_categories );
            
            $digital_cat_ids = get_option( 'muyu_digital_category_ids', [] );
            
            if ( ! empty( $digital_cat_ids ) ) {
                $categories = array_filter( $categories, function( $cat ) use ( $digital_cat_ids ) {
                    // La categoría especial de eventos siempre se muestra
                    if ( isset( $cat['href'] ) && strpos( $cat['href'], 'eventos' ) !== false ) {
                        return true;
                    }
                    
                    // Obtener ID de categoría desde la URL
                    $cat_slug = basename( rtrim( $cat['href'], '/' ) );
                    $term = get_term_by( 'slug', $cat_slug, 'product_cat' );
                    return $term && in_array( $term->term_id, $digital_cat_ids );
                } );
            }
        }
        
        // Si no hay categorías después del filtrado, no mostrar la sección
        if ( empty( $categories ) ) {
            return '';
        }

        ob_start();
        ?>
        <section class="mu-section">
            <div class="mu-container">
                <h2 class="mu-section-title"><?php echo esc_html__( 'Explora Nuestras Categorías', 'mu' ); ?></h2>
                <div class="mu-carousel-wrapper">
                    <button class="mu-nav-btn prev" aria-label="Anterior">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><polyline points="15 18 9 12 15 6"></polyline></svg>
                    </button>
                    <button class="mu-nav-btn next" aria-label="Siguiente">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    </button>
                    <div class="mu-carousel-track">
                        <?php foreach ( $categories as $cat ) : ?>
                            <div class="mu-carousel-item">
                                <div class="mu-category-card can-hover">
                                    <a href="<?php echo esc_url( $cat['href'] ); ?>">
                                        <div class="mu-category-image">
                                            <img src="<?php echo esc_url( $cat['img'] ); ?>"
                                                 alt="<?php echo esc_attr( $cat['alt'] ); ?>" width="400" height="300" loading="lazy">
                                        </div>
                                        <div class="mu-category-info">
                                            <h3><?php echo esc_html( $cat['title'] ); ?></h3>
                                            <p><?php echo esc_html( $cat['desc'] ); ?></p>
                                        </div>
                                    </a>
                                </div>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </div>
            </div>
        </section>
        <?php
        $html = ob_get_clean();
        set_transient( $cache_key, $html, 12 * HOUR_IN_SECONDS );
        return $html;
    }
    add_shortcode( 'mu_popcat_section', 'mu_popcat_section' );
}

// ============================================
// SHORTCODE HERO PROMOS DINÁMICAS
// Uso: [mu_hero_section]
// Datos: gestionados desde inc/hero-banners.php (admin: WC → Marketing → Hero Banners)
// Marcado: mu_hero_slide_render() en inc/hero-banners.php — FUENTE ÚNICA del slide (la
// comparten el front y el lienzo del panel). Acá quedan el wrapper, el slider y los dots.
// CSS: css/components/hero-promo.css (encolado por mu_home_sections_enqueue)
// JS:  js/hero.js  (IIFE, autoplay 7s, swipe, dots — encolado por mu_home_sections_enqueue)
// El filtrado por fecha y el cache de transient los aplica mu_get_hero_banners().
// ============================================

if ( ! function_exists( 'mu_hero_section' ) ) {
    function mu_hero_section() {
        if ( is_admin() || ( defined( 'DOING_AJAX' ) && DOING_AJAX ) ) return '';

        $active_promos = function_exists( 'mu_get_hero_banners' ) ? mu_get_hero_banners() : [];
        if ( empty( $active_promos ) ) return '';

        // Idioma actual para mostrar versión traducida del banner
        $idioma_actual = function_exists( 'muyu_get_current_language' ) ? muyu_get_current_language() : 'es';

        // El marcado de cada slide y la resolución de idioma viven en
        // inc/hero-banners.php: mu_hero_slide_render() es la fuente única que también
        // usa el lienzo del panel (feature 013). Acá sólo queda el wrapper, el slider y
        // los dots, que son del front.
        $total = count( $active_promos );

        ob_start();
        ?>
        <section class="mu-hero-promo">
            <div class="mu-hero-promo-wrapper" data-hero-slides="<?php echo esc_attr( $total ); ?>">
                <div class="mu-hero-promo-slider" id="muHeroSlider">
                    <?php
                    foreach ( $active_promos as $idx => $promo ) {
                        echo mu_hero_slide_render( $promo, $idioma_actual, [
                            'index' => $idx,
                            'first' => ( 0 === $idx ),
                        ] );   // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML escapado dentro del renderer.
                    }
                    ?>
                    <?php if ( $total > 1 ) : ?>
                    <button type="button" class="mu-hero-promo-pause" aria-label="Pausar" aria-pressed="false">
                        <span class="mu-hero-promo-pause-icon" aria-hidden="true"></span>
                    </button>
                    <?php endif; ?>
                </div>

                <?php if ( $total > 1 ) : ?>
                <div class="mu-hero-promo-dots" role="tablist" aria-label="Promos">
                    <?php foreach ( $active_promos as $idx => $promo ) : ?>
                    <button class="mu-hero-promo-dot<?php echo 0 === $idx ? ' active' : ''; ?>"
                            role="tab" aria-controls="muHeroSlider"
                            aria-selected="<?php echo 0 === $idx ? 'true' : 'false'; ?>"
                            aria-label="Promo <?php echo $idx + 1; ?>"
                            data-hero-dot="<?php echo esc_attr( $idx ); ?>"></button>
                    <?php endforeach; ?>
                </div>
                <?php endif; ?>

            </div>
        </section>
        <?php
        return ob_get_clean();
    }
    add_shortcode( 'mu_hero_section', 'mu_hero_section' );
}
