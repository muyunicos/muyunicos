<?php
/**
 * Muy Únicos — Performance Monitoring
 *
 * Widget de admin con estadísticas reales (bot-404 y rebuild de índices)
 * y helpers mínimos de compatibilidad para la instrumentación dormida.
 *
 * @package GeneratePress_Child
 * @since 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) exit;

// ============================================
// PERFORMANCE LOGGING CONFIGURATION
// ============================================

if ( ! function_exists( 'mu_perf_is_enabled' ) ) {
    /**
     * Verifica si el monitoreo de rendimiento está habilitado
     *
     * @return bool True si el monitoreo está habilitado
     */
    function mu_perf_is_enabled() {
        return false;
    }
}

if ( ! function_exists( 'mu_perf_log' ) ) {
    /**
     * Escribe mensaje de performance en debug log
     *
     * @param string $message Mensaje a loggear
     * @param array $context Datos adicionales del contexto
     */
    function mu_perf_log( $message, $context = [] ) {
        if ( ! mu_perf_is_enabled() ) {
            return;
        }

        $timestamp = current_time( 'mysql' );
        $context_str = ! empty( $context ) ? ' ' . json_encode( $context ) : '';

        error_log( "[MU-PERF] {$timestamp} - {$message}{$context_str}" );
    }
}

// ============================================
// ADMIN DASHBOARD WIDGET
// ============================================

if ( ! function_exists( 'mu_perf_dashboard_widget' ) ) {
    /**
     * Agrega widget de performance al dashboard de admin
     */
    function mu_perf_dashboard_widget() {
        if ( ! current_user_can( 'manage_options' ) ) {
            return;
        }

        wp_add_dashboard_widget(
            'mu_performance_widget',
            'Muy Únicos - Performance Monitor',
            'mu_perf_render_dashboard_widget'
        );
    }
    add_action( 'wp_dashboard_setup', 'mu_perf_dashboard_widget' );
}

if ( ! function_exists( 'mu_bot404_get_stats' ) ) {
    /**
     * Lee los contadores de bot-404 fast-exit desde el archivo plano.
     *
     * Los contadores los escribe mu_bot404_record_hit() (inc/compat-litespeed.php)
     * en wp-content/uploads/mu-logs/bot404-stats.json — cero consultas SQL.
     * [Fix object-cache] Se migró de Memcached a archivo plano porque el
     * object cache de LiteSpeed persiste en shutdown, que el exit del
     * fast-exit salta (los contadores se reseteaban en cada petición).
     *
     * @return array{daily:int,total:int}
     */
    function mu_bot404_get_stats(): array {
        if ( ! function_exists( 'mu_bot404_stats_file' ) ) {
            return [ 'daily' => 0, 'total' => 0 ];
        }

        $file = mu_bot404_stats_file();
        if ( ! is_readable( $file ) ) {
            return [ 'daily' => 0, 'total' => 0 ];
        }

        $decoded = json_decode( (string) file_get_contents( $file ), true );
        if ( ! is_array( $decoded ) ) {
            return [ 'daily' => 0, 'total' => 0 ];
        }

        // Reset del contador diario si el archivo quedó de un día anterior.
        $today = gmdate( 'Ymd' );
        $daily = ( isset( $decoded['day'] ) && (string) $decoded['day'] === $today )
            ? (int) $decoded['daily']
            : 0;

        return [
            'daily' => $daily,
            'total' => (int) ( $decoded['total'] ?? 0 ),
        ];
    }
}

if ( ! function_exists( 'mu_perf_render_dashboard_widget' ) ) {
    /**
     * Renderiza el contenido del widget de performance
     */
    function mu_perf_render_dashboard_widget() {
        // Estadísticas de bot-404 fast-exit (anti-bots)
        $bot404 = function_exists( 'mu_bot404_get_stats' )
            ? mu_bot404_get_stats()
            : [ 'daily' => 0, 'total' => 0 ];

        // Estadísticas de rebuilds de índices
        $last_rebuild_schedule = get_option( 'muyu_digital_last_rebuild_schedule', 0 );
        $last_rebuild_time = $last_rebuild_schedule > 0 ? human_time_diff( $last_rebuild_schedule, current_time( 'timestamp' ) ) . ' ago' : 'Never';
        $cooldown_remaining = 0;
        if ( $last_rebuild_schedule > 0 ) {
            $cooldown_remaining = max( 0, HOUR_IN_SECONDS - ( current_time( 'timestamp' ) - $last_rebuild_schedule ) );
        }

        ?>
        <div class="mu-perf-widget">
            <h3>Digital Index Rebuild Stats</h3>
            <table class="wp-list-table widefat fixed striped">
                <tbody>
                    <tr>
                        <td><strong>Last Rebuild Schedule:</strong></td>
                        <td><?php echo esc_html( $last_rebuild_time ); ?></td>
                    </tr>
                    <tr>
                        <td><strong>Cooldown Remaining:</strong></td>
                        <td><?php echo $cooldown_remaining > 0 ? round( $cooldown_remaining / 60, 1 ) . ' min' : 'Ready'; ?></td>
                    </tr>
                    <tr>
                        <td><strong>Rebuild Cooldown:</strong></td>
                        <td>1 hour</td>
                    </tr>
                </tbody>
            </table>

            <h3>Bot 404 Fast-Exit (Anti-Bots)</h3>
            <table class="wp-list-table widefat fixed striped">
                <tbody>
                    <tr>
                        <td><strong>Bloqueados hoy:</strong></td>
                        <td><?php echo number_format( $bot404['daily'] ); ?></td>
                    </tr>
                    <tr>
                        <td><strong>Total acumulado:</strong></td>
                        <td><?php echo number_format( $bot404['total'] ); ?></td>
                    </tr>
                </tbody>
            </table>
            <p class="description">
                <em>Peticiones 404 de bots servidas con HTML mínimo sin tocar MySQL.
                Verificar con: curl -sI -A "GPTBot" https://us.muyunicos.com/pt/outlet</em>
            </p>

            <h3>System Info</h3>
            <table class="wp-list-table widefat fixed striped">
                <tbody>
                    <tr>
                        <td><strong>PHP Version:</strong></td>
                        <td><?php echo PHP_VERSION; ?></td>
                    </tr>
                    <tr>
                        <td><strong>Memory Limit:</strong></td>
                        <td><?php echo ini_get( 'memory_limit' ); ?></td>
                    </tr>
                    <tr>
                        <td><strong>Current Memory:</strong></td>
                        <td><?php echo size_format( memory_get_usage( true ) ); ?></td>
                    </tr>
                    <tr>
                        <td><strong>Peak Memory:</strong></td>
                        <td><?php echo size_format( memory_get_peak_usage( true ) ); ?></td>
                    </tr>
                </tbody>
            </table>
        </div>
        <style>
            .mu-perf-widget h3 {
                margin-top: 15px;
                margin-bottom: 10px;
            }
            .mu-perf-widget table {
                margin-bottom: 15px;
            }
        </style>
        <?php
    }
}