<?php
/**
 * Muy Únicos - Restricción de Carrito por País
 *
 * Detecta productos físicos en el carrito cuando el usuario está en un
 * subdominio restringido (solo digitales) y muestra un aviso con opción
 * de removerlos manualmente. Bloquea el checkout hasta que se resuelva.
 *
 * Incluye:
 * - Detección de productos físicos en carrito
 * - Aviso localizado (es/pt/en) en carrito y checkout
 * - Bloqueo del checkout (woocommerce_checkout_process)
 * - Endpoint AJAX para remover productos físicos
 * - Enqueue condicional de JS/CSS
 *
 * @package GeneratePress_Child
 * @since 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) exit;

// ============================================
// HELPERS
// ============================================

if ( ! function_exists( 'mu_cart_restriction_is_active' ) ) {
    /**
     * Determina si la restricción de carrito aplica:
     * usuario en subdominio restringido + carrito con productos físicos.
     *
     * @return bool
     */
    function mu_cart_restriction_is_active() {
        if ( is_admin() && ! wp_doing_ajax() ) return false;
        if ( ! function_exists( 'muyu_is_restricted_user' ) ) return false;
        if ( ! muyu_is_restricted_user() ) return false;
        // Fuente unica: mu_has_physical_products() (inc/checkout.php).
        return function_exists( 'mu_has_physical_products' ) ? mu_has_physical_products() : false;
    }
}

if ( ! function_exists( 'mu_cart_restriction_get_messages' ) ) {
    /**
     * Textos localizados del aviso según el idioma del país actual.
     *
     * @return array{title: string, message: string, remove: string, back: string}
     */
    function mu_cart_restriction_get_messages() {
        $country_name = function_exists( 'muyu_current_country_name' ) ? muyu_current_country_name() : '';

        $texts = [
            'pt' => [
                'title'   => 'Produtos não disponíveis',
                'message' => sprintf(
                    'Alguns produtos do seu carrinho (os físicos) não estão disponíveis em %s. Aqui vendemos apenas produtos digitais. Remova-os para continuar ou volte para a loja da Argentina.',
                    $country_name
                ),
                'remove'  => 'Remover produtos não disponíveis',
                'back'    => 'Voltar para a loja da Argentina',
            ],
            'en' => [
                'title'   => 'Products not available',
                'message' => sprintf(
                    'Some products in your cart (the physical ones) are not available in %s. We only sell digital products here. Remove them to continue or go back to the Argentina store.',
                    $country_name
                ),
                'remove'  => 'Remove unavailable products',
                'back'    => 'Go back to the Argentina store',
            ],
            'es' => [
                'title'   => 'Productos no disponibles',
                'message' => sprintf(
                    'Algunos productos de tu carrito no están disponibles en %s.',
                    $country_name
                ),
                'remove'  => 'Remover productos no disponibles',
                'back'    => 'Ir a la tienda de Argentina',
            ],
        ];

        $lang = function_exists( 'muyu_get_current_language' ) ? muyu_get_current_language() : 'es';

        return function_exists( 'mu_i18n_pick' ) ? mu_i18n_pick( $texts, $lang ) : ( $texts[ $lang ] ?? $texts['es'] );
    }
}

// ============================================
// AVISO EN CARRITO Y CHECKOUT
// ============================================

if ( ! function_exists( 'mu_cart_restriction_notice' ) ) {
    /**
     * Muestra el aviso de productos no disponibles en carrito y checkout.
     * Se ejecuta en woocommerce_before_cart y woocommerce_before_checkout_form.
     */
    function mu_cart_restriction_notice() {
        if ( ! mu_cart_restriction_is_active() ) return;

        $messages = mu_cart_restriction_get_messages();
        $country_name = function_exists( 'muyu_current_country_name' ) ? muyu_current_country_name() : '';
        $back_url = 'https://muyunicos.com/';

        // Preservar la URI actual al volver a Argentina, normalizando la query
        // (muyu_country_url reutiliza muyu_clean_uri + muyu_normalize_query_string).
        if ( function_exists( 'muyu_country_url' ) ) {
            $request_uri = $_SERVER['REQUEST_URI'] ?? '/';
            $back_url    = muyu_country_url( 'muyunicos.com', '', $request_uri );
        }

        ?>
        <div class="mu-cart-restriction-notice" role="alert">
            <div class="mu-cart-restriction-icon" aria-hidden="true">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="8" x2="12" y2="12"></line>
                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
            </div>
            <div class="mu-cart-restriction-content">
                <strong class="mu-cart-restriction-title"><?php echo esc_html( $messages['title'] ); ?></strong>
                <p class="mu-cart-restriction-message"><?php echo esc_html( $messages['message'] ); ?></p>
                <div class="mu-cart-restriction-actions">
                    <button type="button" class="mu-btn mu-btn-primary mu-cart-restriction-remove" data-nonce="<?php echo esc_attr( wp_create_nonce( 'mu-remove-physical' ) ); ?>">
                        <?php echo esc_html( $messages['remove'] ); ?>
                    </button>
                    <a href="<?php echo esc_url( $back_url ); ?>" class="mu-btn mu-btn-outline mu-cart-restriction-back" rel="nofollow">
                        <?php echo esc_html( $messages['back'] ); ?>
                    </a>
                </div>
            </div>
        </div>
        <?php
    }
}
add_action( 'woocommerce_before_cart', 'mu_cart_restriction_notice', 5 );
add_action( 'woocommerce_before_checkout_form', 'mu_cart_restriction_notice', 5 );

// ============================================
// BLOQUEO DEL CHECKOUT
// ============================================

if ( ! function_exists( 'mu_cart_restriction_checkout_validation' ) ) {
    /**
     * Bloquea el checkout si hay productos físicos en subdominio restringido.
     * Se ejecuta en woocommerce_checkout_process.
     */
    function mu_cart_restriction_checkout_validation() {
        if ( ! mu_cart_restriction_is_active() ) return;

        $messages = mu_cart_restriction_get_messages();
        wc_add_notice( $messages['message'], 'error' );
    }
}
add_action( 'woocommerce_checkout_process', 'mu_cart_restriction_checkout_validation', 5 );

// ============================================
// AJAX: REMOVER PRODUCTOS FÍSICOS
// ============================================

if ( ! function_exists( 'mu_ajax_remove_physical_products' ) ) {
    /**
     * Endpoint AJAX para remover todos los productos físicos del carrito.
     * Usa WC_AJAX para que los fragmentos del carrito se refresquen.
     */
    function mu_ajax_remove_physical_products() {
        check_ajax_referer( 'mu-remove-physical', 'nonce' );

        if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
            wp_send_json_error( [ 'message' => 'Carrito no disponible' ] );
        }

        // Rate limiting básico
        if ( function_exists( 'mu_ajax_rate_limit_check' ) && ! mu_ajax_rate_limit_check( 'mu_remove_physical', 5, 60 ) ) {
            wp_send_json_error( [ 'message' => 'Demasiadas solicitudes. Intenta de nuevo en un momento.' ] );
        }

        $removed = 0;
        foreach ( WC()->cart->get_cart() as $cart_item_key => $cart_item ) {
            $product = $cart_item['data'] ?? null;
            if ( $product && ! $product->is_virtual() && ! $product->is_downloadable() ) {
                WC()->cart->remove_cart_item( $cart_item_key );
                $removed++;
            }
        }

        // El JS recarga la página tras éxito, no necesitamos fragmentos aquí.
        wp_send_json_success( [ 'removed' => $removed ] );
    }
}
add_action( 'wc_ajax_mu_remove_physical_products', 'mu_ajax_remove_physical_products' );
add_action( 'wp_ajax_mu_remove_physical_products', 'mu_ajax_remove_physical_products' );
add_action( 'wp_ajax_nopriv_mu_remove_physical_products', 'mu_ajax_remove_physical_products' );

// ============================================
// ENQUEUE CONDICIONAL
// ============================================

if ( ! function_exists( 'mu_cart_restriction_enqueue' ) ) {
    /**
     * Encola JS/CSS solo cuando la restricción está activa
     * (subdominio restringido + carrito con físicos).
     */
    function mu_cart_restriction_enqueue() {
        if ( ! mu_cart_restriction_is_active() ) return;

        $ver = wp_get_theme()->get( 'Version' );
        $uri = get_stylesheet_directory_uri();

        $style_deps = wp_style_is( 'mu-base', 'registered' ) || wp_style_is( 'mu-base', 'enqueued' ) ? [ 'mu-base' ] : [];
        wp_enqueue_style( 'mu-cart-restriction', "$uri/css/components/cart-restriction.css", $style_deps, $ver );

        // URL del endpoint AJAX (wc_ajax para que WC refresque fragmentos)
        // WC_AJAX es una CLASE de WooCommerce: class_exists() es la guarda correcta.
        // Con function_exists() devolvía false siempre y caía al fallback admin-ajax.
        $ajax_url = class_exists( 'WC_AJAX' ) ? WC_AJAX::get_endpoint( 'mu_remove_physical_products' ) : admin_url( 'admin-ajax.php' );

        wp_enqueue_script( 'mu-cart-restriction-js', "$uri/js/cart-restriction.js", [ 'jquery' ], $ver, true );

        if ( wp_script_is( 'mu-cart-restriction-js', 'enqueued' ) ) {
            wp_localize_script( 'mu-cart-restriction-js', 'muCartRestriction', [
                'ajaxUrl' => $ajax_url,
            ] );
        }
    }
    add_action( 'wp_enqueue_scripts', 'mu_cart_restriction_enqueue', 1000 );
}
