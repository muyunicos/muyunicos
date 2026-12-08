<?php
/**
 * Resultado individual del loop de búsqueda.
 *
 * Reutiliza la tarjeta de tienda (woocommerce/content-product.php) para los
 * productos, de modo que hereda grid, badges, promos, precio y botón AJAX de
 * `css/shop.css` + `js/shop.js`. Los resultados no-producto (blog/páginas) se
 * renderizan como tarjeta simple sin precio ni carrito.
 *
 * @package GeneratePress_Child
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( 'product' === get_post_type() && function_exists( 'wc_get_template_part' ) ) {
	wc_setup_product_data( get_post() );
	wc_get_template_part( 'content', 'product' );
	wc_reset_post_data();
	return;
}
?>
<li <?php post_class( 'product mu-search-card--post' ); ?>>
	<div class="inside-article">
		<?php if ( has_post_thumbnail() ) : ?>
			<div class="post-image">
				<a href="<?php the_permalink(); ?>">
					<?php the_post_thumbnail( 'medium_large', [ 'loading' => 'lazy' ] ); ?>
				</a>
			</div>
		<?php endif; ?>

		<header class="entry-header">
			<h2 class="entry-title"><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
		</header>

		<div class="entry-summary">
			<?php the_excerpt(); ?>
		</div>
	</div>
</li>