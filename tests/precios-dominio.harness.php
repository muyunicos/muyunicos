<?php
/**
 * Arnés de auditoría de precios por dominio (mecanismo del tema).
 *
 * Ejecuta el módulo REAL (inc/geo.php) con WordPress simulado: sin WordPress, sin
 * base de datos y sin red. Cubre la detección de país por host (todos los subdominios
 * de `muyu_get_countries_data()`), la normalización de host (`www.`/`WWW.`/puerto) y
 * el mapping país->decimales (fuente única `muyu_price_decimals_for_country`).
 *
 * Se corre desde la raíz del repositorio:
 *   php tests\precios-dominio.harness.php
 */

define( 'ABSPATH', __DIR__ . '/' );

if ( ! defined( 'DAY_IN_SECONDS' ) ) { define( 'DAY_IN_SECONDS', 86400 ); }
if ( ! defined( 'HOUR_IN_SECONDS' ) ) { define( 'HOUR_IN_SECONDS', 3600 ); }

$GLOBALS['mu_ok']   = 0;
$GLOBALS['mu_fail'] = 0;

function check( $label, $cond, $extra = '' ) {
	if ( $cond ) {
		$GLOBALS['mu_ok']++;
		echo "OK   {$label}\n";
	} else {
		$GLOBALS['mu_fail']++;
		echo "FAIL {$label}" . ( '' !== $extra ? "  [{$extra}]" : '' ) . "\n";
	}
}

function same( $label, $expected, $actual ) {
	check(
		$label,
		$expected === $actual,
		'esperado=' . var_export( $expected, true ) . ' obtenido=' . var_export( $actual, true )
	);
}

/* --- WordPress simulado (solo lo que geo.php toca al cargar) --------------- */
function add_action( $hook, $cb = null ) { $GLOBALS['mu_hooks'][ $hook ][] = is_string( $cb ) ? $cb : 'closure'; }
function add_filter( $hook, $cb = null ) { $GLOBALS['mu_filters'][ $hook ][] = is_string( $cb ) ? $cb : 'closure'; }
function add_shortcode( $tag, $cb = null ) { $GLOBALS['mu_shortcodes'][ $tag ] = $cb; }
function is_admin() { return false; }
function wp_parse_url( $url, $component = -1 ) { return -1 === $component ? parse_url( $url ) : parse_url( $url, $component ); }

/* Evita que geo.php cargue compat-wplingua.php al final (no aplica a este arnés). */
function muyu_wplingua_keep_language_prefix( $uri ) { return $uri; }

/* WCPBC simulado: habilita el camino real de mu_custom_price_decimals(). */
class WC_Product_Price_Based_Country {}

/* --- Stubs de WordPress para el modal por IP (MaxMind) --------------------- */
function do_action( $hook, ...$args ) {}
function apply_filters( $hook, $value ) { return $value; }
function get_transient( $key ) { return false; }
function set_transient( $key, $value, $expiration = 0 ) {}
function wp_doing_ajax() { return false; }
function wp_doing_cron() { return false; }
function is_feed() { return false; }

/* WC_Geolocation simulado: el test fija IP y pais devuelto por MaxMind. */
class WC_Geolocation {
    public static $test_ip      = '';
    public static $test_country = '';
    public static function get_ip_address() { return self::$test_ip; }
    public static function geolocate_ip( $ip ) { return [ 'country' => self::$test_country ]; }
}

/* stubs de WordPress que usa muyu_get_ip_country() */
function sanitize_text_field( $str ) { return is_string( $str ) ? trim( $str ) : $str; }
function wc_get_customer_geolocation() { return [ 'country' => WC_Geolocation::$test_country ]; }

require __DIR__ . '/../inc/geo.php';

echo "--- 1. Normalización de host ---\n";
same( 'Sin www.', 'mexico.muyunicos.com', muyu_normalize_host( 'mexico.muyunicos.com' ) );
same( 'www. en minusculas', 'mexico.muyunicos.com', muyu_normalize_host( 'www.mexico.muyunicos.com' ) );
same( 'WWW. en mayusculas', 'mexico.muyunicos.com', muyu_normalize_host( 'WWW.mexico.muyunicos.com' ) );
same( 'Www. mixto', 'muyunicos.com', muyu_normalize_host( 'Www.muyunicos.com' ) );
same( 'Puerto', 'mexico.muyunicos.com', muyu_normalize_host( 'mexico.muyunicos.com:8080' ) );
same( 'Mayusculas a minusculas', 'co.muyunicos.com', muyu_normalize_host( 'CO.MUYUNICOS.COM' ) );

echo "\n--- 2. Dominio principal (derivado de countries_data) ---\n";
same( 'Raiz', 'muyunicos.com', muyu_get_main_domain( 'muyunicos.com' ) );
same( 'Subdominio mexico', 'muyunicos.com', muyu_get_main_domain( 'mexico.muyunicos.com' ) );
same( 'Subdominio con www.', 'muyunicos.com', muyu_get_main_domain( 'www.br.muyunicos.com' ) );

echo "\n--- 3. Deteccion de pais por host (todos los subdominios reales) ---\n";
$hosts = [
	'muyunicos.com'        => 'AR',
	'www.muyunicos.com'    => 'AR',
	'WWW.MUYUNICOS.COM'    => 'AR',
	'mexico.muyunicos.com' => 'MX',
	'mexico.muyunicos.com:443' => 'MX',
	'co.muyunicos.com'     => 'CO',
	'es.muyunicos.com'     => 'ES',
	'cl.muyunicos.com'     => 'CL',
	'pe.muyunicos.com'     => 'PE',
	'br.muyunicos.com'     => 'BR',
	'ec.muyunicos.com'     => 'EC',
	'us.muyunicos.com'     => 'US',
	'cr.muyunicos.com'     => 'CR',
	'outlet.muyunicos.com' => 'AR', // subdominio desconocido -> fallback AR
];
foreach ( $hosts as $host => $expected ) {
	same( "Pais de {$host}", $expected, muyu_country_from_host( $host ) );
}

echo "\n--- 4. muyu_get_current_country_from_subdomain() usa el host actual ---\n";
$_SERVER['HTTP_HOST'] = 'br.muyunicos.com';
same( 'Host actual BR', 'BR', muyu_get_current_country_from_subdomain() );
$_SERVER['HTTP_HOST'] = 'www.muyunicos.com';
same( 'Host actual www. raiz -> AR', 'AR', muyu_get_current_country_from_subdomain() );

echo "\n--- 5. Decimales por pais (fuente unica) ---\n";
$decimals = [
	'AR' => 0, 'CL' => 0, 'CO' => 0,
	'MX' => 2, 'ES' => 2, 'PE' => 2, 'BR' => 2, 'EC' => 2, 'US' => 2, 'CR' => 2,
];
foreach ( $decimals as $code => $expected ) {
	same( "Decimales {$code}", $expected, muyu_price_decimals_for_country( $code ) );
}

echo "\n--- 6. mu_custom_price_decimals() respeta el pais del host ---\n";
$_SERVER['HTTP_HOST'] = 'muyunicos.com';
same( 'AR sin decimales', 0, mu_custom_price_decimals( 2 ) );
$_SERVER['HTTP_HOST'] = 'mexico.muyunicos.com';
same( 'MX con 2 decimales', 2, mu_custom_price_decimals( 0 ) );

echo "\n--- 7. muyu_country_url() (hreflang/canonical/feed/selector) ---\n";
same( 'BR raiz sin prefijo', 'https://br.muyunicos.com/', muyu_country_url( 'br.muyunicos.com', '/pt', '/' ) );
same( 'US raiz sin prefijo', 'https://us.muyunicos.com/', muyu_country_url( 'us.muyunicos.com', '/en', '' ) );
same( 'AR raiz sin prefijo', 'https://muyunicos.com/', muyu_country_url( 'muyunicos.com', '', '/' ) );
same( 'BR ruta interna con prefijo', 'https://br.muyunicos.com/pt/tienda/', muyu_country_url( 'br.muyunicos.com', '/pt', '/tienda/' ) );
same( 'AR ruta interna sin prefijo', 'https://muyunicos.com/tienda/', muyu_country_url( 'muyunicos.com', '', '/tienda/' ) );
same( 'Prefijo ya presente no se duplica', 'https://br.muyunicos.com/pt/tienda/', muyu_country_url( 'br.muyunicos.com', '/pt', '/pt/tienda/' ) );
same( 'Query normalizada', 'https://br.muyunicos.com/pt/tienda/?_gl=1%2Aabc', muyu_country_url( 'br.muyunicos.com', '/pt', '/tienda/?_gl=1*abc' ) );
same( 'Query preservada sin caracteres raros', 'https://br.muyunicos.com/pt/tienda/?filter_a=1&filter_b=2', muyu_country_url( 'br.muyunicos.com', '/pt', '/tienda/?filter_a=1&filter_b=2' ) );
same( 'Esquema explicito', 'http://us.muyunicos.com/en/tienda/', muyu_country_url( 'us.muyunicos.com', '/en', '/tienda/', '', 'http' ) );

echo "\n--- 8. muyu_host_to_country_map() (host completo -> pais) ---\n";
$map = muyu_host_to_country_map();
same( 'Mapa raiz', 'AR', $map['muyunicos.com'] ?? '' );
same( 'Mapa mexico', 'MX', $map['mexico.muyunicos.com'] ?? '' );
same( 'Mapa br', 'BR', $map['br.muyunicos.com'] ?? '' );
same( 'Mapa us', 'US', $map['us.muyunicos.com'] ?? '' );
same( 'Mapa cr', 'CR', $map['cr.muyunicos.com'] ?? '' );
same( 'Mapa host desconocido ausente', '', $map['outlet.muyunicos.com'] ?? '' );
same( 'Fallback host desconocido -> AR', 'AR', muyu_country_from_host( 'outlet.muyunicos.com' ) );
same( 'www. normalizado en mapa -> AR', 'AR', muyu_country_from_host( 'www.muyunicos.com' ) );

echo "\n--- 9. Pais por IP (muyu_get_ip_country, cache-safe) ---\n";
unset( $_COOKIE['muyu_stay_here'] );

// A) MaxMind resuelve un pais configurado -> lo devuelve en mayusculas.
WC_Geolocation::$test_country = 'br';
same( 'IP resuelta -> BR', 'BR', muyu_get_ip_country() );

// B) El endpoint AJAX esta registrado (wp_ajax_mu_ip_country).
check( 'Endpoint mu_ip_country registrado', isset( $GLOBALS['mu_hooks']['wp_ajax_mu_ip_country'] ) );

echo "\n== {$GLOBALS['mu_ok']} OK / {$GLOBALS['mu_fail']} FAIL ==\n";
exit( $GLOBALS['mu_fail'] > 0 ? 1 : 0 );