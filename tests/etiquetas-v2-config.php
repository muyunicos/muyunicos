<?php
/**
 * Harness CLI: imprime mu_etiquetas_v2_get_config() en JSON con stubs mínimos de WP.
 *
 * Uso: php tests/etiquetas-v2-config.php
 */

error_reporting( E_ALL & ~E_DEPRECATED & ~E_NOTICE );

if ( ! defined( 'ABSPATH' ) ) {
    define( 'ABSPATH', __DIR__ . '/' );
}

if ( ! function_exists( 'mu_core_is_active' ) ) {
    function mu_core_is_active() {
        return true;
    }
}
if ( ! function_exists( 'add_action' ) ) {
    function add_action( $hook, $callback = null, $priority = 10, $accepted_args = 1 ) {
        return true;
    }
}
if ( ! function_exists( 'add_filter' ) ) {
    function add_filter( $hook, $callback = null, $priority = 10, $accepted_args = 1 ) {
        return true;
    }
}
if ( ! function_exists( 'apply_filters' ) ) {
    function apply_filters( $hook, $value ) {
        return $value;
    }
}
if ( ! function_exists( 'get_option' ) ) {
    function get_option( $name, $default = false ) {
        return $default;
    }
}
if ( ! function_exists( 'has_action' ) ) {
    function has_action( $hook ) {
        return false;
    }
}
if ( ! function_exists( 'do_action' ) ) {
    function do_action( $hook ) {
        return true;
    }
}
if ( ! function_exists( 'taxonomy_exists' ) ) {
    function taxonomy_exists( $taxonomy ) {
        return false;
    }
}

require_once __DIR__ . '/../inc/addon-etiquetas-v2.php';

echo json_encode( mu_etiquetas_v2_get_config(), JSON_UNESCAPED_UNICODE );