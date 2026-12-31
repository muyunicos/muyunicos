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
                'preview_eyebrow'                  => 'Vista previa',
                'preview_placeholder'              => 'Tu nombre',
                'paso_1'                           => 'PASO 1',
                'paso_2'                           => 'PASO 2',
                'paso_3'                           => 'PASO 3',
                'siguiente'                        => 'Siguiente',
                'paso1_titulo'                     => 'Escribí el nombre',
                'paso1_label'                      => 'Nombre y apellido',
                'paso1_ayuda'                      => 'Se imprime tal cual lo escribís, con acentos y mayúsculas.',
                'paso2_titulo'                     => 'Elegí el kit',
                'paso3_titulo'                     => 'Revisá tu kit',
                'paso3_ayuda'                      => 'Todo lo marcado va en tu kit. Destildá lo que no quieras.',
                'sin_variacion'                    => 'Primero elegí el formato Impresas.',
                'sin_etapa'                        => 'Elegí un kit para ver el detalle.',
                'sin_lineas'                       => 'Elegí al menos una etiqueta para armar tu kit.',
                'mas_opciones'                     => '¿Sumamos más etiquetas?',
                'elegir_label'                     => 'Kit a medida',
                'elegir_copy'                      => 'Elegís cada etiqueta a mano.',
                'corte_label'                      => 'Cortadas y listas para usar',
                'corte_ayuda'                      => 'Destildá si las querés cortar vos.',
                'materias_label'                   => 'Agregar materias',
                'materias_ayuda'                   => 'Una materia por línea.',
                'materias_placeholder'             => "Ej: Matemática\nLengua",
                'materias_vacio'                   => 'Escribí al menos una materia.',
                'vinilo_nota'                      => 'Más resistente al agua y a los roces. Se lava a mano con agua fría; no va en lavavajillas.',
                'listas_pegar'                     => 'Listas para usar',
                'para_cortar'                      => 'Sin cortar',
                'sugerir_materias'                 => 'Agregar materias a los cuadernos',
                'ver_ajustar'                      => 'Ver y ajustar',
                'volver'                           => 'Volver al paso a paso',
                'reiniciar'                        => 'Empezar de nuevo',
                'no_representable'                 => 'Estos cambios se editan acá. Para volver al paso a paso, empezá de nuevo.',
                'cta'                              => 'Agregar este kit al carrito',
                'total'                            => 'Total del kit',
                'promo_par'                        => '2da plancha al 50%',
                'promo_falta'                      => 'Sumá 1 plancha más y te sale al 50%.',
                'ahorro'                           => 'Ahorrás %s en este kit',
                'opciones_material_corte'          => 'Material y corte',
                'opciones_material_corte_materias' => 'Material, corte y materias',
                'opciones_corte'                   => 'Cambiar corte',
                'opciones_materias'                => 'Agregar materias',
                'opciones_material'                => 'Cambiar material',
            ],
            'etapas' => [
                'jardin' => [
                    'label'            => 'Jardín',
                    'pack_titulo'      => 'Para la mochila, los tapers y la ropa',
                    'pack_descripcion' => 'Kit de etiquetas impermeables para vasito, tapers, ropa, mochila y otros elementos personales',
                    'sugerencia'       => 'Muchas familias también agregan etiquetas para útiles y para coser.',
                    'lineas'           => [
                        'cuadernos' => [
                            'titulo'   => 'Para tapers, vasos y objetos',
                            'material' => 'vinilo',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 12, 24 ],
                            'materias' => false,
                        ],
                        'ropa_premium' => [
                            'titulo'   => 'Para ropa (planchables)',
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
                            'titulo'   => 'Etiquetas surtidas',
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
                    'label'            => 'Primaria',
                    'pack_titulo'      => 'Para cuadernos, lápices y cartuchera',
                    'pack_descripcion' => 'Kit de etiquetas para cuadernos, carpetas, lápices y otros útiles escolares.',
                    'sugerencia'       => 'Muchas familias también agregan etiquetas para la ropa y la mochila.',
                    'sugerir_materias' => true,
                    'lineas'           => [
                        'cuadernos' => [
                            'titulo'   => 'Cuadernos y carpetas',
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
                            'titulo'   => 'Etiquetas surtidas',
                            'material' => 'vinilo',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 40, 80 ],
                        ],
                        'ropa_premium' => [
                            'titulo'   => 'Ropa clara y oscura',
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
                    'label'            => 'Secundaria',
                    'pack_titulo'      => 'Para cuadernos, lapiceras y botella',
                    'pack_descripcion' => 'Kit de etiquetas para cuadernos, carpetas, lapiceras y otros útiles.',
                    'sugerencia'       => 'Muchas familias también agregan etiquetas para la ropa y los lápices.',
                    'sugerir_materias' => true,
                    'lineas'           => [
                        'cuadernos' => [
                            'titulo'   => 'Cuadernos y carpetas',
                            'material' => 'papel',
                            'activa'   => true,
                            'qty'      => 1,
                            'min'      => 1,
                            'hint'     => [ 12, 24 ],
                        ],
                        'surtidas' => [
                            'titulo'   => 'Etiquetas surtidas',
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
                            'titulo'   => 'Ropa clara y oscura',
                            'material' => null,
                            'activa'   => false,
                            'qty'      => 0,
                            'min'      => 1,
                            'hint'     => [ 0, 10 ],
                        ],
                    ],
                ],
                'elegir' => [
                    'label'            => 'Kit a medida',
                    'pack_titulo'      => 'Kit a medida',
                    'pack_descripcion' => 'Elegís cada etiqueta a mano.',
                    'sugerencia'       => '',
                    'lineas'           => [],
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
                    'uso'             => 'Cuadernos, carpetas, tapers, vasos y lonchera.',
                    'presentacion'    => 'Etiquetas de 6,5 × 3,5 cm',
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
                    'uso'             => 'Útiles, mochila, botella y cartuchera.',
                    'presentacion'    => 'Etiquetas de 4 tamaños surtidos',
                    'titulo_default'  => 'Etiquetas surtidas',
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
                    'uso'             => 'Lápices, crayones, fibras y lapiceras.',
                    'presentacion'    => 'Etiquetas de 3,5 × 3 cm',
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
                    'uso'             => 'Ropa de algodón clara u oscura.',
                    'presentacion'    => 'Etiquetas de 44 × 18 mm',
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
                    'uso'             => 'Ropa de algodón clara.',
                    'presentacion'    => 'Etiquetas de 44 × 18 mm',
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
                    'uso'             => 'Mochila, campera o cartuchera.',
                    'presentacion'    => 'Etiquetas de 48 × 19 mm',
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
        $modo = (string) get_option( 'mu_etiquetas_v2_modo', 'all' );
        return in_array( $modo, [ 'off', 'ids', 'all' ], true ) ? $modo : 'all';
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
            <div class="mu-v2-steps" id="mu-v2-steps" role="navigation" aria-label="Pasos">
                <?php foreach ( [ 1, 2, 3 ] as $n ) : ?>
                    <?php if ( $n > 1 ) : ?>
                        <span class="mu-v2-step-connector" aria-hidden="true"></span>
                    <?php endif; ?>
                    <button type="button" class="mu-v2-step-btn" data-paso="<?php echo esc_attr( $n ); ?>"<?php if ( 1 === $n ) : ?> aria-current="step"<?php endif; ?>>
                        <span class="mu-v2-step-num"><?php echo esc_html( $n ); ?></span>
                        <span class="mu-v2-step-pill"><?php echo esc_html( $textos[ 'paso_' . $n ] ?? ( 'PASO ' . $n ) ); ?></span>
                    </button>
                <?php endforeach; ?>
            </div>

            <div class="mu-v2-preview-wrap">
                <div class="mu-v2-preview" data-mu-v2-preview>
                    <span class="mu-v2-preview-eyebrow"><?php echo esc_html( $textos['preview_eyebrow'] ?? 'Vista previa' ); ?></span>
                    <span class="mu-v2-preview-name" data-mu-v2-preview-name><?php echo esc_html( $textos['preview_placeholder'] ?? 'Tu nombre' ); ?></span>
                </div>
            </div>

            <div class="mu-v2-paso mu-v2-paso-1" id="mu-v2-paso-1">
                <div class="mu-v2-acciones mu-v2-paso1-acciones" id="mu-v2-paso1-acciones">
                    <button type="button" class="mu-v2-btn-pri" id="mu-v2-paso1-next"><?php echo esc_html( $textos['siguiente'] ?? 'Siguiente' ); ?></button>
                </div>
            </div>

            <div class="mu-v2-paso mu-v2-paso-2" id="mu-v2-paso-2">
                <div class="mu-v2-aviso" id="mu-v2-aviso" role="status" hidden></div>
                <fieldset class="mu-v2-etapas-field">
                    <legend class="mu-v2-visually-hidden">Nivel</legend>
                    <h3 class="mu-v2-step-title"><?php echo esc_html( $textos['paso2_titulo'] ?? 'Elegí el kit' ); ?></h3>
                    <div class="mu-v2-etapas" id="mu-v2-etapas">
                        <?php foreach ( $etapas as $slug => $etapa ) : ?>
                            <?php if ( 'elegir' === $slug ) { continue; } ?>
                            <button type="button" class="mu-v2-etapa" data-etapa="<?php echo esc_attr( $slug ); ?>" aria-pressed="false">
                                <span class="mu-v2-etapa-titulo"><?php echo esc_html( $etapa['label'] ?? $slug ); ?></span>
                            </button>
                        <?php endforeach; ?>
                    </div>
                    <?php
                    $elegir = isset( $etapas['elegir'] ) ? $etapas['elegir'] : [];
                    $elegir_label = isset( $elegir['label'] ) ? $elegir['label'] : ( $textos['elegir_label'] ?? 'Kit a medida' );
                    ?>
                    <button type="button" class="mu-v2-etapa mu-v2-etapa--elegir" data-etapa="elegir" aria-pressed="false">
                        <span class="mu-v2-etapa-titulo"><?php echo esc_html( $elegir_label ); ?></span>
                    </button>
                </fieldset>

                <div class="mu-v2-pack-detalle" id="mu-v2-pack-detalle" aria-live="polite">
                    <p class="mu-v2-pack-detalle-vacio"><?php echo esc_html( $textos['sin_etapa'] ?? 'Elegí un kit para ver el detalle.' ); ?></p>
                </div>

                <div class="mu-v2-acciones">
                    <button type="button" class="mu-v2-btn-pri" id="mu-v2-paso2-next"><?php echo esc_html( $textos['siguiente'] ?? 'Siguiente' ); ?></button>
                </div>
            </div>

            <div class="mu-v2-body" id="mu-v2-body" hidden>
                <h3 class="mu-v2-step-title"><?php echo esc_html( $textos['paso3_titulo'] ?? 'Revisá tu kit' ); ?></h3>
                <p class="mu-v2-step-help"><?php echo esc_html( $textos['paso3_ayuda'] ?? '' ); ?></p>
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
        $base_ver = defined( 'MU_CORE_VERSION' ) ? MU_CORE_VERSION : '2.1';
        $dir = function_exists( 'get_stylesheet_directory' ) ? get_stylesheet_directory() : '';
        $js_path = $dir ? $dir . '/js/addon-etiquetas-v2.js' : '';
        $css_path = $dir ? $dir . '/css/product-builder-v2.css' : '';
        $js_ver = ( $js_path && file_exists( $js_path ) ) ? (string) filemtime( $js_path ) : $base_ver;
        $css_ver = ( $css_path && file_exists( $css_path ) ) ? (string) filemtime( $css_path ) : $base_ver;

        wp_enqueue_script( 'mu-addon-etiquetas-v2', "$uri/js/addon-etiquetas-v2.js", [ 'mu-addon-etiquetas' ], $js_ver, true );
        wp_enqueue_style( 'mu-product-builder-v2', "$uri/css/product-builder-v2.css", [ 'mu-product-builder' ], $css_ver );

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