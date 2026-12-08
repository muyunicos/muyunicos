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
						<?php woocommerce_pagination(); ?>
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