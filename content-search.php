<?php
/**
 * Resultado individual del loop de búsqueda.
 *
 * Tarjeta nativa de tienda (mismas clases que woocommerce/content-product.php)
 * para heredar grid, badges, promos, precio y botón AJAX de `css/shop.css` +
 * `js/shop.js`. Se renderiza el markup inline (sin incluir la plantilla de Woo
 * ni wc_setup_product_data()/wc_reset_post_data(), que corrompen el loop y
 * provocan un error fatal en la segunda iteración). Los resultados no-producto
 * (blog/páginas) se muestran como tarjeta simple sin precio ni carrito.
 *
 * @package GeneratePress_Child
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

global $product;

if ( 'product' === get_post_type() && function_exists( 'wc_get_product' ) ) {
	$product = wc_get_product( get_the_ID() );

	if ( $product && $product->is_visible() ) {
		?>
		<li <?php wc_product_class( 'product', $product ); ?>>
			<a href="<?php the_permalink(); ?>" class="woocommerce-LoopProduct-link woocommerce-loop-product__link">
				<?php echo $product->get_image( 'woocommerce_thumbnail', [ // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- markup de Woo.
					'class'   => 'attachment-woocommerce_thumbnail size-woocommerce_thumbnail',
					'loading' => 'lazy',
				] ); ?>
				<h2 class="woocommerce-loop-product__title"><?php the_title(); ?></h2>
				<span class="price"><?php echo $product->get_price_html(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- markup de Woo. ?></span>
			</a>
			<?php
			$mu_add_link  = add_query_arg( 'add-to-cart', $product->get_id(), get_permalink() );
			$mu_add_class = 'button product_type_simple add_to_cart_button ajax_add_to_cart';
			if ( ! $product->is_purchasable() || ! $product->is_in_stock() ) {
				$mu_add_class .= ' disabled';
			}
			$mu_button = sprintf(
				'<a href="%1$s" data-quantity="1" class="%2$s" data-product_id="%3$d" rel="nofollow">%4$s</a>',
				esc_url( $mu_add_link ),
				esc_attr( $mu_add_class ),
				(int) $product->get_id(),
				esc_html__( 'Añadir al carrito', 'woocommerce' )
			);
			echo apply_filters( 'woocommerce_loop_add_to_cart_link', $mu_button, $product ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- filtro de Woo.
			?>
		</li>
		<?php
		return;
	}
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