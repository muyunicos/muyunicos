<?php
/**
 * Muy Únicos - Sistema Multi-País y Modal de Sugerencia
 * 
 * Incluye:
 * - Funciones auxiliares multi-país (CORE)
 * - Auto-detección de país por dominio (Esencial para "WooCommerce Price Based on Country")
 * - Configuración de decimales según el país
 * - Shortcode país de facturación
 * - Modal de sugerencia de país (geolocalización)
 * - Selector de país en header
 * 
 * @package GeneratePress_Child
 * @since 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) exit;

// ============================================
// FUNCIONES AUXILIARES MULTI-PAÍS (CORE)
// ============================================

if ( ! function_exists( 'muyu_normalize_host' ) ) {
    /**
     * Normaliza un host: quita puerto, prefijo www. (case-insensitive) y pasa a
     * minusculas. Fuente unica para que la deteccion por dominio no diverja entre
     * modulos (un `WWW.` o `Www.` debe resolver igual que `www.`).
     *
     * @param string|null $host Host a normalizar; si es null usa HTTP_HOST.
     * @return string Host normalizado (sin puerto, sin www., en minusculas).
     */
    function muyu_normalize_host( $host = null ) {
        if ( null === $host ) {
            $host = $_SERVER['HTTP_HOST'] ?? '';
        }
        $host = preg_replace( '/:\d+$/', '', trim( (string) $host ) );
        return strtolower( preg_replace( '/^www\./i', '', $host ) );
    }
}

if ( ! function_exists( 'muyu_get_main_domain' ) ) {
    /**
     * Obtiene el dominio principal (cacheado por request).
     *
     * Los prefijos de subdominio se DERIVAN de `muyu_get_countries_data()` (fuente
     * unica): agregar un pais ahi ya habilita su deteccion, sin mantener una lista
     * duplicada a mano que se desincroniza y hace caer el pais al fallback 'AR'.
     *
     * @param string|null $host Host explicito (para pruebas); si es null usa el actual.
     * @return string Dominio principal (ej: 'muyunicos.com').
     */
    function muyu_get_main_domain( $host = null ) {
        static $main_domain = null;
        $use_static = ( null === $host );

        if ( $use_static && null !== $main_domain ) {
            return $main_domain;
        }

        $host = muyu_normalize_host( $host );

        // Prefijos de subdominio derivados de la configuracion de paises.
        $known_subs = [];
        if ( function_exists( 'muyu_get_countries_data' ) ) {
            foreach ( muyu_get_countries_data() as $data ) {
                if ( empty( $data['host'] ) ) {
                    continue;
                }
                $label = explode( '.', $data['host'] )[0];
                if ( '' !== $label && 'muyunicos' !== $label ) {
                    $known_subs[ $label . '.' ] = true;
                }
            }
        }
        $known_subs = array_keys( $known_subs );

        $result = $host;
        foreach ( $known_subs as $sub ) {
            if ( '' !== $sub && strpos( $host, $sub ) === 0 ) {
                $result = substr( $host, strlen( $sub ) );
                break;
            }
        }

        if ( '' === $result ) {
            $result = 'muyunicos.com'; // fallback extremo
        }

        if ( $use_static ) {
            $main_domain = $result;
        }

        return $result;
    }
}

if ( ! function_exists( 'muyu_country_language_prefix' ) ) {
    /**
     * Retorna el prefijo de idioma para un código de país
     * 
     * @param string $code Código de país (BR, US, etc.)
     * @return string Prefijo de idioma ('/pt', '/en', '')
     */
    function muyu_country_language_prefix( $code ) {
        $prefixes = [
            'BR' => '/pt',
            'US' => '/en'
        ];
        
        return $prefixes[ $code ] ?? '';
    }
}

if ( ! function_exists( 'muyu_get_current_language' ) ) {
    /**
     * Detecta el idioma actual de la página.
     *
     * Fuente principal: wpLingua (wplng_get_language_current_id()), que decide
     * el idioma real de cada URL. Si no está activo se cae al prefijo de la
     * ruta ('/pt', '/en') y, por último, al país del subdominio (BR→pt, US→en).
     * 
     * @return string 'es', 'en' o 'pt'
     */
    function muyu_get_current_language() {
        $permitidos = [ 'es', 'en', 'pt' ];

        // 1) wpLingua conoce el idioma real de la página: su API es la fuente de
        //    verdad. Devuelve el idioma de origen cuando la URL no trae prefijo.
        if ( function_exists( 'wplng_get_language_current_id' ) ) {
            $lang = substr( strtolower( (string) wplng_get_language_current_id() ), 0, 2 );
            if ( in_array( $lang, $permitidos, true ) ) {
                return $lang;
            }
        }

        // 2) Prefijo de idioma en la ruta ('/pt', '/pt/', '/en', '/en/').
        //    Se exige el separador final para no confundir /entrega/ con /en.
        $request_uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '/';
        $path        = '/' . ltrim( (string) wp_parse_url( $request_uri, PHP_URL_PATH ), '/' );

        foreach ( $permitidos as $code ) {
            if ( preg_match( '#^/' . $code . '(/|$)#', $path ) ) {
                return $code;
            }
        }

        // 3) País del subdominio (BR→pt, US→en, resto→es).
        $pais   = muyu_get_current_country_from_subdomain();
        $prefix = muyu_country_language_prefix( $pais );
        if ( '/pt' === $prefix ) return 'pt';
        if ( '/en' === $prefix ) return 'en';
        return 'es';
    }
}

if ( ! function_exists( 'muyu_get_countries_data' ) ) {
    /**
     * Retorna el array completo de configuración de países
     * 
     * @return array Array asociativo con configuración de cada país
     */
    function muyu_get_countries_data() {
        // 'tz': huso del país. Cualquier módulo que resuelva fechas locales (hoy el Hero,
        // con ventanas de fechas por país) necesita el huso del DESTINO, no el del
        // servidor: si no, "01/06" cae a horas distintas en cada subdominio y puede caer
        // el día anterior. La identidad del país la define el subdominio; el huso es
        // parte de esa identidad.
        return [
            'MX' => [ 'name' => 'México',        'host' => 'mexico.muyunicos.com', 'flag' => 'mx', 'lang' => 'es', 'tz' => 'America/Mexico_City' ],
            'CO' => [ 'name' => 'Colombia',      'host' => 'co.muyunicos.com',     'flag' => 'co', 'lang' => 'es', 'tz' => 'America/Bogota' ],
            'ES' => [ 'name' => 'España',        'host' => 'es.muyunicos.com',     'flag' => 'es', 'lang' => 'es', 'tz' => 'Europe/Madrid' ],
            'CL' => [ 'name' => 'Chile',         'host' => 'cl.muyunicos.com',     'flag' => 'cl', 'lang' => 'es', 'tz' => 'America/Santiago' ],
            'PE' => [ 'name' => 'Perú',          'host' => 'pe.muyunicos.com',     'flag' => 'pe', 'lang' => 'es', 'tz' => 'America/Lima' ],
            'BR' => [ 'name' => 'Brasil',        'host' => 'br.muyunicos.com',     'flag' => 'br', 'lang' => 'pt', 'tz' => 'America/Sao_Paulo' ],
            'EC' => [ 'name' => 'Ecuador',       'host' => 'ec.muyunicos.com',     'flag' => 'ec', 'lang' => 'es', 'tz' => 'America/Guayaquil' ],
            'AR' => [ 'name' => 'Argentina',     'host' => 'muyunicos.com',        'flag' => 'ar', 'lang' => 'es', 'tz' => 'America/Argentina/Buenos_Aires' ],
            'US' => [ 'name' => 'United States', 'host' => 'us.muyunicos.com',     'flag' => 'us', 'lang' => 'en', 'tz' => 'America/New_York' ],
            'CR' => [ 'name' => 'Costa Rica',    'host' => 'cr.muyunicos.com',     'flag' => 'cr', 'lang' => 'es', 'tz' => 'America/Costa_Rica' ],
        ];
    }
}

if ( ! function_exists( 'muyu_host_to_country_map' ) ) {
    /**
     * Mapa host normalizado -> codigo de pais, derivado de countries_data.
     *
     * Fuente unica para no mantener una lista duplicada a mano: la clave es el
     * host completo normalizado (`muyunicos.com`, `br.muyunicos.com`, ...), no el
     * prefijo de subdominio. Se cachea una sola vez por request.
     *
     * @return array<string,string> Host normalizado => codigo de pais.
     */
    function muyu_host_to_country_map() {
        static $map = null;
        if ( null !== $map ) {
            return $map;
        }

        $map = [];
        foreach ( muyu_get_countries_data() as $code => $data ) {
            if ( empty( $data['host'] ) ) {
                continue;
            }
            $map[ muyu_normalize_host( $data['host'] ) ] = $code;
        }

        return $map;
    }
}

if ( ! function_exists( 'muyu_country_from_host' ) ) {
    /**
     * Resuelve el pais a partir de un host explicito (funcion pura, sin statics de
     * host: permite probar todos los subdominios en un mismo proceso).
     *
     * @param string $host Host a resolver.
     * @return string Codigo de pais (AR por defecto, incluidos hosts desconocidos).
     */
    function muyu_country_from_host( $host ) {
        $map = muyu_host_to_country_map();

        return $map[ muyu_normalize_host( $host ) ] ?? 'AR';
    }
}

if ( ! function_exists( 'muyu_get_current_country_from_subdomain' ) ) {
    /**
     * Detecta el código de país según el subdominio actual
     * 
     * @return string Código de país (AR por defecto)
     */
    function muyu_get_current_country_from_subdomain() {
        return muyu_country_from_host( muyu_normalize_host() );
    }
}

if ( ! function_exists( 'muyu_current_country_name' ) ) {
    /**
     * Nombre legible del país del request actual (según el subdominio).
     *
     * Fuente única para títulos/metadatos que antes reimplementaban el lookup
     * `$countries[ $code ]['name']`.
     *
     * @return string Nombre del país, o '' si no hay datos.
     */
    function muyu_current_country_name() {
        $countries = muyu_get_countries_data();
        $code      = muyu_get_current_country_from_subdomain();

        return $countries[ $code ]['name'] ?? '';
    }
}

if ( ! function_exists( 'muyu_clean_uri' ) ) {
    /**
     * Normaliza una URI agregando el prefijo de idioma si corresponde
     * 
     * @param string $prefix Prefijo de idioma ('/pt', '/en', '')
     * @param string $uri URI a normalizar
     * @return string URI normalizada
     */
    function muyu_clean_uri( $prefix, $uri ) {
        $uri = '/' . ltrim( preg_replace( '#/+#', '/' , $uri ), '/' );
        if ( $prefix && strpos( $uri, $prefix ) === 0 ) return $uri;
        return $prefix . $uri;
    }
}

if ( ! function_exists( 'muyu_normalize_query_string' ) ) {
    /**
     * Normaliza una query string codificando los caracteres que WordPress
     * considera NO canónicos al reconstruir URLs.
     *
     * Motivo (medido en producción el 2026-10-16): si la query trae `*`, `+` o
     * `@` crudos — como el parámetro `_gl` que el linker de Google inyecta al
     * hacer clic en un enlace cross-domain —, `redirect_canonical()` escapa
     * esos caracteres al comparar con la URL canónica (`*` → `%2A`,
     * `+` → `%20`, `@` → `%40`), no la reconoce como canónica y responde 301 a
     * la home SIN el prefijo de idioma (`/pt/?_gl=1*abc` → `/?_gl=1%2Aabc`).
     * Codificarlos al generar el enlace evita ese 301.
     *
     * Solo se toca la query cuando contiene esos caracteres: así los filtros
     * habituales del catálogo (arrays, `filter_*`, `product_tag`...) viajan
     * intactos, tal como los generó WordPress.
     *
     * @param string $query_string Query string (con o sin '?' inicial).
     * @return string Query normalizada CON '?' inicial, o '' si no había query.
     */
    function muyu_normalize_query_string( $query_string ) {
        $query_string = ltrim( (string) $query_string, '?' );
        if ( '' === $query_string ) {
            return '';
        }

        // Sin caracteres problemáticos se devuelve la query tal cual.
        if ( ! preg_match( '/[*+@]/', $query_string ) ) {
            return '?' . $query_string;
        }

        $args = [];
        parse_str( $query_string, $args );
        if ( empty( $args ) ) {
            return '';
        }

        // RFC3986 (rawurlencode) es lo que el core acepta como canónico:
        // `~`, `-`, `_` y `.` quedan sin escapar (verificado con curl).
        $normalized = http_build_query( $args, '', '&', PHP_QUERY_RFC3986 );

        return '' === $normalized ? '' : '?' . $normalized;
    }
}

if ( ! function_exists( 'muyu_country_url' ) ) {
    function muyu_country_url( $host, $prefix, $path, $qs = '', $scheme = 'https' ) {
        $raw  = (string) $path;
        $path = (string) wp_parse_url( $raw, PHP_URL_PATH );
        if ( '' === $qs ) {
            $qs = (string) wp_parse_url( $raw, PHP_URL_QUERY );
        }
        $target_path = ( '' === trim( $path, '/' ) )
            ? '/'
            : muyu_clean_uri( $prefix, $path );
        $query = muyu_normalize_query_string( $qs );
        return $scheme . '://' . rtrim( $host, '/' ) . $target_path . $query;
    }
}

if ( ! function_exists( 'mu_i18n_pick' ) ) {
    /**
     * Selecciona el texto de un mapa i18n para el idioma dado, con fallback a 'es'.
     *
     * @param array  $map  Mapa clave => texto por idioma.
     * @param string $lang Idioma actual.
     * @return array|string
     */
    function mu_i18n_pick( array $map, $lang ) {
        return $map[ $lang ] ?? $map['es'] ?? $map;
    }
}

if ( ! function_exists( 'muyu_country_modal_i18n_map' ) ) {
    /**
     * Mapa i18n completo del modal (es/pt/en). Cache-safe: es estatico, no depende
     * del visitante. El JS elige el idioma segun el pais por IP (target.lang).
     *
     * @return array<string,array{title:string,question:string,stay:string,close:string}>
     */
    function muyu_country_modal_i18n_map() {
        return [
            'pt' => [
                'title'    => '¡Olá!',
                'question' => 'Você deseja comprar do %s?',
                'stay'     => 'Permanecer neste site e não perguntar novamente',
                'close'    => 'Fechar',
            ],
            'en' => [
                'title'    => 'Hi!',
                'question' => 'Do you want to shop from %s?',
                'stay'     => 'Stay on this site and do not ask again',
                'close'    => 'Close',
            ],
            'es' => [
                'title'    => '¡Hola!',
                'question' => '¿Quieres comprar desde %s?',
                'stay'     => 'Quedarme en este sitio',
                'close'    => 'Cerrar',
            ],
        ];
    }
}

if ( ! function_exists( 'muyu_country_modal_i18n' ) ) {
    function muyu_country_modal_i18n( $lang ) {
        return mu_i18n_pick( muyu_country_modal_i18n_map(), $lang );
    }
}

// ============================================
// GEOLOCALIZACIÓN (fuente única: subdominio)
// ============================================

/**
 * Pais por IP SIN sombra del dominio.
 *
 * A diferencia de la vieja `muyu_get_cached_geolocation()` (cuya prioridad "dominio
 * primero" hacia que el pais siempre coincidiera con el host visitado —correcto para
 * precios, ciego para el detector de IP—), esta funcion resuelve exclusivamente la
 * geolocalizacion por IP de WooCommerce y la cachea en un transient propio. Es la
 * UNICA excepcion UX a "el pais lo define el host": solo alimenta el modal; jamas
 * precios/impuestos/checkout, que siguen usando el subdominio
 * (muyu_get_current_country_from_subdomain).
 *
 * Si WooCommerce/MaxMind no estan disponibles devuelve null (degradacion aceptada:
 * el modal no aparece).
 *
 * @return string|null Codigo ISO en mayusculas, o null.
 */
if ( ! function_exists( 'muyu_get_ip_country' ) ) {
    function muyu_get_ip_country() {
        static $ip_country = null;

        if ( null !== $ip_country ) {
            return $ip_country;
        }

        $ip        = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( $_SERVER['REMOTE_ADDR'] ) : '';
        $cache_key = 'muyu_ip_country_' . md5( $ip );

        $cached = get_transient( $cache_key );
        if ( false !== $cached && ! empty( $cached['country'] ) ) {
            $ip_country = strtoupper( $cached['country'] );
            return $ip_country;
        }

        if ( ! function_exists( 'wc_get_customer_geolocation' ) ) {
            return null;
        }

        try {
            $geo = wc_get_customer_geolocation();
        } catch ( Exception $e ) {
            if ( function_exists( 'mu_perf_log' ) ) {
                mu_perf_log( 'IP geolocation DB error', [ 'error' => $e->getMessage() ] );
            }
            return null;
        }

        if ( empty( $geo['country'] ) ) {
            return null;
        }

        $ip_country = strtoupper( sanitize_text_field( $geo['country'] ) );
        set_transient( $cache_key, [ 'country' => $ip_country ], DAY_IN_SECONDS );

        return $ip_country;
    }
}

/**
 * Endpoint AJAX de solo lectura: devuelve el pais por IP para el JS del modal.
 *
 * Es una lectura ligera, cacheada server-side en transient propio (muyu_get_ip_country).
 * NO usa nonce: el config `muGeoData` se hornea en el HTML que LiteSpeed cachea, y un
 * nonce expiraria (~12h) rompiendo el modal en paginas cacheadas. Al ser solo lectura
 * (pais del propio visitante, sin mutar estado ni exponer datos de terceros) no lo
 * necesita. Guarda anti-bot para no hacer geolocalizacion a rastreadores.
 */
if ( ! function_exists( 'mu_ip_country_endpoint' ) ) {
    function mu_ip_country_endpoint() {
        if ( function_exists( 'mu_is_bot' ) && mu_is_bot() ) {
            wp_send_json_error( [ 'message' => 'bot' ] );
        }

        $country = muyu_get_ip_country();
        if ( empty( $country ) ) {
            wp_send_json_error( [ 'message' => 'Pais por IP no disponible' ] );
        }

        wp_send_json_success( [ 'country' => $country ] );
    }
    add_action( 'wp_ajax_mu_ip_country', 'mu_ip_country_endpoint' );
    add_action( 'wp_ajax_nopriv_mu_ip_country', 'mu_ip_country_endpoint' );
}

// ============================================
// DECIMALES DE PRECIO POR PAÍS
// ============================================

if ( ! function_exists( 'muyu_price_decimals_for_country' ) ) {
    /**
     * Fuente unica de decimales de precio por pais. La usan tanto el front
     * (`mu_custom_price_decimals`) como el feed de Google (`mu_feed_google_decimals`)
     * para que no diverjan.
     *
     * AR, CL y CO no usan decimales en la practica; el resto usa 2.
     *
     * @param string $code Codigo de pais.
     * @return int Cantidad de decimales.
     */
    function muyu_price_decimals_for_country( $code ) {
        return in_array( $code, array( 'AR', 'CL', 'CO' ), true ) ? 0 : 2;
    }
}

if ( ! function_exists( 'mu_custom_price_decimals' ) ) {
    /**
     * Ajusta el número de decimales según el país detectado por URL.
     * AR, CL y CO no usan decimales en la práctica.
     * Los demás (MX, ES, PE, BR, EC, US, CR) usan 2 decimales de forma predeterminada.
     * 
     * @param int $decimals Cantidad de decimales configurada en WooCommerce.
     * @return int Cantidad de decimales adaptada al país actual.
     */
    function mu_custom_price_decimals( $decimals ) {
        // Verificar que WCPBC esté disponible para evitar conflictos
        if ( ! class_exists( 'WC_Product_Price_Based_Country' ) ) {
            return $decimals; // Fallback si WCPBC no está cargado
        }
        
        $country = muyu_get_current_country_from_subdomain();
        
        return muyu_price_decimals_for_country( $country );
    }
}
add_filter( 'wc_get_price_decimals', 'mu_custom_price_decimals', 99 );

// ============================================
// AUTO-DETECCIÓN DE PAÍS POR DOMINIO
// ============================================

if ( ! function_exists( 'mu_apply_country_by_domain' ) ) {
    /**
     * Detecta automáticamente el país según el subdominio y lo aplica
     * de forma consistente a WC Customer y a la sesión WC.
     *
     * El subdominio SIEMPRE manda: es la señal correcta de país en esta
     * arquitectura multi-país. No se hace skip para usuarios logueados,
     * porque un cliente con billing de Argentina que entra por
     * mexico.muyunicos.com debe ver precios en MXN.
     *
     * Se ejecuta en múltiples hooks para cubrir todo el flujo:
     * - woocommerce_init (antes de que WCPBC resuelva la zona de precios) y template_redirect (carga inicial de página)
     * - woocommerce_checkout_update_order_review (AJAX del checkout)
     * - woocommerce_cart_loaded_from_session (carga del carrito desde sesión)
     *
     * @return bool True si se aplicó un país, false si no.
     */
    function mu_apply_country_by_domain() {
        if ( is_admin() || ! function_exists( 'WC' ) || ! WC()->customer ) return false;
        
        // Verificar que WCPBC esté disponible para evitar conflictos
        if ( ! class_exists( 'WC_Product_Price_Based_Country' ) ) {
            return false; // Si WCPBC no está cargado, no interferir
        }
        
        $current_host = muyu_normalize_host();

        $host_to_country_map = muyu_host_to_country_map();

        // Host desconocido (subdominio no registrado): no se fuerza pais; se deja
        // que WooCommerce/WCPBC resuelvan con el default. `isset` preserva este skip.
        if ( ! isset( $host_to_country_map[ $current_host ] ) ) return false;

        $detected_country_code = $host_to_country_map[ $current_host ];
        $current_billing       = WC()->customer->get_billing_country();
        
        // Si ya está correcto, no hacer nada (evita escrituras innecesarias)
        if ( $detected_country_code === $current_billing ) return false;
        
        // Inicializar sesión si no existe (requerido para invitados)
        if ( WC()->session && ! WC()->session->has_session() ) {
            WC()->session->set_customer_session_cookie( true );
        }
        
        // Actualizar país del cliente (billing + shipping)
        WC()->customer->set_billing_country( $detected_country_code );
        WC()->customer->set_shipping_country( $detected_country_code );
        WC()->customer->save();
        
        // Persistir en sesión WC para que WCPBC lea el país correcto
        // durante el recálculo del checkout (woocommerce_checkout_update_order_review)
        if ( WC()->session ) {
            $customer_data = WC()->session->get( 'customer' );
            if ( ! is_array( $customer_data ) ) {
                $customer_data = [];
            }
            $customer_data['country']  = $detected_country_code;
            $customer_data['billing_country']  = $detected_country_code;
            $customer_data['shipping_country'] = $detected_country_code;
            WC()->session->set( 'customer', $customer_data );
        }
        
        return true;
    }
}

/**
 * Hook en template_redirect: carga inicial de página.
 * Prioridad 10 (antes de que WCPBC calcule precios).
 */
if ( ! function_exists( 'mu_auto_detect_country_by_domain' ) ) {
    function mu_auto_detect_country_by_domain() {
        mu_apply_country_by_domain();
    }
}
add_action( 'template_redirect', 'mu_auto_detect_country_by_domain', 10 );
add_action( 'woocommerce_init', 'mu_auto_detect_country_by_domain', 1 ); // Antes de WCPBC: sin esto, una sesion de otro subdominio (AR->BR) deja el HTML en ARS hasta el proximo request.
add_action( 'woocommerce_init', 'mu_auto_detect_country_by_domain', 5 ); // [Fix 1st request] WooCommerce crea el customer en woocommerce_init p2; p1 es un no-op (customer null) y p10 ya es tarde (WCPBC ya calculo en ARS). p5 corre despues del customer y antes de WCPBC.
add_action( 'wp', 'mu_auto_detect_country_by_domain', 5 ); // Refuerzo: `wp` corre despues de init/woocommerce_init y antes del render; cubre el caso en que WCPBC resuelva la zona de forma perezosa al primer acceso al precio.

/**
 * Hook en woocommerce_checkout_update_order_review: AJAX del checkout.
 * Es aquí donde WCPBC recalcula la moneda; si el país no está sincronizado,
 * el carrito queda en ARS en subdominios extranjeros.
 * Prioridad 5 (antes de que WCPBC procese el recálculo).
 */
if ( ! function_exists( 'mu_apply_country_on_checkout_update' ) ) {
    function mu_apply_country_on_checkout_update() {
        mu_apply_country_by_domain();
    }
}
add_action( 'woocommerce_checkout_update_order_review', 'mu_apply_country_on_checkout_update', 5 );

/**
 * Hook en woocommerce_cart_loaded_from_session: carga del carrito desde sesión.
 * Garantiza que el carrito nunca quede en ARS en un subdominio extranjero,
 * incluso si la sesión fue creada en otro subdominio.
 * Prioridad 5 (antes de que WCPBC calcule precios del carrito).
 */
if ( ! function_exists( 'mu_apply_country_on_cart_loaded' ) ) {
    function mu_apply_country_on_cart_loaded() {
        mu_apply_country_by_domain();
    }
}
add_action( 'woocommerce_cart_loaded_from_session', 'mu_apply_country_on_cart_loaded', 5 );

// ============================================
// AVISO: WCPBC AUSENTE EN SUBDOMINIO NO-AR
// ============================================

if ( ! function_exists( 'mu_warn_wcpbc_missing' ) ) {
    /**
     * Registra una senal (una sola vez por request) cuando WCPBC no esta activo y
     * el host es un subdominio no-AR: sin WCPBC los precios quedan en la moneda base
     * (ARS) en todos los subdominios y el fallo es invisible. El aviso viaja por
     * mu_perf_log (si existe) para no ensuciar la salida del front.
     *
     * @return void
     */
    function mu_warn_wcpbc_missing() {
        static $done = false;
        if ( $done ) {
            return;
        }
        if ( class_exists( 'WC_Product_Price_Based_Country' ) ) {
            return;
        }
        $country = muyu_get_current_country_from_subdomain();
        if ( 'AR' === $country ) {
            return;
        }
        $done = true;
        if ( function_exists( 'mu_perf_log' ) ) {
            mu_perf_log( 'WCPBC inactivo en subdominio no-AR: precios en moneda base', array( 'country' => $country ) );
        }
    }
}
add_action( 'template_redirect', 'mu_warn_wcpbc_missing', 99 );

// ============================================
// UBICACIÓN POR DEFECTO DEL CLIENTE (PAÍS DEL SUBDOMINIO)
// ============================================

/**
 * Fija el país del subdominio en la ubicación por defecto del cliente mediante
 * los filtros nativos de WooCommerce que WCPBC y WC leen al inicio (antes de
 * template_redirect). Así el país está correcto antes de calcular/renderizar
 * precios y el HTML del servidor sale en la moneda local desde el primer
 * request (sin AJAX, sin flash ARS). mu_apply_country_by_domain() se conserva
 * como refuerzo de sesión.
 */
if ( ! function_exists( 'mu_default_location_string_by_domain' ) ) {
    /**
     * Filtro de cadena (p. ej. "MX" o "US:CA") previo a la geolocalización.
     *
     * @param string $default_location Ubicación por defecto en texto.
     * @return string Código de país del subdominio.
     */
    function mu_default_location_string_by_domain( $default_location ) {
        return muyu_get_current_country_from_subdomain();
    }
    add_filter( 'woocommerce_customer_default_location', 'mu_default_location_string_by_domain' );
}

if ( ! function_exists( 'mu_default_location_array_by_domain' ) ) {
    /**
     * Filtro de array (country/state) posterior a la geolocalización: manda el
     * subdominio por encima de la detección por IP.
     *
     * @param array $default_location Ubicación por defecto (country/state).
     * @return array Ubicación con el país del subdominio.
     */
    function mu_default_location_array_by_domain( $default_location ) {
        if ( ! is_array( $default_location ) ) {
            $default_location = array();
        }
        $default_location['country'] = muyu_get_current_country_from_subdomain();
        return $default_location;
    }
    add_filter( 'woocommerce_customer_default_location_array', 'mu_default_location_array_by_domain' );
}

// ============================================
// SHORTCODE PAÍS DE FACTURACIÓN
// ============================================

if ( ! function_exists( 'mostrar_nombre_pais_facturacion' ) ) {
    /**
     * Shortcode que muestra el nombre del país de facturación actual.
     *
     * Fuente primaria: muyu_current_country_name() (el país lo define el subdominio).
     * Fallback: el nombre del país de billing de WooCommerce, por si el subdominio no
     * resuelve (p. ej. un host no registrado). No se pierde el fallback histórico.
     *
     * @return string Nombre del país o string vacío
     */
    function mostrar_nombre_pais_facturacion() {
        $name = function_exists( 'muyu_current_country_name' ) ? muyu_current_country_name() : '';
        if ( '' !== $name ) {
            return esc_html( $name );
        }

        if ( ! function_exists( 'WC' ) || ! WC()->customer ) return '';

        $country_code = WC()->customer->get_billing_country();
        if ( empty( $country_code ) ) return '';

        $countries = WC()->countries->get_countries();
        return isset( $countries[ $country_code ] ) ? esc_html( $countries[ $country_code ] ) : '';
    }
}
add_shortcode( 'mi_pais_facturacion', 'mostrar_nombre_pais_facturacion' );

// ============================================
// MODAL DE SUGERENCIA DE PAÍS
// ============================================

if ( ! function_exists( 'mu_is_technical_request' ) ) {
    /**
     * True si el request NO es del front del comprador (admin, AJAX, cron, feed,
     * REST, WP-CLI o JSON). Fuente unica para los guards de las funciones de front.
     *
     * @return bool
     */
    function mu_is_technical_request() {
        if ( is_admin() || wp_doing_ajax() || wp_doing_cron() || is_feed() ) return true;
        if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) return true;
        if ( defined( 'WP_CLI' ) && WP_CLI ) return true;
        if ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) return true;
        return false;
    }
}

/**
 * Encola SIEMPRE el modal en el front con configuracion cache-safe.
 *
 * El HTML cacheado por LiteSpeed es agnostico (sin logica de IP server-side); la
 * decision de mostrar el modal la toma country-modal.js por IP. La config
 * `muGeoData` depende solo de host+path (cache por subdominio) e incluye el mapa
 * i18n completo (estatico, por pais): nunca datos del visitante ni nonce.
 */
if ( ! function_exists( 'mu_country_modal_enqueue' ) ) {
    function mu_country_modal_enqueue() {
        if ( is_admin() ) return;

        $theme_version = wp_get_theme()->get( 'Version' );
        $theme_uri     = get_stylesheet_directory_uri();

        wp_enqueue_style( 'mu-country-modal', $theme_uri . '/css/components/country-modal.css', [ 'mu-base' ], $theme_version );
        wp_enqueue_script( 'mu-country-modal-js', $theme_uri . '/js/country-modal.js', [], $theme_version, true );

        if ( ! wp_script_is( 'mu-country-modal-js', 'enqueued' ) ) {
            return;
        }

        $countries      = muyu_get_countries_data();
        $current_host   = muyu_normalize_host();
        $request_uri    = $_SERVER['REQUEST_URI'] ?? '/';
        $request_path   = (string) wp_parse_url( $request_uri, PHP_URL_PATH );
        $request_qs     = muyu_normalize_query_string( (string) wp_parse_url( $request_uri, PHP_URL_QUERY ) );
        $is_root        = ( '' === trim( $request_path, '/' ) );

        // URLs destino listas por pais: quitar prefijo de idioma actual, agregar el
        // del pais destino (raiz sin prefijo: BR/US ya se sirven en su idioma), query
        // normalizada. Depende solo de host+path => cache-safe por subdominio.
        $countries_map = [];
        foreach ( $countries as $code => $data ) {
            $prefix      = muyu_country_language_prefix( $code );
            $target_path = $is_root ? '/' : muyu_clean_uri( $prefix, $request_path );
            $countries_map[ $code ] = [
                'name' => $data['name'],
                'flag' => $data['flag'],
                'lang' => $data['lang'],
                'host' => muyu_normalize_host( $data['host'] ),
                'url'  => esc_url_raw( 'https://' . rtrim( $data['host'], '/' ) . $target_path . $request_qs ),
            ];
        }

        wp_localize_script( 'mu-country-modal-js', 'muGeoData', [
            'currentHost' => $current_host,
            'countries'   => $countries_map,
            'i18n'        => muyu_country_modal_i18n_map(),
            'stayCookie'  => 'muyu_stay_here',
            'ajaxUrl'     => admin_url( 'admin-ajax.php' ),
            'ipEndpoint'  => 'mu_ip_country',
        ] );
    }
    add_action( 'wp_enqueue_scripts', 'mu_country_modal_enqueue', 30 );
}

// ============================================
// SELECTOR DE PAÍS EN HEADER
// ============================================

if ( ! function_exists( 'render_country_redirect_selector' ) ) {
    /**
     * Renderiza el selector de país con banderas
     * 
     * @return string HTML del selector
     */
    function render_country_redirect_selector() {
        if ( ! function_exists( 'WC' ) || ! WC()->customer ) return '';
        
        $countries_data = muyu_get_countries_data();
        // El selector marca por SUBDOMINIO, no por billing: el subdominio es la
        // fuente de verdad del país (define moneda, impuestos y envíos). Subdominio
        // y billing no deberían divergir: al cambiar `billing_country`,
        // js/checkout.js redirige al subdominio del país (muCheckout.currentCountry
        // = subdominio, functions.php) y el servidor mantiene billing=subdominio en
        // template_redirect/woocommerce_init/wp/checkout/cart (mu_apply_country_by_domain).
        $current_country_code = muyu_get_current_country_from_subdomain();
        
        if ( ! isset( $countries_data[ $current_country_code ] ) ) $current_country_code = 'AR';
        
        $current_country_data = $countries_data[ $current_country_code ];
        $request_uri = $_SERVER['REQUEST_URI'] ?? '/';
        $scheme = ( isset( $_SERVER['HTTPS'] ) && $_SERVER['HTTPS'] !== 'off' ) ? 'https' : 'http';

        ob_start();
        ?>
        <div id="country-redirect-selector" class="country-redirect-container">
            <div class="country-selector-trigger" title="Cambiar de País" tabindex="0" role="button" aria-haspopup="true" aria-expanded="false">
                <img src="https://flagcdn.com/w40/<?php echo esc_attr( $current_country_data['flag'] ); ?>.png" alt="<?php echo esc_attr( $current_country_data['name'] ); ?>" />
            </div>
            <ul class="country-selector-dropdown" aria-label="Cambiar país">
                <div class="dropdown-header"><p>Selecciona tu país</p></div>
                <?php foreach ( $countries_data as $code => $country ) : ?>
                    <?php if ( $code !== $current_country_code ) : ?>
                        <?php
                        $prefix = muyu_country_language_prefix( $code );
                        $target_url = muyu_country_url( $country['host'], $prefix, $request_uri, '', $scheme );
                        ?>
                        <li>
                            <a href="<?php echo esc_url( $target_url ); ?>">
                                <img src="https://flagcdn.com/w40/<?php echo esc_attr( $country['flag'] ); ?>.png" alt="<?php echo esc_attr( $country['name'] ); ?>" />
                                <span><?php echo esc_html( $country['name'] ); ?></span>
                            </a>
                        </li>
                    <?php endif; ?>
                <?php endforeach; ?>
            </ul>
        </div>
        <?php
        return ob_get_clean();
    }
}
add_shortcode( 'country_redirect_selector', 'render_country_redirect_selector' );

/**
 * Inyecta el selector de país en el header
 *
 * HOOK: 'generate_before_header_content' — NO usar 'generate_header'.
 * En GeneratePress, `generate_header` dispara ANTES del `<header>`: el
 * marcado quedaba fuera de la barra y, al no estar posicionado en
 * absoluto, ocupaba su propia franja vacía encima del encabezado.
 * `generate_before_header_content` dispara dentro de `.inside-header`,
 * que es donde la bandera debe vivir. Verificado contra producción el
 * 2026-10-02 con el orden real del DOM.
 */
if ( ! function_exists( 'mu_inject_country_selector_header' ) ) {
    function mu_inject_country_selector_header() {
        if ( ! function_exists( 'render_country_redirect_selector' ) ) return;
        ?>
        <div class="mu-header-country-item">
            <?php echo render_country_redirect_selector(); ?>
        </div>
        <?php
    }
    add_action( 'generate_before_header_content', 'mu_inject_country_selector_header', 1 );
}

// ============================================
// BODY DATA ATTRIBUTE PARA CSS-ONLY CURRENCY SYMBOLS
// ============================================

if ( ! function_exists( 'mu_add_country_body_attribute' ) ) {
    /**
     * Agrega data-country al body para CSS-only currency symbol replacement
     * Permite que CSS seleccione símbolos de moneda específicos por país
     * 
     * @param array $classes Clases existentes del body
     * @return array Clases modificadas
     */
    function mu_add_country_body_attribute( $classes ) {
        // Obtener país actual del subdominio
        $current_country = function_exists( 'muyu_get_current_country_from_subdomain' ) 
            ? muyu_get_current_country_from_subdomain() 
            : 'AR';
        
        // Agregar el país como clase para que CSS pueda seleccionarlo
        $classes[] = 'mu-country-' . strtolower( $current_country );
        
        return $classes;
    }
    add_filter( 'body_class', 'mu_add_country_body_attribute' );
}

// ============================================
// COMPATIBILIDAD wpLingua (autocarga)
// ============================================

/**
 * Carga inc/compat-wplingua.php también desde aquí.
 *
 * Motivo: el despliegue es automático (función Git de Hostinger) y si
 * functions.php no llega actualizado al servidor —conflicto local en el pull,
 * subida parcial— el módulo queda en disco sin que nadie lo cargue: el filtro no
 * se registra y el bug del prefijo de idioma sigue activo en producción sin
 * ninguna señal visible. Cargándolo desde geo.php, el fix viaja con el módulo
 * del que depende.
 *
 * require_once + function_exists: si functions.php ya lo cargó, esta línea no
 * hace nada y el filtro no se registra dos veces.
 */
if ( ! function_exists( 'mu_wplingua_keep_language_prefix' ) && file_exists( __DIR__ . '/compat-wplingua.php' ) ) {
    require_once __DIR__ . '/compat-wplingua.php';
}
