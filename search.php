<?php
/**
 * Plantilla de resultados de búsqueda.
 *
 * Envuelve el loop en un contenedor `.woocommerce` con `ul.products` y
 * paginación WooCommerce para reutilizar `css/shop.css` (grid/tarjetas) y
 * `js/shop.js` (infinite scroll) sin modificar su lógica.
 *
 * @package GeneratePress_Child
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header(); ?>

	<div <?php generate_do_attr( 'content' ); ?>>
		<main <?php generate_do_attr( 'main' ); ?>>
			<?php
			do_action( 'generate_before_main_content' );

			if ( generate_has_default_loop() ) {
				if ( have_posts() ) :
					do_action( 'generate_before_loop', 'search' );
					?>
					<div class="woocommerce mu-search-results">
						<ul class="products">
							<?php
							while ( have_posts() ) :
								the_post();
								generate_do_template_part( 'search' );
							endwhile;
							?>
						</ul>
						<?php
						// Paginación manual: woocommerce_pagination() no imprime
						// fuera de is_woocommerce(). Se emite el mismo contrato
						// (.woocommerce-pagination a.next/a.prev) que consume shop.js.
						global $wp_query;
						$mu_search_i18n = function_exists( 'mu_search_i18n' ) ? mu_search_i18n() : [
							'prev'       => '← Anterior',
							'next'       => 'Siguiente →',
							'pagination' => 'Paginación de resultados',
						];
						$mu_links = paginate_links(
							[
								'base'      => str_replace( 999999999, '%#%', esc_url( get_pagenum_link( 999999999 ) ) ),
								'format'    => '',
								'current'   => max( 1, (int) get_query_var( 'paged' ) ),
								'total'     => (int) $wp_query->max_num_pages,
								'prev_text' => $mu_search_i18n['prev'],
								'next_text' => $mu_search_i18n['next'],
								'type'      => 'list',
								'end_size'  => 3,
								'mid_size'  => 3,
							]
						);
						if ( $mu_links ) {
							echo '<nav class="woocommerce-pagination" aria-label="' . esc_attr( $mu_search_i18n['pagination'] ) . '">' . $mu_links . '</nav>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- paginate_links escapado.
						}
						?>
					</div>
					<?php
					do_action( 'generate_after_loop', 'search' );

				else :
					generate_do_template_part( 'none' );

				endif;
			}

			do_action( 'generate_after_main_content' );
			?>
		</main>
	</div>

	<?php
	do_action( 'generate_after_primary_content_area' );

	generate_construct_sidebars();

	get_footer();
