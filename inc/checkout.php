<?php
/**
 * Muy Únicos - Optimización de Checkout
 * 
 * Migración consolidada del snippet "Checkout Híbrido Optimizado".
 * Incluye:
 * - Campos de checkout optimizados (Mobile-First)
 * - Validación y sanitización robusta
 * - AJAX check email (Guest)
 * - Lógica condicional físico/digital
 * - Gestión de contraseñas WooCommerce
 * - Checkout Login Gate (Invitado / Login / Social)
 * 
 * @package GeneratePress_Child
 * @since 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) exit;

// ============================================
// CONFIGURACIÓN GENERAL
// ============================================

add_filter( 'woocommerce_enable_checkout_login_reminder', '__return_false' );
add_filter( 'woocommerce_checkout_registration_enabled', '__return_true' );
add_filter( 'woocommerce_checkout_registration_required', '__return_false' );
add_filter( 'woocommerce_create_account_default_checked', '__return_true' );
add_filter( 'woocommerce_terms_is_checked_default', '__return_true' );

// Elimina el formulario de login nativo de WooCommerce (evita duplicidad con el Gate)
remove_action( 'woocommerce_before_checkout_form', 'woocommerce_checkout_login_form', 10 );

if ( ! function_exists( 'mu_get_terms_and_conditions_checkbox_text' ) ) {
    /**
     * Personaliza el texto de términos y condiciones.
     */
    function mu_get_terms_and_conditions_checkbox_text( $text ) {
        return 'He leído y acepto los <a href="/terminos/" target="_blank">términos y condiciones</a> de la web.';
    }
}
add_filter( 'woocommerce_get_terms_and_conditions_checkbox_text', 'mu_get_terms_and_conditions_checkbox_text' );

// ============================================
// HELPER FUNCTIONS
// ============================================

if ( ! function_exists( 'mu_has_physical_products' ) ) {
    /**
     * Verifica si el carrito contiene productos físicos.
     * USO DE STATIC: Evita recorrer el array del carrito múltiples veces en una misma carga.
     *
     * @return bool
     */
    function mu_has_physical_products() {
        static $has_physical = null;
        if ( $has_physical !== null ) return $has_physical;

        $has_physical = false;
        if ( function_exists( 'WC' ) && WC()->cart ) {
            foreach ( WC()->cart->get_cart() as $cart_item ) {
                $product = $cart_item['data'] ?? null;
                if ( $product && ! $product->is_virtual() && ! $product->is_downloadable() ) {
                    $has_physical = true;
                    break;
                }
            }
        }
        return $has_physical;
    }
}

// ============================================
// CHECKOUT CLÁSICO — UNA SOLA DIRECCIÓN
// ============================================

if ( ! function_exists( 'mu_checkout_es_clasico' ) ) {
    /**
     * Indica si la página de checkout usa el formulario clásico.
     * Con el checkout por bloques el tema no pinta sus campos y no debe
     * tocar el cálculo de envío.
     *
     * @return bool
     */
    function mu_checkout_es_clasico() {
        static $es_clasico = null;
        if ( null !== $es_clasico ) return $es_clasico;

        $es_clasico = true;
        $page_id    = function_exists( 'wc_get_page_id' ) ? wc_get_page_id( 'checkout' ) : 0;

        if ( $page_id > 0 && function_exists( 'has_block' ) && has_block( 'woocommerce/checkout', $page_id ) ) {
            $es_clasico = false;
        }

        return $es_clasico;
    }
}

if ( ! function_exists( 'mu_checkout_contexto' ) ) {
    /**
     * Contexto del checkout clásico: página o AJAX propio de Woo.
     * Excluye order-received y order-pay (el pedido ya existe).
     *
     * @return bool
     */
    function mu_checkout_contexto() {
        if ( ! mu_checkout_es_clasico() ) return false;
        if ( is_admin() && ! wp_doing_ajax() ) return false;

        if ( function_exists( 'is_checkout' ) && is_checkout() ) {
            if ( function_exists( 'is_wc_endpoint_url' ) && ( is_wc_endpoint_url( 'order-received' ) || is_wc_endpoint_url( 'order-pay' ) ) ) {
                return false;
            }
            return true;
        }

        $wc_ajax = isset( $_GET['wc-ajax'] ) ? sanitize_key( wp_unslash( $_GET['wc-ajax'] ) ) : '';
        return in_array( $wc_ajax, [ 'update_order_review', 'checkout' ], true );
    }
}

if ( ! function_exists( 'mu_filtrar_needs_shipping_address' ) ) {
    /**
     * La dirección de envío ES la de facturación del tema.
     * Evita la sección nativa "¿Enviar a una dirección diferente?" y que sus
     * campos se vuelvan obligatorios.
     *
     * @param bool $needs Valor original de WooCommerce.
     * @return bool
     */
    function mu_filtrar_needs_shipping_address( $needs ) {
        return mu_checkout_contexto() ? false : $needs;
    }
}
add_filter( 'woocommerce_cart_needs_shipping_address', 'mu_filtrar_needs_shipping_address', 20 );

// ============================================
// FILTRO DE PAÍSES EN CHECKOUT
// Solo muestra los países con subdominio configurado
// (MX, CO, ES, CL, PE, BR, EC, AR, US, CR).
// Evita que el checkout se rompa al seleccionar un país
// sin configuración de moneda/precios.
// ============================================

if ( ! function_exists( 'mu_filter_countries_list' ) ) {
    /**
     * Helper reutilizable: filtra cualquier lista de países de WooCommerce
     * a solo los países con subdominio configurado.
     *
     * @param array $countries Lista completa de países de WooCommerce.
     * @return array Países filtrados.
     */
    function mu_filter_countries_list( $countries ) {
        if ( ! function_exists( 'muyu_get_countries_data' ) ) {
            return $countries;
        }

        $allowed = muyu_get_countries_data();
        $allowed_codes = array_keys( $allowed );

        return array_intersect_key( $countries, array_flip( $allowed_codes ) );
    }
}

if ( ! function_exists( 'mu_filter_checkout_countries' ) ) {
    /**
     * Aplica el filtro de países permitidos (listas permitidas).
     *
     * @param array $countries Lista completa de países de WooCommerce.
     * @return array Países filtrados.
     */
    function mu_filter_checkout_countries( $countries ) {
        return mu_filter_countries_list( $countries );
    }
}
add_filter( 'woocommerce_countries_allowed', 'mu_filter_checkout_countries', 10 );

// El select billing_country del checkout se renderiza con
// WC()->countries->get_billing_countries(), que devuelve la lista COMPLETA
// cuando "Vender a todos los países" está activo en WooCommerce.
// Por eso aplicamos el filtro también a los hooks de países de
// facturación y envío del checkout.
if ( ! function_exists( 'mu_filter_billing_countries' ) ) {
    /**
     * Limita los países de facturación visibles en el checkout.
     *
     * @param array $countries Lista de países de facturación.
     * @return array Países filtrados.
     */
    function mu_filter_billing_countries( $countries ) {
        return mu_filter_countries_list( $countries );
    }
}
add_filter( 'woocommerce_checkout_billing_countries', 'mu_filter_billing_countries', 10 );

if ( ! function_exists( 'mu_filter_shipping_countries' ) ) {
    /**
     * Limita los países de envío visibles en el checkout.
     *
     * @param array $countries Lista de países de envío.
     * @return array Países filtrados.
     */
    function mu_filter_shipping_countries( $countries ) {
        return mu_filter_countries_list( $countries );
    }
}
add_filter( 'woocommerce_checkout_shipping_countries', 'mu_filter_shipping_countries', 10 );

// ============================================
// REGIONALIZACIÓN ARGENTINA
// ============================================

if ( ! function_exists( 'mu_regionalizar_locale_ar' ) ) {
    /**
     * Regionaliza etiquetas y placeholders del checkout para Argentina.
     *
     * @param array $locale Locale de países de WooCommerce.
     * @return array
     */
    function mu_regionalizar_locale_ar( $locale ) {
        if ( ! isset( $locale['AR'] ) ) return $locale;

        $locale['AR']['city']['label']             = 'Localidad';
        $locale['AR']['city']['placeholder']       = 'Ej: Mar del Plata';
        $locale['AR']['postcode']['label']         = 'Código Postal';
        $locale['AR']['postcode']['placeholder']   = 'Ej: 7600';
        $locale['AR']['state']['label']            = 'Provincia';
        $locale['AR']['address_1']['label']        = 'Dirección';
        $locale['AR']['address_1']['placeholder']  = 'Ej: Av. Luro 1234';
        $locale['AR']['address_2']['label']        = 'Piso / Depto';
        $locale['AR']['address_2']['placeholder']  = 'Piso, depto, torre, etc. (opcional)';
        $locale['AR']['country']['label']          = 'País';
        $locale['AR']['phone']['label']            = 'WhatsApp';

        return $locale;
    }
}
add_filter( 'woocommerce_get_country_locale', 'mu_regionalizar_locale_ar', 20 );

// ============================================
// OPTIMIZACIÓN DE CAMPOS
// ============================================

if ( ! function_exists( 'mu_optimize_checkout_fields' ) ) {
    function mu_optimize_checkout_fields( $fields ) {
        $fields['billing']['billing_full_name'] = [
            'label'       => 'Nombre y Apellido',
            'placeholder' => 'Ej: Juan Pérez',
            'required'    => true,
            'class'       => [ 'form-row-wide', 'mu-smart-field' ],
            'clear'       => true,
            'priority'    => 10,
        ];

        if ( isset( $fields['billing']['billing_country'] ) ) {
            $fields['billing']['billing_country']['priority'] = 20;
            $fields['billing']['billing_country']['class'] = [ 'form-row-wide' ];
        }

        $fields['billing']['billing_contact_header'] = [
            'type'     => 'text',
            'label'    => '',
            'required' => false,
            'class'    => [ 'form-row-wide' ],
            'priority' => 25,
        ];

        $fields['billing']['billing_email']['priority'] = 30;
        $fields['billing']['billing_email']['class'] = [ 'form-row-wide', 'mu-contact-field' ];
        $fields['billing']['billing_email']['label'] = 'E-Mail';

        if ( isset( $fields['billing']['billing_phone'] ) ) {
            $fields['billing']['billing_phone']['priority'] = 40;
            $fields['billing']['billing_phone']['label'] = 'WhatsApp';
            $fields['billing']['billing_phone']['required'] = false;
            $fields['billing']['billing_phone']['placeholder'] = 'Ej: 9 223 123 4567';
            $fields['billing']['billing_phone']['class'] = [ 'form-row-wide', 'mu-contact-field' ];
        }

        $is_physical = mu_has_physical_products();
        $address_fields = [ 'billing_address_1', 'billing_address_2', 'billing_city', 'billing_postcode', 'billing_state' ];

        unset( $fields['billing']['billing_company'] );

        if ( ! $is_physical ) {
            foreach ( $address_fields as $key ) {
                unset( $fields['billing'][ $key ] );
            }
            add_filter( 'woocommerce_cart_needs_shipping', '__return_false' );
        } else {
            // Regionalización AR: etiquetas y placeholders locales.
            if ( isset( $fields['billing']['billing_address_1'] ) ) {
                $fields['billing']['billing_address_1']['label']       = 'Dirección';
                $fields['billing']['billing_address_1']['placeholder'] = 'Ej: Av. Luro 1234';
            }
            if ( isset( $fields['billing']['billing_address_2'] ) ) {
                $fields['billing']['billing_address_2']['label']       = 'Piso / Depto';
                $fields['billing']['billing_address_2']['placeholder'] = 'Piso, depto, torre, etc. (opcional)';
            }
            if ( isset( $fields['billing']['billing_city'] ) ) {
                $fields['billing']['billing_city']['label']       = 'Localidad';
                $fields['billing']['billing_city']['placeholder'] = 'Ej: Mar del Plata';
            }
            if ( isset( $fields['billing']['billing_postcode'] ) ) {
                $fields['billing']['billing_postcode']['label']       = 'Código Postal';
                $fields['billing']['billing_postcode']['placeholder'] = 'Ej: 7600';
            }
            if ( isset( $fields['billing']['billing_state'] ) ) {
                $fields['billing']['billing_state']['label']   = 'Provincia';
                $fields['billing']['billing_state']['country'] = 'AR';
            }
            if ( isset( $fields['billing']['billing_country'] ) ) {
                $fields['billing']['billing_country']['type']     = 'country';
                $fields['billing']['billing_country']['required'] = true;
                $fields['billing']['billing_country']['label']    = 'País';
                $fields['billing']['billing_country']['class']    = [ 'form-row-wide' ];
            }

            $fields['billing']['billing_shipping_toggle'] = [
                'type'     => 'text',
                'label'    => '',
                'required' => false,
                'class'    => [ 'form-row-wide' ],
                'priority' => 45,
            ];

            foreach ( $address_fields as $index => $field_key ) {
                if ( isset( $fields['billing'][ $field_key ] ) ) {
                    $fields['billing'][ $field_key ]['required'] = false;
                    $fields['billing'][ $field_key ]['class'][] = 'mu-hidden';
                    $fields['billing'][ $field_key ]['class'][] = 'mu-physical-address-field';
                    $fields['billing'][ $field_key ]['priority'] = 90 + $index;
                }
            }
        }

        return $fields;
    }
}
add_filter( 'woocommerce_checkout_fields', 'mu_optimize_checkout_fields', 9999 );

// ============================================
// RENDERIZADO DE FRAGMENTOS HTML
// ============================================

if ( ! function_exists( 'mu_render_html_fragments' ) ) {
    function mu_render_html_fragments( $field, $key, $args, $value ) {
        if ( $key === 'billing_contact_header' ) {
            return '<div class="form-row form-row-wide" id="mu_header_row" data-priority="25" style="margin-bottom:0;"><div class="mu-contact-header">Te contactamos por:</div><div id="mu-email-exists-notice"></div></div>';
        }
        if ( $key === 'billing_shipping_toggle' ) {
            return '<div class="form-row form-row-wide" id="mu_toggle_row" data-priority="45"><div class="mu-shipping-toggle-wrapper"><label style="cursor:pointer;"><input type="checkbox" id="mu-toggle-shipping" name="mu_shipping_toggle" value="1"> <b>Ingresar datos para envío</b> (Opcional)</label><span class="mu-shipping-toggle-hint">Si lo marcás, te pedimos la dirección; si no, coordinamos el envío por WhatsApp.</span></div></div>';
        }
        return $field;
    }
}
add_filter( 'woocommerce_form_field', 'mu_render_html_fragments', 10, 4 );

// ============================================
// SANITIZACIÓN
// ============================================

if ( ! function_exists( 'mu_sanitize_posted_data' ) ) {
    function mu_sanitize_posted_data( $data ) {
        if ( ! empty( $data['billing_full_name'] ) ) {
            $parts = explode( ' ', trim( $data['billing_full_name'] ), 2 );
            $data['billing_first_name'] = $parts[0];
            $data['billing_last_name'] = $parts[1] ?? '.';
        }
        if ( ! empty( $data['billing_phone'] ) ) {
            $digits = preg_replace( '/\D/', '', $data['billing_phone'] );
            if ( strlen( $digits ) <= 6 ) {
                $data['billing_phone'] = '';
            }
        }
        return $data;
    }
}
add_filter( 'woocommerce_checkout_posted_data', 'mu_sanitize_posted_data' );

// ============================================
// VALIDACIÓN
// ============================================

if ( ! function_exists( 'mu_validate_checkout' ) ) {
    function mu_validate_checkout() {
        if ( empty( $_POST['billing_full_name'] ) ) {
            wc_add_notice( __( 'Por favor, completa tu Nombre y Apellido.' ), 'error' );
        }
        if ( ! empty( $_POST['billing_phone'] ) ) {
            // Mismo criterio que mu_sanitize_posted_data(): un teléfono con 6
            // dígitos o menos se considera vacío (p. ej. el prefijo "+54 " que
            // deja autoPrefix() cuando el cliente no escribe WhatsApp). El
            // campo es opcional; no debe bloquear el checkout en ese caso.
            $phone_raw    = wp_unslash( $_POST['billing_phone'] );
            $phone_digits = is_string( $phone_raw ) ? preg_replace( '/\D/', '', $phone_raw ) : '';
            if ( strlen( $phone_digits ) > 6 && isset( $_POST['mu_wa_valid'] ) && $_POST['mu_wa_valid'] === '0' ) {
                wc_add_notice( __( 'El número de WhatsApp parece incompleto o inválido.' ), 'error' );
            }
        }
        if ( isset( $_POST['mu_shipping_toggle'] ) && $_POST['mu_shipping_toggle'] == '1' ) {
            if ( empty( $_POST['billing_address_1'] ) ) {
                wc_add_notice( __( 'La <strong>Dirección</strong> es necesaria para el envío.' ), 'error' );
            }
            if ( empty( $_POST['billing_city'] ) ) {
                wc_add_notice( __( 'La <strong>Ciudad</strong> es necesaria.' ), 'error' );
            }
            if ( empty( $_POST['billing_postcode'] ) ) {
                wc_add_notice( __( 'El <strong>Código Postal</strong> es necesario.' ), 'error' );
            }
            if ( empty( $_POST['billing_state'] ) && WC()->countries->get_states( $_POST['billing_country'] ) ) {
                wc_add_notice( __( 'La <strong>Provincia/Estado</strong> es necesaria.' ), 'error' );
            }
        }
    }
}
add_action( 'woocommerce_checkout_process', 'mu_validate_checkout' );

// ============================================
// NOTA DE PEDIDO — DIRECCIÓN A COORDINAR
// Se agrega solo si el check está desmarcado, el pedido tiene envío y no
// hay dirección cargada. Si el cliente ya tenía dirección, no se agrega.
// ============================================

if ( ! function_exists( 'mu_checkout_nota_direccion' ) ) {
    /**
     * Agrega una nota privada cuando el pedido queda sin dirección de envío.
     *
     * @param int      $order_id    ID del pedido.
     * @param array    $posted_data Datos posteados.
     * @param WC_Order $order       Pedido (WooCommerce 3.0+).
     */
    function mu_checkout_nota_direccion( $order_id, $posted_data, $order ) {
        if ( ! mu_checkout_contexto() ) return;
        if ( ! empty( $_POST['mu_shipping_toggle'] ) ) return;

        if ( ! $order instanceof WC_Order ) {
            $order = wc_get_order( $order_id );
        }
        if ( ! $order ) return;

        if ( ! $order->get_shipping_method() ) return;
        if ( '' !== (string) $order->get_shipping_address_1() ) return;

        $order->add_order_note( 'Dirección de envío a coordinar: el cliente no la ingresó (check desmarcado).' );
    }
}
add_action( 'woocommerce_checkout_order_processed', 'mu_checkout_nota_direccion', 20, 3 );

// ============================================
// ETIQUETA DE MÉTODOS DE ENVÍO — GRATIS
// ============================================

if ( ! function_exists( 'mu_shipping_method_label_gratis' ) ) {
    /**
     * Agrega "Gratis" a los métodos de envío sin costo.
     *
     * @param string           $label  Etiqueta HTML del método.
     * @param WC_Shipping_Rate $method Método de envío.
     * @return string
     */
    function mu_shipping_method_label_gratis( $label, $method ) {
        if ( $method instanceof WC_Shipping_Rate && (float) $method->get_cost() <= 0 ) {
            $label .= ' <span class="mu-ship-free">Gratis</span>';
        }
        return $label;
    }
}
add_filter( 'woocommerce_cart_shipping_method_full_label', 'mu_shipping_method_label_gratis', 10, 2 );

// ============================================
// AJAX CHECK EMAIL
// ============================================

if ( ! function_exists( 'mu_ajax_check_email_optimized' ) ) {
    function mu_ajax_check_email_optimized() {
        check_ajax_referer( 'check-email-nonce', 'security' );
        $email = isset( $_POST['email'] ) ? sanitize_email( $_POST['email'] ) : '';
        if ( ! empty( $email ) && email_exists( $email ) ) {
            wp_send_json( [ 'exists' => true ] );
        } else {
            wp_send_json( [ 'exists' => false ] );
        }
    }
}
add_action( 'wc_ajax_mu_check_email', 'mu_ajax_check_email_optimized' );

// ============================================
// TÍTULO PÁGINA CONFIRMACIÓN
// ============================================

if ( ! function_exists( 'mu_order_received_custom_title' ) ) {
    function mu_order_received_custom_title( $title, $id ) {
        if ( is_order_received_page() && get_the_ID() === $id && in_the_loop() ) {
            return '¡Pedido Recibido! 🎉';
        }
        return $title;
    }
}
add_filter( 'the_title', 'mu_order_received_custom_title', 10, 2 );

// ============================================
// GESTIÓN DE CONTRASEÑAS WOOCOMMERCE
// ============================================

add_filter( 'woocommerce_min_password_strength', function( $strength ) {
    return 0;
} );

if ( ! function_exists( 'mu_dequeue_password_strength_meter' ) ) {
    function mu_dequeue_password_strength_meter() {
        if ( wp_script_is( 'wc-password-strength-meter', 'enqueued' ) ) {
            wp_dequeue_script( 'wc-password-strength-meter' );
        }
    }
}
add_action( 'wp_print_scripts', 'mu_dequeue_password_strength_meter', 100 );

// ============================================
// CHECKOUT LOGIN GATE — HTML
// Muestra el bloque de acceso (Invitado/Login/Social)
// solo a usuarios no logueados en el checkout.
// Carga: woocommerce_before_checkout_form, prioridad 5.
// ============================================

if ( ! function_exists( 'mu_checkout_login_notice' ) ) {
    function mu_checkout_login_notice() {
        if ( ! is_checkout() || is_user_logged_in() || is_wc_endpoint_url( 'order-received' ) ) {
            return;
        }
        // El permalink del checkout ya sale localizado en un request con prefijo,
        // pero se aplica el helper igual: es idempotente y evita depender de que
        // wpLingua lo haya filtrado en esta petición (spec 005, FR-001).
        $current_url = wc_get_checkout_url();

        if ( function_exists( 'mu_wplingua_localize_url' ) ) {
            $current_url = mu_wplingua_localize_url( $current_url );
        }
        ?>
        <div class="mu-checkout-login-block" id="mu-checkout-notice" role="dialog" aria-modal="true" aria-labelledby="mu-gate-title">
            <div class="mu-checkout-login-content">

                <div class="mu-checkout-icon">
                    <?php echo mu_get_icon( 'account' ); ?>
                </div>

                <h2 class="mu-checkout-title" id="mu-gate-title">¿Cómo quieres continuar?</h2>
                <p class="mu-checkout-subtitle">Compra más rápido iniciando sesión o continúa como invitado.</p>

                <div class="mu-checkout-actions">

                    <button type="button" class="mu-btn mu-btn-secondary" id="mu-continue-guest-btn">
                        Continuar como Invitado
                    </button>

                    <div class="mu-checkout-divider"><span>O ingresa con</span></div>

                    <button type="button" class="mu-btn mu-btn-outline" id="mu-checkout-open-modal">
                        Usuario y Contraseña
                    </button>

                    <?php if ( shortcode_exists( 'nextend_social_login' ) || class_exists( 'NextendSocialLogin' ) ) : ?>
                    <div class="mu-checkout-social">
                        <!-- mu_social_login_url() vive en inc/auth-modal.php -->
                        <a href="<?php echo esc_url( mu_social_login_url( 'google', $current_url ) ); ?>" class="mu-btn-social mu-btn-google" rel="nofollow">
                            <?php echo mu_get_icon( 'google' ); ?>
                            Google
                        </a>
                        <a href="<?php echo esc_url( mu_social_login_url( 'facebook', $current_url ) ); ?>" class="mu-btn-social mu-btn-facebook" rel="nofollow">
                            <?php echo mu_get_icon( 'facebook' ); ?>
                            Facebook
                        </a>
                    </div>
                    <?php endif; ?>

                    <div class="mu-checkout-benefits">
                        <span class="mu-benefits-title">Beneficios de tu cuenta Muy Únicos:</span>
                        <ul class="mu-benefits-list">
                            <li>Seguimiento de pedidos y descargas</li>
                            <li>Acceso inmediato a tus imprimibles</li>
                            <li>Recibe descuentos especiales</li>
                        </ul>
                    </div>

                </div>
            </div>
        </div>
        <?php
    }
}
add_action( 'woocommerce_before_checkout_form', 'mu_checkout_login_notice', 5 );
// ============================================
// MEDIOS DE PAGO — VISIBILIDAD POR PAÍS
// Define qué gateways se muestran/ocultan según el
// país del comprador. Totalmente configurable por
// código vía el filtro 'mu_payment_gateways_country_rules'.
// Por defecto: oculta Transferencia Bancaria (bacs)
// salvo en Argentina (AR), preservando el comportamiento previo.
// ============================================

if ( ! function_exists( 'mu_get_payment_gateways_country_rules' ) ) {
    /**
     * Reglas de visibilidad de medios de pago por país.
     *
     * Estructura por clave de país (código ISO en mayúsculas):
     *   'allow' => string[] IDs de gateway. Si se define y NO está vacío,
     *              SÓLO se muestran esos gateways (lista blanca).
     *   'deny'  => string[] IDs de gateway a ocultar (lista negra).
     *
     * La clave 'default' aplica a cualquier país sin regla propia.
     *
     * Para configurar a futuro desde otro archivo/snippet:
     *
     *   add_filter( 'mu_payment_gateways_country_rules', function ( $rules ) {
     *       // México: sólo MercadoPago
     *       $rules['MX'] = [ 'allow' => [ 'woo-mercado-pago-custom' ] ];
     *       // España: ocultar transferencia y contra reembolso
     *       $rules['ES'] = [ 'deny' => [ 'bacs', 'cod' ] ];
     *       return $rules;
     *   } );
     *
     * @return array<string, array{allow?: string[], deny?: string[]}>
     */
    function mu_get_payment_gateways_country_rules() {
        $rules = [
            // Por defecto (cualquier país no listado): ocultar transferencia bancaria.
            'default' => [
                'deny' => [ 'bacs','woo-mercado-pago-basic' ],
            ],
            // Argentina: se muestran todos los medios disponibles.
            'AR' => [
                'deny' => [],
            ],
        ];

        return (array) apply_filters( 'mu_payment_gateways_country_rules', $rules );
    }
}

if ( ! function_exists( 'mu_get_customer_country' ) ) {
    /**
     * País del comprador: billing con fallback a shipping.
     *
     * Es la fuente semántica de pagos (reglas de medios de pago por país): usa
     * billing/shipping a propósito, no el subdominio. En esta arquitectura el
     * servidor fuerza billing = subdominio (mu_apply_country_by_domain), así que
     * ambos convergen; se conserva billing/shipping porque es lo que el comprador
     * declaró y lo que WCPBC/WC usan para decidir qué medios ofrecer.
     *
     * No confundir con muyu_get_current_country() (inc/country-scope.php), que es
     * alias del subdominio (país de la tienda), no del comprador.
     *
     * @return string Código ISO en mayúsculas, o '' si no se puede determinar.
     */
    function mu_get_customer_country() {
        if ( ! function_exists( 'WC' ) || ! WC()->customer ) {
            return '';
        }

        $country = WC()->customer->get_billing_country();
        if ( empty( $country ) ) {
            $country = WC()->customer->get_shipping_country();
        }

        return is_string( $country ) ? strtoupper( $country ) : '';
    }
}

if ( ! function_exists( 'mu_filter_payment_gateways_by_country' ) ) {
    /**
     * Aplica las reglas de visibilidad de medios de pago según el país.
     *
     * @param array $gateways Gateways disponibles (id => WC_Payment_Gateway).
     * @return array
     */
    function mu_filter_payment_gateways_by_country( $gateways ) {
        // En el admin (sin AJAX) no filtramos: la lista debe verse completa.
        if ( is_admin() && ! wp_doing_ajax() ) {
            return $gateways;
        }

        $country = mu_get_customer_country();

        // Sin país determinado: fallback seguro, no filtramos.
        if ( '' === $country ) {
            return $gateways;
        }

        $rules   = mu_get_payment_gateways_country_rules();
        $default = ( isset( $rules['default'] ) && is_array( $rules['default'] ) ) ? $rules['default'] : [];
        $rule    = ( isset( $rules[ $country ] ) && is_array( $rules[ $country ] ) ) ? $rules[ $country ] : $default;

        // Lista blanca: si se define y no está vacía, sólo esos gateways sobreviven.
        if ( ! empty( $rule['allow'] ) && is_array( $rule['allow'] ) ) {
            $allow    = array_map( 'strval', $rule['allow'] );
            $gateways = array_intersect_key( $gateways, array_flip( $allow ) );
        }

        // Lista negra: ocultar los gateways indicados.
        if ( ! empty( $rule['deny'] ) && is_array( $rule['deny'] ) ) {
            foreach ( $rule['deny'] as $gateway_id ) {
                unset( $gateways[ (string) $gateway_id ] );
            }
        }

        return $gateways;
    }
}
add_filter( 'woocommerce_available_payment_gateways', 'mu_filter_payment_gateways_by_country' );