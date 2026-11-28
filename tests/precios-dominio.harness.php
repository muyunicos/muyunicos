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

/* Evita que geo.php cargue compat-wplingua.php al final (no aplica a este arnés). */
function muyu_wplingua_keep_language_prefix( $uri ) { return $uri; }

/* WCPBC simulado: habilita el camino real de mu_custom_price_decimals(). */
class WC_Product_Price_Based_Country {}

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

echo "\n== {$GLOBALS['mu_ok']} OK / {$GLOBALS['mu_fail']} FAIL ==\n";
exit( $GLOBALS['mu_fail'] > 0 ? 1 : 0 );