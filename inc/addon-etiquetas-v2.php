<?php
/**
 * Productos Personalizados — Addon Etiquetas v2 (capa guiada)
 *
 * UI por etapa (Jardín / Primaria / Secundaria) sobre la v1 de addon-etiquetas.
 * - Flag: option mu_etiquetas_v2_modo (off|ids|all) + mu_etiquetas_v2_ids + filtro
 * - Render del panel en woocommerce_before_add_to_cart_button (p12)
 * - Enqueue condicional del JS/CSS y localización de MU_V2_Config
 * - Reubicación del campo nombre (p15 -> p5) cuando v2 está activa en la ficha
 * - Purga de caché LiteSpeed al cambiar el flag
 *
 * No modifica addon-etiquetas.php, addon-etiquetas.js, products-core.php ni addon-nombre.php.
 * La v1 sigue siendo motor, precios, MU.state, carrito y pedido.
 *
 * @package MuyUnicos
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

if ( ! function_exists( 'mu_core_is_active' ) || ! mu_core_is_active() ) {
    return;
}

// ============================================================================
// 1. CONFIGURACIÓN v2 (etapas y líneas)
// ============================================================================

if ( ! function_exists( 'mu_etiquetas_v2_get_config' ) ) {
    function mu_etiquetas_v2_get_config() {
        $config = [
            'textos' => [
                'preview_placeholder'  => 'Tu nombre',
                'preview_eyebrow'      => 'Tu etiqueta',
                'preview_nota'         => 'Este nombre va en todas las etiquetas del pedido. Si necesitás para otro hijo, agregá otro kit con su nombre.',
                'sin_variacion'        => 'Elegí el formato (Impresas) para armar tu kit.',
                'sin_etapa'            => 'Elegí una etapa para armar tu kit.',
                'mas_opciones'         => 'Sumar más etiquetas',
                'opciones'             => 'Opciones',
                'corte_label'          => 'Ya cortadas y listas para pegar',
                'corte_ayuda'          => 'Si lo destildás, se entrega la plancha para cortar en casa.',
                'materias_label'       => 'Imprimir materias',
                'materias_ayuda'       => 'Escribí una materia por línea.',
                'materias_vacio'       => 'Escribí al menos una materia para incluir este extra.',
                'vinilo_nota'          => 'Vinilo Filmilo resistente a agua fría, roces y lavados. No lo uses con lavavajillas ni agua caliente.',
                'listas_pegar'         => 'Listas para pegar',
                'para_cortar'          => 'Para cortar en casa',
                'ver_ajustar'          => 'Ver y ajustar',
                'volver'               => 'Volver al asistente',
                'reiniciar'            => 'Reiniciar kit y volver al asistente',
                'no_representable'     => 'Este ajuste no se puede editar desde el asistente (Super Pack o cantidades personalizadas). Podés reiniciar el kit para volver.',
                'cta'                  => 'Agregar este kit al carrito',
                'total'                => 'Total del kit',
                'promo_par'            => '2da plancha al 50%',
                'promo_falta'          => 'Con 1 plancha más pagás la segunda al 50%',
                'ahorro'               => 'Ahorrás %s con la promo 2x1.5',
            ],
            'etapas' => [
                'jardin' => [
                    'label'      => 'Jardín',
                    'card_copy'  => 'mochila, vasitos, lonchera, ropa',
                    'sugerencia' => 'La mayoría de las familias de jardín también etiqueta la mochila y los útiles.',
                    'lineas'     => [
                        'cuadernos' => [
                            'titulo'   => 'Tapers, vasos y lonchera',
                            'material' => 'vinilo',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 12, 24 ],
                        ],
                        'ropa_premium' => [
                            'titulo'   => 'Ropa clara y oscura',
                            'material' => null,
                            'activa'   => true,
                            'qty'      => 2,
                            'min'      => 2,
                            'hint'     => [ 10, 25 ],
                        ],
                        'lapices' => [
                            'titulo'   => 'Lápices y crayones',
                            'material' => 'papel',
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 30 ],
                        ],
                        'surtidas' => [
                            'titulo'   => 'Surtidas para útiles y mochila',
                            'material' => 'papel',
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 40 ],
                        ],
                        'tela' => [
                            'titulo'   => 'Mochila y campera',
                            'material' => null,
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 5 ],
                        ],
                        'ropa_clara' => [
                            'titulo'   => 'Ropa clara',
                            'material' => null,
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 10 ],
                        ],
                    ],
                ],
                'primaria' => [
                    'label'      => 'Primaria',
                    'card_copy'  => 'cuadernos, lápices, cartuchera',
                    'sugerencia' => 'La mayoría de las familias de primaria también etiqueta la ropa y la mochila.',
                    'sugerir_materias' => true,
                    'lineas'     => [
                        'cuadernos' => [
                            'titulo'   => 'Cuadernos y carpetas (materias opt.)',
                            'material' => 'papel',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 6, 12 ],
                        ],
                        'lapices' => [
                            'titulo'   => 'Lápices, crayones y fibras',
                            'material' => 'papel',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 30, 60 ],
                        ],
                        'surtidas' => [
                            'titulo'   => 'Surtidas para útiles y botella',
                            'material' => 'vinilo',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 40, 80 ],
                        ],
                        'ropa_premium' => [
                            'titulo'   => 'Ropa',
                            'material' => null,
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 20 ],
                        ],
                        'tela' => [
                            'titulo'   => 'Mochila y campera',
                            'material' => null,
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 5 ],
                        ],
                    ],
                ],
                'secundaria' => [
                    'label'      => 'Secundaria',
                    'card_copy'  => 'cuadernos, lapiceras, botella',
                    'sugerencia' => 'La mayoría de las familias de secundaria también etiqueta la ropa y los lápices.',
                    'sugerir_materias' => true,
                    'lineas'     => [
                        'cuadernos' => [
                            'titulo'   => 'Cuadernos y carpetas (materias opt.)',
                            'material' => 'papel',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 12, 24 ],
                        ],
                        'surtidas' => [
                            'titulo'   => 'Surtidas para lápices, lapiceras y botella',
                            'material' => 'vinilo',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 40, 80 ],
                        ],
                        'lapices' => [
                            'titulo'   => 'Lápices, crayones y fibras',
                            'material' => 'papel',
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 30 ],
                        ],
                        'ropa_premium' => [
                            'titulo'   => 'Ropa',
                            'material' => null,
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 10 ],
                        ],
                    ],
                ],
                'elegir' => [
                    'label'      => 'Elegir yo',
                    'card_copy'  => 'Armá tu kit a medida con todas las opciones',
                    'sugerencia' => '',
                    'lineas'     => [],
                ],
            ],
            'lineas' => [
                'cuadernos' => [
                    'item'            => 'plancha_cuadernos',
                    'unidades'        => 12,
                    'materiales'      => [ 'papel' => [], 'vinilo' => [ 'vinilo' ] ],
                    'material_default' => 'papel',
                    'corte'           => true,
                    'corte_default'   => true,
                    'materias'        => true,
                    'medida'          => '6,5 × 3,5 cm',
                    'uso'             => 'Cuadernos, carpetas, tapers, vasos, lonchera',
                    'presentacion'    => 'Etiquetas 6,5 × 3,5 cm con espacio para datos',
                    'titulo_default'  => 'Cuadernos y carpetas',
                    'saving_label'    => 'etiquetas de cuadernos',
                ],
                'surtidas' => [
                    'item'            => 'plancha_surtidas',
                    'unidades'        => 40,
                    'materiales'      => [ 'papel' => [], 'vinilo' => [ 'vinilo' ] ],
                    'material_default' => 'papel',
                    'corte'           => true,
                    'corte_default'   => true,
                    'materias'        => false,
                    'medida'          => 'Medidas surtidas',
                    'uso'             => 'Útiles, mochila, botella, cartuchera',
                    'presentacion'    => '40u mix: 5 de 5×3, 14 de 5×2, 9 de 5×1, 12 mini de 5×0,4',
                    'titulo_default'  => 'Surtidas para útiles',
                    'saving_label'    => 'etiquetas surtidas',
                ],
                'lapices' => [
                    'item'            => 'plancha_lapices',
                    'unidades'        => 30,
                    'mitades'         => 2,
                    'materiales'      => [ 'papel' => [] ],
                    'material_default' => 'papel',
                    'corte'           => true,
                    'corte_default'   => true,
                    'materias'        => false,
                    'medida'          => '3,5 × 3 cm',
                    'uso'             => 'Lápices, crayones, fibras, lapiceras',
                    'presentacion'    => '30 u. de 3,5 × 3 cm; nombre doble para ambas caras',
                    'titulo_default'  => 'Lápices y crayones',
                    'saving_label'    => 'etiquetas para lápices',
                ],
                'ropa_premium' => [
                    'item'            => 'plancha_ropa_oscura',
                    'unidades'        => 5,
                    'materiales'      => [],
                    'material_fijo'   => 'Transfer premium',
                    'corte'           => false,
                    'corte_default'   => false,
                    'materias'        => false,
                    'medida'          => '44 × 18 mm',
                    'uso'             => 'Ropa de algodón clara u oscura',
                    'presentacion'    => '5u 44 × 18 mm, base blanca, algodón claro u oscuro, más resistente',
                    'titulo_default'  => 'Ropa clara y oscura',
                    'saving_label'    => 'etiquetas de ropa',
                ],
                'ropa_clara' => [
                    'item'            => 'plancha_ropa_clara',
                    'unidades'        => 5,
                    'materiales'      => [],
                    'material_fijo'   => 'Transfer clara',
                    'corte'           => false,
                    'corte_default'   => false,
                    'materias'        => false,
                    'medida'          => '44 × 18 mm',
                    'uso'             => 'Ropa de algodón clara',
                    'presentacion'    => '5u 44 × 18 mm, base transparente, algodón claro',
                    'titulo_default'  => 'Ropa clara',
                    'saving_label'    => 'etiquetas de ropa',
                ],
                'tela' => [
                    'item'            => 'plancha_tela_sintetica',
                    'unidades'        => 5,
                    'materiales'      => [],
                    'material_fijo'   => 'Tela sintética',
                    'corte'           => false,
                    'corte_default'   => false,
                    'materias'        => false,
                    'medida'          => '48 × 19 mm',
                    'uso'             => 'Mochila, campera, cartuchera',
                    'presentacion'    => '5u 48 × 19 mm, mochila/campera/cartuchera, coser o pegar',
                    'titulo_default'  => 'Mochila y campera',
                    'saving_label'    => 'etiquetas de tela',
                ],
            ],
        ];

        return apply_filters( 'mu_etiquetas_v2_config', $config );
    }
}

// ============================================================================
// 2. FLAG Y GUARDS
// ============================================================================

if ( ! function_exists( 'mu_etiquetas_v2_modo' ) ) {
    function mu_etiquetas_v2_modo() {
        $modo = (string) get_option( 'mu_etiquetas_v2_modo', 'off' );
        return in_array( $modo, [ 'off', 'ids', 'all' ], true ) ? $modo : 'off';
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_normalizar_ids' ) ) {
    function mu_etiquetas_v2_normalizar_ids( $valor ) {
        if ( is_string( $valor ) ) {
            $valor = explode( ',', $valor );
        }
        if ( ! is_array( $valor ) ) {
            return [];
        }
        return array_values( array_unique( array_filter( array_map( 'absint', $valor ) ) ) );
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_ids' ) ) {
    function mu_etiquetas_v2_ids() {
        return mu_etiquetas_v2_normalizar_ids( get_option( 'mu_etiquetas_v2_ids', [] ) );
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_activa' ) ) {
    function mu_etiquetas_v2_activa( $product_id ) {
        $product_id = (int) $product_id;
        if ( $product_id <= 0 ) {
            return false;
        }

        $product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
        if ( ! is_a( $product, 'WC_Product' ) ) {
            return false;
        }

        if ( ! taxonomy_exists( 'product_cat' ) || ! has_term( [ 19, 18 ], 'product_cat', $product_id ) ) {
            return false;
        }

        if ( function_exists( 'muyu_is_restricted_user' ) && muyu_is_restricted_user() ) {
            return false;
        }

        $modo   = mu_etiquetas_v2_modo();
        $activo = false;
        if ( 'all' === $modo ) {
            $activo = true;
        } elseif ( 'ids' === $modo ) {
            $activo = in_array( $product_id, mu_etiquetas_v2_ids(), true );
        }

        return (bool) apply_filters( 'mu_etiquetas_v2_activo', $activo, $product_id, $product );
    }
}

// ============================================================================
// 3. PURGA DE CACHÉ AL CAMBIAR EL FLAG (patrón LiteSpeed de hero-banners)
// ============================================================================

if ( ! function_exists( 'mu_etiquetas_v2_purge_para_ids' ) ) {
    function mu_etiquetas_v2_purge_para_ids( $ids, $force_all = false ) {
        if ( ! function_exists( 'do_action' ) ) {
            return;
        }

        if ( $force_all ) {
            do_action( 'litespeed_purge_all' );
            return;
        }

        $por_url = function_exists( 'has_action' ) && has_action( 'litespeed_purge_url' );
        if ( ! $por_url ) {
            do_action( 'litespeed_purge_all' );
            return;
        }

        $ids = mu_etiquetas_v2_normalizar_ids( $ids );
        foreach ( $ids as $id ) {
            $url = function_exists( 'get_permalink' ) ? get_permalink( $id ) : '';
            if ( $url ) {
                do_action( 'litespeed_purge_url', $url );
            }
        }
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_on_modo_change' ) ) {
    function mu_etiquetas_v2_on_modo_change( $old_value, $value ) {
        $modo_old = in_array( $old_value, [ 'off', 'ids', 'all' ], true ) ? $old_value : 'off';
        $modo_new = in_array( $value, [ 'off', 'ids', 'all' ], true ) ? $value : 'off';

        if ( 'all' === $modo_old || 'all' === $modo_new ) {
            mu_etiquetas_v2_purge_para_ids( [], true );
            return;
        }

        mu_etiquetas_v2_purge_para_ids( mu_etiquetas_v2_ids(), false );
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_on_ids_change' ) ) {
    function mu_etiquetas_v2_on_ids_change( $old_value, $value ) {
        if ( 'all' === mu_etiquetas_v2_modo() ) {
            mu_etiquetas_v2_purge_para_ids( [], true );
            return;
        }

        $old = mu_etiquetas_v2_normalizar_ids( $old_value );
        $new = mu_etiquetas_v2_normalizar_ids( $value );
        mu_etiquetas_v2_purge_para_ids( array_merge( $old, $new ), false );
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_on_modo_change_add' ) ) {
    function mu_etiquetas_v2_on_modo_change_add( $option, $value ) {
        mu_etiquetas_v2_on_modo_change( 'off', $value );
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_on_ids_change_add' ) ) {
    function mu_etiquetas_v2_on_ids_change_add( $option, $value ) {
        mu_etiquetas_v2_on_ids_change( [], mu_etiquetas_v2_normalizar_ids( $value ) );
    }
}

if ( ! function_exists( 'mu_etiquetas_v2_on_option_delete' ) ) {
    function mu_etiquetas_v2_on_option_delete() {
        mu_etiquetas_v2_purge_para_ids( [], true );
    }
}

add_action( 'update_option_mu_etiquetas_v2_modo', 'mu_etiquetas_v2_on_modo_change', 10, 2 );
add_action( 'add_option_mu_etiquetas_v2_modo', 'mu_etiquetas_v2_on_modo_change_add', 10, 2 );
add_action( 'update_option_mu_etiquetas_v2_ids', 'mu_etiquetas_v2_on_ids_change', 10, 2 );
add_action( 'add_option_mu_etiquetas_v2_ids', 'mu_etiquetas_v2_on_ids_change_add', 10, 2 );
add_action( 'delete_option_mu_etiquetas_v2_modo', 'mu_etiquetas_v2_on_option_delete' );
add_action( 'delete_option_mu_etiquetas_v2_ids', 'mu_etiquetas_v2_on_option_delete' );

// ============================================================================
// 4. RENDER DEL PANEL (prioridad 12)
// ============================================================================

if ( ! function_exists( 'mu_etiquetas_v2_render_panel' ) ) {
    add_action( 'woocommerce_before_add_to_cart_button', 'mu_etiquetas_v2_render_panel', 12 );
    function mu_etiquetas_v2_render_panel() {
        global $product;
        if ( ! is_a( $product, 'WC_Product' ) ) {
            $product = function_exists( 'wc_get_product' ) ? wc_get_product( get_the_ID() ) : null;
        }
        if ( ! is_a( $product, 'WC_Product' ) ) {
            return;
        }
        if ( ! mu_etiquetas_v2_activa( $product->get_id() ) ) {
            return;
        }

        $config = mu_etiquetas_v2_get_config();
        $textos = isset( $config['textos'] ) ? $config['textos'] : [];
        $etapas = isset( $config['etapas'] ) ? $config['etapas'] : [];
        ?>
        <div id="mu-v2-panel" class="mu-v2" data-mu-v2>
            <div class="mu-v2-preview" data-mu-v2-preview>
                <span class="mu-v2-preview-eyebrow"><?php echo esc_html( $textos['preview_eyebrow'] ?? 'Tu etiqueta' ); ?></span>
                <span class="mu-v2-preview-name" data-mu-v2-preview-name><?php echo esc_html( $textos['preview_placeholder'] ?? 'Tu nombre' ); ?></span>
            </div>
            <p class="mu-v2-nota"><?php echo esc_html( $textos['preview_nota'] ?? '' ); ?></p>

            <div class="mu-v2-aviso" id="mu-v2-aviso" role="status" hidden></div>

            <fieldset class="mu-v2-etapas-field">
                <legend class="mu-v2-legend">¿Para qué etapa es?</legend>
                <div class="mu-v2-etapas" id="mu-v2-etapas">
                    <?php foreach ( $etapas as $slug => $etapa ) : ?>
                        <button type="button" class="mu-v2-etapa" data-etapa="<?php echo esc_attr( $slug ); ?>" aria-pressed="false">
                            <span class="mu-v2-etapa-titulo"><?php echo esc_html( $etapa['label'] ?? $slug ); ?></span>
                            <span class="mu-v2-etapa-copy"><?php echo esc_html( $etapa['card_copy'] ?? '' ); ?></span>
                        </button>
                    <?php endforeach; ?>
                </div>
            </fieldset>

            <div class="mu-v2-body" id="mu-v2-body" hidden>
                <div class="mu-v2-checks" id="mu-v2-checks"></div>
                <div class="mu-v2-mas" id="mu-v2-mas" hidden></div>

                <div class="mu-v2-total" id="mu-v2-total" aria-live="polite" aria-atomic="true" hidden>
                    <div class="mu-v2-total-row">
                        <span class="mu-v2-total-label"><?php echo esc_html( $textos['total'] ?? 'Total del kit' ); ?></span>
                        <strong class="mu-v2-total-price" id="mu-v2-total-price">$0</strong>
                    </div>
                    <div class="mu-v2-ahorro" id="mu-v2-ahorro"></div>
                </div>

                <div class="mu-v2-acciones">
                    <button type="button" class="mu-v2-btn-sec" id="mu-v2-ver"><?php echo esc_html( $textos['ver_ajustar'] ?? 'Ver y ajustar' ); ?></button>
                </div>
            </div>
        </div>
        <?php
    }
}

// ============================================================================
// 5. ENQUEUE CONDICIONAL
// ============================================================================

if ( ! function_exists( 'mu_etiquetas_v2_enqueue' ) ) {
    add_action( 'wp_enqueue_scripts', 'mu_etiquetas_v2_enqueue', 30 );
    function mu_etiquetas_v2_enqueue() {
        if ( ! function_exists( 'is_product' ) || ! is_product() ) {
            return;
        }

        $product_id = get_queried_object_id();
        if ( ! mu_etiquetas_v2_activa( $product_id ) ) {
            return;
        }

        $uri = get_stylesheet_directory_uri();
        $ver = defined( 'MU_CORE_VERSION' ) ? MU_CORE_VERSION : '2.1';

        wp_enqueue_script( 'mu-addon-etiquetas-v2', "$uri/js/addon-etiquetas-v2.js", [ 'mu-addon-etiquetas' ], $ver, true );
        wp_enqueue_style( 'mu-product-builder-v2', "$uri/css/product-builder-v2.css", [ 'mu-product-builder' ], $ver );

        if ( wp_script_is( 'mu-addon-etiquetas-v2', 'enqueued' ) ) {
            wp_localize_script( 'mu-addon-etiquetas-v2', 'MU_V2_Config', mu_etiquetas_v2_get_config() );
        }
    }
}

// ============================================================================
// 6. REUBICAR EL CAMPO NOMBRE (p15 -> p5) EN FICHAS CON v2 ACTIVA
// ============================================================================

if ( ! function_exists( 'mu_etiquetas_v2_mover_nombre' ) ) {
    add_action( 'wp', 'mu_etiquetas_v2_mover_nombre' );
    function mu_etiquetas_v2_mover_nombre() {
        if ( ! function_exists( 'is_product' ) || ! is_product() ) {
            return;
        }
        if ( ! mu_etiquetas_v2_activa( get_queried_object_id() ) ) {
            return;
        }
        if ( ! function_exists( 'mu_nombre_agregar_campo' ) ) {
            return;
        }

        remove_action( 'woocommerce_before_add_to_cart_button', 'mu_nombre_agregar_campo', 15 );
        add_action( 'woocommerce_before_add_to_cart_button', 'mu_nombre_agregar_campo', 5 );
    }
}