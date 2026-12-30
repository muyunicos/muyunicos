<?php
/**
 * Muy Únicos - Componentes UI y UX
 *
 * Incluye:
 * - WPLingua body class (ocultar switcher en subdominios sin multilenguaje)
 * - Iconos del header (búsqueda, cuenta, carrito)
 * - Custom Footer
 * - Formulario de búsqueda customizado
 * - Botón flotante de WhatsApp
 * - Shortcode de compartir (refactorizado)
 * - Canonical URL para Google Site Kit
 * - Mover descripción de categoría al final del loop
 * - Mostrar "¡Gratis!" en productos con precio $0
 * - Desactivar Imagen Destacada en cabecera
 *
 * Las reseñas/testimonios viven en inc/reviews.php.
 * Los shortcodes de home viven en inc/home-sections.php.
 *
 * @package GeneratePress_Child
 * @since 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) exit;

// ============================================
// WPLINGUA — BODY CLASS
// ============================================

if ( ! function_exists( 'mu_wplng_body_class' ) ) {
    function mu_wplng_body_class( $classes ) {
        // Allowlist derivada del mapa host->pais (muyu_host_to_country_map): hosts de
        // los paises con prefijo de idioma (/pt, /en). Fallback minimo si faltan los
        // helpers de geo.php.
        $allowed_hosts = [];
        if ( function_exists( 'muyu_host_to_country_map' ) && function_exists( 'muyu_country_language_prefix' ) ) {
            foreach ( muyu_host_to_country_map() as $host => $code ) {
                if ( '' !== muyu_country_language_prefix( $code ) ) {
                    $allowed_hosts[] = $host;
                }
            }
        }
        if ( empty( $allowed_hosts ) ) {
            $allowed_hosts = [ 'us.muyunicos.com', 'br.muyunicos.com' ];
        }
        $host = function_exists( 'muyu_normalize_host' ) ? muyu_normalize_host() : '';
        if ( ! in_array( $host, $allowed_hosts, true ) ) {
            $classes[] = 'mu-wplng-hide';
        }
        return $classes;
    }
    add_filter( 'body_class', 'mu_wplng_body_class' );
}

// ============================================
// ICONOS DEL HEADER
// ============================================

if ( ! function_exists( 'mu_header_icons' ) ) {
    function mu_header_icons() {
        if ( ! function_exists( 'WC' ) ) return;

        $cart_count       = ( null !== WC()->cart ) ? WC()->cart->get_cart_contents_count() : 0;
        $is_logged_in     = is_user_logged_in();
        $my_account_url   = wc_get_page_permalink( 'myaccount' );
        $edit_account_url = wc_get_account_endpoint_url( 'edit-account' );
        $downloads_url    = wc_get_account_endpoint_url( 'downloads' );
        $logout_url       = wp_logout_url( home_url() );
        $account_label    = $is_logged_in ? 'Mi cuenta' : 'Ingresar';
        ?>
        <div class="mu-header-icons">
            <a class="mu-header-icon mu-icon-help" href="<?php echo esc_url( home_url( '/terminos/' ) ); ?>" title="Ayuda">
                <span class="mu-icon-wrapper"><?php echo mu_get_icon( 'help' ); ?></span>
                <span class="mu-icon-label"></span>
            </a>
            <a class="mu-header-icon mu-icon-search" href="#" role="button" aria-label="Buscar" data-gpmodal-trigger="gp-search">
                <span class="mu-icon-wrapper"><?php echo mu_get_icon( 'search' ); ?></span>
                <span class="mu-icon-label">Buscar</span>
            </a>
            <div class="mu-account-dropdown-wrap">
                <a class="mu-header-icon mu-icon-account mu-open-auth-modal" href="<?php echo esc_url( $my_account_url ); ?>" title="<?php echo esc_attr( $account_label ); ?>">
                    <span class="mu-icon-wrapper"><?php echo mu_get_icon( 'account' ); ?></span>
                    <span class="mu-icon-label">
                        <?php echo esc_html( $account_label ); ?>
                        <?php if ( $is_logged_in ) : ?>
                            <span class="gp-icon icon-arrow"> <?php echo mu_get_icon( 'arrow' ); ?> </span>
                        <?php endif; ?>
                    </span>
                </a>
                <?php if ( $is_logged_in ) : ?>
                <ul class="mu-sub-menu">
                    <li><a href="<?php echo esc_url( $edit_account_url ); ?>">Detalles de la cuenta</a></li>
                    <li><a href="<?php echo esc_url( $downloads_url ); ?>">Mis Descargas</a></li>
                    <li class="mu-logout-item"><a href="<?php echo esc_url( $logout_url ); ?>">Salir</a></li>
                </ul>
                <?php endif; ?>
            </div>
            <a class="mu-header-icon mu-icon-cart" href="<?php echo esc_url( wc_get_cart_url() ); ?>" title="Carrito">
                <span class="mu-icon-wrapper">
                    <?php echo mu_get_icon( 'cart' ); ?>
                    <span class="mu-cart-badge <?php echo ( $cart_count > 0 ) ? 'is-visible' : ''; ?>">
                        <?php echo esc_html( $cart_count ); ?>
                    </span>
                </span>
                <span class="mu-icon-label">Carrito</span>
            </a>
        </div>
        <?php
    }
    add_action( 'generate_after_primary_menu', 'mu_header_icons' );
}

if ( ! function_exists( 'mu_update_cart_badge' ) ) {
    function mu_update_cart_badge( $fragments ) {
        if ( ! function_exists( 'WC' ) || null === WC()->cart ) return $fragments;
        $cart_count = WC()->cart->get_cart_contents_count();
        ob_start();
        ?>
        <span class="mu-cart-badge <?php echo ( $cart_count > 0 ) ? 'is-visible' : ''; ?>">
            <?php echo esc_html( $cart_count ); ?>
        </span>
        <?php
        $fragments['.mu-cart-badge'] = ob_get_clean();
        return $fragments;
    }
    add_filter( 'woocommerce_add_to_cart_fragments', 'mu_update_cart_badge' );
}

// ============================================
// BOTÓN FLOTANTE WHATSAPP
// ============================================

if ( ! function_exists( 'mu_boton_flotante_whatsapp' ) ) {
    function mu_boton_flotante_whatsapp() {
        ?>
        <a href="https://api.whatsapp.com/send?phone=542235331311&amp;text=Hola!%20te%20escribo%20de%20la%20p%C3%A1gina%20muyunicos.com"
           class="boton-whatsapp" target="_blank" rel="noopener noreferrer"
           aria-label="Escribir por WhatsApp">
            <img src="https://muyunicos.com/wp-content/uploads/2025/10/whatsapp.webp" alt="Contacto por WhatsApp">
        </a>
        <?php
    }
    add_action( 'wp_footer', 'mu_boton_flotante_whatsapp' );
}

// ============================================
// FORMULARIO DE BÚSQL CUSTOM
// ============================================

if ( ! function_exists( 'mu_search_i18n' ) ) {
    function mu_search_i18n() {
        $lang = function_exists( 'muyu_get_current_language' ) ? muyu_get_current_language() : 'es';
        $map  = [
            'es' => [
                'prev'       => '← Anterior',
                'next'       => 'Siguiente →',
                'pagination' => 'Paginación de resultados',
            ],
            'pt' => [
                'prev'       => '← Anterior',
                'next'       => 'Próximo →',
                'pagination' => 'Paginação de resultados',
            ],
            'en' => [
                'prev'       => '← Previous',
                'next'       => 'Next →',
                'pagination' => 'Search results pagination',
            ],
        ];
        return function_exists( 'mu_i18n_pick' ) ? mu_i18n_pick( $map, $lang ) : $map['es'];
    }
}

if ( ! function_exists( 'mu_custom_search_form_logic' ) ) {
    function mu_custom_search_form_logic( $form ) {
        $unique_id = uniqid( 'search-form-' );
        $icon_html = function_exists( 'mu_get_icon' ) ? mu_get_icon( 'search' ) : '<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';

        $form  = '<form role="search" method="get" class="woocommerce-product-search mu-product-search" action="' . esc_url( home_url( '/' ) ) . '">';
        $form .= '<label class="screen-reader-text" for="' . esc_attr( $unique_id ) . '">Buscar productos:</label>';
        $form .= '<div class="mu-search-group">';
        $form .= '<input type="search" id="' . esc_attr( $unique_id ) . '" class="search-field" placeholder="Buscar en la tienda..." value="' . esc_attr( get_search_query() ) . '" name="s" />';
        $form .= '<button type="submit" class="mu-search-submit" aria-label="Buscar">' . $icon_html . '</button>';
        $form .= '<input type="hidden" name="post_type" value="product" />';
        $form .= '</div></form>';

        return $form;
    }
    add_filter( 'get_product_search_form', 'mu_custom_search_form_logic' );
}

// ============================================
// CUSTOM FOOTER
// ============================================

if ( ! function_exists( 'muyunicos_custom_footer_structure' ) ) {
    function muyunicos_custom_footer_structure() {
        $social_networks = [
            [ 'name' => 'Instagram', 'url' => 'https://www.instagram.com/muyunicos', 'id' => 'instagram' ],
            [ 'name' => 'Facebook',  'url' => 'https://www.facebook.com/muyunicos',  'id' => 'facebook' ],
            [ 'name' => 'TikTok',    'url' => 'https://www.tiktok.com/@muyunicos',   'id' => 'tiktok' ],
            [ 'name' => 'YouTube',   'url' => 'https://www.youtube.com/@muyunicos',  'id' => 'youtube' ],
            [ 'name' => 'Pinterest', 'url' => 'https://www.pinterest.com/muyunicos', 'id' => 'pinterest' ],
        ];
        ?>
        <footer class="mu-custom-footer site-footer">
            <div class="mu-container">
                <div class="mu-footer-grid">
                    <div class="mu-footer-col mu-col-brand">
                        <h3 class="mu-footer-title">Muy Únicos</h3>
                        <p style="opacity: 0.8; line-height: 1.6; margin-bottom: 15px;">Diseños exclusivos y productos personalizados hechos con pasión en Mar del Plata.</p>
                        <div class="mu-trust-wrapper">
                            <a href="https://www.trustindex.io/reviews/muyunicos.com" target="_blank" class="mu-trust-badge">
                                <span class="ti-stars">★★★★★</span>
                                <span class="ti-text">4.9/5 en Trustindex</span>
                            </a>
                        </div>
                    </div>
                    <div class="mu-footer-col mu-col-links">
                        <details class="mu-accordion">
                            <summary class="mu-footer-title">
                                Te ayudamos <span class="gp-icon mu-arrow-icon"><?php echo mu_get_icon( 'arrow' ); ?></span>
                            </summary>
                            <div class="mu-accordion-content">
                                <ul class="mu-footer-links">
                                    <li><a href="/mi-cuenta/">Mi Cuenta</a></li>
                                    <li><a href="/mi-cuenta/downloads/">Mis Descargas</a></li>
                                    <?php
                                    /**
                                     * "Información de Envíos" describe la logística de Mar del
                                     * Plata (zonas, costos, retiro): sólo aplica a Argentina.
                                     * El enlace sale del mismo registro que la ruta, para que no
                                     * puedan desincronizarse (inc/country-scope.php — guía §6).
                                     */
                                    $mu_envios = function_exists( 'muyu_get_country_scope_route' )
                                        ? muyu_get_country_scope_route( 'envios' )
                                        : null;
                                    if ( null === $mu_envios || muyu_is_country( $mu_envios['countries'] ) ) :
                                        ?>
                                        <li><a href="/envios/"><?php echo esc_html( $mu_envios['label'] ?? 'Información de Envíos' ); ?></a></li>
                                    <?php endif; ?>
                                    <li><a href="/privacy-policy/">Políticas</a></li>
                                    <li><a href="/reembolso_devoluciones/" class="mu-regret-btn">Botón de arrepentimiento</a></li>
                                </ul>
                            </div>
                        </details>
                    </div>
                    <div class="mu-footer-col mu-col-pay">
                        <h3 class="mu-footer-title">Pagá seguro</h3>
                        <div class="mu-payment-icons">
                            <img decoding="async" src="https://muyunicos.com/wp-content/uploads/2026/01/medios.png" alt="Medios de Pago" width="200">
                        </div>
                        <div class="mu-secure-badge">
                            <a href="http://qr.afip.gob.ar/?qr=6MzPqG4S-KxbKdfR2TTWIQ,," target="_blank" rel="noopener noreferrer" aria-label="Verificar los datos de facturación en AFIP (se abre en una pestaña nueva)"><img src="https://www.afip.gob.ar/images/f960/DATAWEB.jpg" alt="Botón de verificación de datos de facturación ante AFIP" loading="lazy"></a>
                            <?php echo function_exists( 'mu_get_icon' ) ? mu_get_icon( 'lock' ) : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>'; ?> Compra 100% Protegida
                        </div>
                    </div>
                    <div class="mu-footer-col mu-col-search">
                        <h3 class="mu-footer-title">¿Buscás algo?</h3>
                        <div class="mu-footer-search">
                            <?php
                            if ( function_exists( 'get_product_search_form' ) ) {
                                get_product_search_form();
                            } else { ?>
                                <form role="search" method="get" class="woocommerce-product-search" action="<?php echo esc_url( home_url( '/' ) ); ?>">
                                    <input type="search" class="search-field" placeholder="Buscar productos..." value="<?php echo esc_attr( get_search_query() ); ?>" name="s" />
                                    <button type="submit">Buscar</button>
                                    <input type="hidden" name="post_type" value="product" />
                                </form>
                            <?php } ?>
                        </div>
                    </div>
                </div>
            </div>
            <div class="mu-socket">
                <div class="mu-container mu-socket-inner">
                    <div class="mu-copyright">
                        &copy; 2022-<?php echo date( 'Y' ); ?> <strong>Muy Únicos</strong>. Mar del Plata.
                    </div>
                    <div class="mu-social-icons">
                        <?php foreach ( $social_networks as $net ) : ?>
                            <a href="<?php echo esc_url( $net['url'] ); ?>" class="mu-social-link" target="_blank" aria-label="<?php echo esc_attr( $net['name'] ); ?>">
                                <?php echo mu_get_icon( $net['id'] ); ?>
                            </a>
                        <?php endforeach; ?>
                    </div>
                </div>
            </div>
        </footer>
        <?php
    }
    add_action( 'generate_before_footer', 'muyunicos_custom_footer_structure' );
}

// ============================================
// SHORTCODE COMPARTIR
// ============================================

if ( ! function_exists( 'mu_share_button_html' ) ) {
    function mu_share_button_html() {
        $icon_share = function_exists( 'mu_get_icon' ) ? mu_get_icon( 'share' ) : '';
        $icon_check = function_exists( 'mu_get_icon' ) ? mu_get_icon( 'check' ) : '';
        return sprintf(
            '<button class="dcms-share-btn mu-share-btn" type="button" title="Compartir" aria-label="Compartir">
                <span class="dcms-share-icon dcms-share-icon--share">%s</span>
                <span class="dcms-share-icon dcms-share-icon--check">%s</span>
            </button>',
            $icon_share,
            $icon_check
        );
    }
}

if ( ! function_exists( 'mu_dcms_share_shortcode' ) ) {
    function mu_dcms_share_shortcode( $atts ) {
        return mu_share_button_html();
    }
    add_shortcode( 'dcms_share', 'mu_dcms_share_shortcode' );
}

// ============================================
// GOOGLE SITE KIT CANONICAL
// ============================================

if ( ! function_exists( 'mu_googlesitekit_canonical_home_url' ) ) {
    function mu_googlesitekit_canonical_home_url( $url ) {
        return 'https://muyunicos.com';
    }
    add_filter( 'googlesitekit_canonical_home_url', 'mu_googlesitekit_canonical_home_url' );
}

// ============================================
// MOVER DESCRIPCIÓN DE CATEGORÍA
// ============================================

if ( ! function_exists( 'mu_move_category_description' ) ) {
    function mu_move_category_description() {
        if ( function_exists( 'mu_wc_is_product_category' ) && mu_wc_is_product_category() ) {
            remove_action( 'woocommerce_archive_description', 'woocommerce_taxonomy_archive_description', 10 );
            add_action( 'woocommerce_after_shop_loop', 'woocommerce_taxonomy_archive_description', 5 );
        }
    }
    add_action( 'wp', 'mu_move_category_description' );
}

// ============================================
// MOSTRAR "¡GRATIS!" EN PRODUCTOS $0 (OFERTA)
// ============================================

if ( ! function_exists( 'mu_free_price_html' ) ) {
    function mu_free_price_html( $product ) {
        $regular_price_html = wc_price( $product->get_regular_price() );
        $free_text = __( '¡Gratis!', 'woocommerce' );
        return sprintf( '<del aria-hidden="true">%s</del> <ins>%s</ins>', $regular_price_html, $free_text );
    }
}

if ( ! function_exists( 'mu_opt_mostrar_gratis_si_precio_cero' ) ) {
    function mu_opt_mostrar_gratis_si_precio_cero( $price, $product ) {
        if ( is_admin() && ! wp_doing_ajax() ) return $price;
        if ( ! $product->is_on_sale() ) return $price;
        if ( (float) $product->get_sale_price() !== 0.0 ) return $price;

        return mu_free_price_html( $product );
    }
}

// ============================================
// SISTEMA REUTILIZABLE DE PERSONALIZACIÓN DE PRODUCTOS
// ============================================

if ( ! defined( 'MU_PRODUCT_CUSTOMIZATIONS' ) ) {
    define( 'MU_PRODUCT_CUSTOMIZATIONS', [
        27859 => [
            'price_text' => 'Armá tu presupuesto',
            'button_text' => 'Cotizar',
            'button_action' => 'product_page',
        ],
    ] );
}

if ( ! function_exists( 'mu_custom_product_pricing' ) ) {
    function mu_custom_product_pricing( $price, $product ) {
        if ( is_admin() && ! wp_doing_ajax() ) return $price;

        // Sistema existente: precios $0 en oferta → ¡Gratis!
        if ( $product->is_on_sale() && (float) $product->get_sale_price() === 0.0 ) {
            return mu_free_price_html( $product );
        }

        // Nuevas personalizaciones por ID
        $customizations = MU_PRODUCT_CUSTOMIZATIONS;
        $product_id = $product->get_id();

        if ( isset( $customizations[ $product_id ]['price_text'] ) ) {
            return '<span class="price">' . $customizations[ $product_id ]['price_text'] . '</span>';
        }

        return $price;
    }
    add_filter( 'woocommerce_get_price_html', 'mu_custom_product_pricing', 15, 2 );
}

if ( ! function_exists( 'mu_custom_product_button' ) ) {
    function mu_custom_product_button( $link, $product ) {
        $customizations = MU_PRODUCT_CUSTOMIZATIONS;
        $product_id = $product->get_id();

        if ( ! isset( $customizations[ $product_id ] ) ) {
            return $link;
        }

        $config = $customizations[ $product_id ];

        // Reemplazar texto del botón
        if ( isset( $config['button_text'] ) ) {
            $link = str_replace( 'Comprar', $config['button_text'], $link );
        }

        // Cambiar acción del botón
        if ( isset( $config['button_action'] ) && $config['button_action'] === 'product_page' ) {
            $product_url = get_permalink( $product_id );
            $link = preg_replace( '/href="[^"]*"/', 'href="' . $product_url . '"', $link );
            $link = str_replace( 'ajax_add_to_cart', '', $link );
            $link = str_replace( 'add_to_cart_button', '', $link );
        }

        return $link;
    }
    add_filter( 'woocommerce_loop_add_to_cart_link', 'mu_custom_product_button', 10, 2 );
}

// ============================================
// DESACTIVAR IMAGEN DESTACADA (PERFORMANCE)
// ============================================

if ( ! function_exists( 'mu_desactivar_imagen_destacada_html' ) ) {
    function mu_desactivar_imagen_destacada_html() {
        if ( is_admin() ) return;
        remove_action( 'generate_after_header', 'generate_featured_page_header_area', 10 );
        remove_action( 'generate_before_content', 'generate_featured_page_header_area', 10 );
    }
    add_action( 'wp', 'mu_desactivar_imagen_destacada_html' );
}

