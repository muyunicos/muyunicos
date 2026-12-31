/**
 * Puerta de la capa guiada v2 de etiquetas (Node, sin DOM).
 *
 * Verifica:
 *   - mapeo de cada línea v2 -> snapshot v1 (ítems/extras)
 *   - unidades visibles y textos (planchas x unidades, lápices = 60 mitades)
 *   - paridad de total/ahorro contra la fórmula de v1 (presets y cantidades)
 *   - materias: vacío no cobra ni envía extra activo
 *   - JSON de submit con raw_data.source='v2' y preset
 *   - preview máximo 25 y escape HTML
 *   - reverso MU.state -> líneas (representable / Super Pack / Elegir Cant.)
 *   - reglas de archivos (scoping CSS, guards PHP, sin innerHTML, módulo cargado)
 *
 * Uso: node tests/etiquetas-v2.test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const lee = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

const api = require(path.join(RAIZ, 'js/addon-etiquetas-v2.js'));
const js = lee('js/addon-etiquetas-v2.js');
const css = lee('css/product-builder-v2.css');
const php = lee('inc/addon-etiquetas-v2.php');
const func = lee('functions.php');

const jsSinCom = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const cssSinCom = css.replace(/\/\*[\s\S]*?\*\//g, '');
const phpSinCom = php.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let hechos = 0;
let fallos = 0;

function check(nombre, cond, detalle) {
    hechos++;
    if (cond) {
        console.log('  OK   ' + nombre);
    } else {
        fallos++;
        console.log('  FALLA ' + nombre + (detalle ? ' -> ' + detalle : ''));
    }
}

/* ==================== Fixtures ==================== */

const MU_CONFIG = {
    general: { moneda: '$', precio_base_wc: 3000, precio_minimo_ref: 1000 },
    extras_definitions: {
        corte: { precio: 500, type: 'qty_dependent' },
        vinilo: { precio: 1000, type: 'qty_dependent' },
        materias: { precio: 1000, type: 'fixed_price', input_type: 'text_box' }
    },
    items: {
        plancha_surtidas: { precio: 1000 },
        plancha_lapices: { precio: 1000 },
        plancha_cuadernos: { precio: 1000 },
        plancha_ropa_clara: { precio: 2000 },
        plancha_ropa_oscura: { precio: 3000 },
        plancha_tela_sintetica: { precio: 3000 },
        super_pack: { precio: 4000 }
    }
};

const V2_CONFIG = {
    textos: {
        preview_eyebrow: 'Vista previa',
        preview_placeholder: 'Tu nombre',
        paso_1: 'PASO 1',
        paso_2: 'PASO 2',
        paso_3: 'PASO 3',
        siguiente: 'Siguiente',
        paso1_titulo: 'Escribí el nombre',
        paso1_label: 'Nombre y apellido',
        paso1_ayuda: 'Se imprime tal cual lo escribís, con acentos y mayúsculas.',
        paso2_titulo: 'Elegí el kit',
        paso3_titulo: 'Revisá tu kit',
        paso3_ayuda: 'Todo lo marcado va en tu kit. Destildá lo que no quieras.',
        sin_variacion: 'Primero elegí el formato Impresas.',
        sin_etapa: 'Elegí un kit para ver el detalle.',
        sin_lineas: 'Elegí al menos una etiqueta para armar tu kit.',
        mas_opciones: '¿Sumamos más etiquetas?',
        elegir_label: 'Kit a medida',
        elegir_copy: 'Elegís cada etiqueta a mano.',
        corte_label: 'Cortadas y listas para usar',
        corte_ayuda: 'Destildá si las querés cortar vos.',
        materias_label: 'Agregar materias',
        materias_ayuda: 'Una materia por línea.',
        materias_placeholder: 'Ej: Matemática\nLengua',
        materias_vacio: 'Escribí al menos una materia.',
        vinilo_nota: 'Más resistente al agua y a los roces. Se lava a mano con agua fría; no va en lavavajillas.',
        listas_pegar: 'Listas para usar',
        para_cortar: 'Sin cortar',
        sugerir_materias: 'Agregar materias a los cuadernos',
        ver_ajustar: 'Ver y ajustar',
        volver: 'Volver al paso a paso',
        reiniciar: 'Empezar de nuevo',
        no_representable: 'Estos cambios se editan acá. Para volver al paso a paso, empezá de nuevo.',
        cta: 'Agregar este kit al carrito',
        total: 'Total del kit',
        promo_par: '2da plancha al 50%',
        promo_falta: 'Sumá 1 plancha más y te sale al 50%.',
        ahorro: 'Ahorrás %s en este kit',
        opciones_material_corte: 'Material y corte',
        opciones_material_corte_materias: 'Material, corte y materias',
        opciones_corte: 'Cambiar corte',
        opciones_materias: 'Agregar materias',
        opciones_material: 'Cambiar material'
    },
    etapas: {
        jardin: {
            label: 'Jardín',
            pack_titulo: 'Para la mochila, los tapers y la ropa',
            pack_descripcion: 'Kit de etiquetas impermeables para vasito, tapers, ropa, mochila y otros elementos personales',
            sugerencia: 'Muchas familias también agregan etiquetas para útiles y para coser.',
            lineas: {
                cuadernos: { titulo: 'Para tapers, vasos y objetos', material: 'vinilo', activa: true, qty: 1, min: 1, hint: [12, 24], materias: false },
                ropa_premium: { titulo: 'Para ropa (planchables)', material: null, activa: true, qty: 2, min: 2, hint: [10, 25] },
                lapices: { titulo: 'Lápices y crayones', material: 'papel', activa: false, qty: 0, min: 1, hint: [0, 30] },
                surtidas: { titulo: 'Etiquetas surtidas', material: 'papel', activa: false, qty: 0, min: 1, hint: [0, 40] },
                tela: { titulo: 'Mochila y campera', material: null, activa: false, qty: 0, min: 1, hint: [0, 5] },
                ropa_clara: { titulo: 'Ropa clara', material: null, activa: false, qty: 0, min: 1, hint: [0, 10] }
            }
        },
        primaria: {
            label: 'Primaria',
            pack_titulo: 'Para cuadernos, lápices y cartuchera',
            pack_descripcion: 'Kit de etiquetas para cuadernos, carpetas, lápices y otros útiles escolares.',
            sugerencia: 'Muchas familias también agregan etiquetas para la ropa y la mochila.',
            sugerir_materias: true,
            lineas: {
                cuadernos: { titulo: 'Cuadernos y carpetas', material: 'papel', activa: true, qty: 1, min: 1, hint: [6, 12] },
                lapices: { titulo: 'Lápices, crayones y fibras', material: 'papel', activa: true, qty: 1, min: 1, hint: [30, 60] },
                surtidas: { titulo: 'Etiquetas surtidas', material: 'vinilo', activa: true, qty: 1, min: 1, hint: [40, 80] },
                ropa_premium: { titulo: 'Ropa clara y oscura', material: null, activa: false, qty: 0, min: 1, hint: [0, 20] },
                tela: { titulo: 'Mochila y campera', material: null, activa: false, qty: 0, min: 1, hint: [0, 5] }
            }
        },
        secundaria: {
            label: 'Secundaria',
            pack_titulo: 'Para cuadernos, lapiceras y botella',
            pack_descripcion: 'Kit de etiquetas para cuadernos, carpetas, lapiceras y otros útiles.',
            sugerencia: 'Muchas familias también agregan etiquetas para la ropa y los lápices.',
            sugerir_materias: true,
            lineas: {
                cuadernos: { titulo: 'Cuadernos y carpetas', material: 'papel', activa: true, qty: 1, min: 1, hint: [12, 24] },
                surtidas: { titulo: 'Etiquetas surtidas', material: 'vinilo', activa: true, qty: 1, min: 1, hint: [40, 80] },
                lapices: { titulo: 'Lápices, crayones y fibras', material: 'papel', activa: false, qty: 0, min: 1, hint: [0, 30] },
                ropa_premium: { titulo: 'Ropa clara y oscura', material: null, activa: false, qty: 0, min: 1, hint: [0, 10] }
            }
        },
        elegir: { label: 'Kit a medida', pack_titulo: 'Kit a medida', pack_descripcion: 'Elegís cada etiqueta a mano.', sugerencia: '', lineas: {} }
    },
    lineas: {
        cuadernos: {
            item: 'plancha_cuadernos', unidades: 12,
            materiales: { papel: [], vinilo: ['vinilo'] }, material_default: 'papel',
            corte: true, corte_default: true, materias: true,
            medida: '6,5 × 3,5 cm', uso: 'Cuadernos, carpetas, tapers, vasos y lonchera.',
            presentacion: 'Etiquetas de 6,5 × 3,5 cm',
            titulo_default: 'Cuadernos y carpetas', saving_label: 'etiquetas de cuadernos'
        },
        surtidas: {
            item: 'plancha_surtidas', unidades: 40,
            materiales: { papel: [], vinilo: ['vinilo'] }, material_default: 'papel',
            corte: true, corte_default: true, materias: false,
            medida: 'Medidas surtidas', uso: 'Útiles, mochila, botella y cartuchera.',
            presentacion: 'Etiquetas de 4 tamaños surtidos',
            titulo_default: 'Etiquetas surtidas', saving_label: 'etiquetas surtidas'
        },
        lapices: {
            item: 'plancha_lapices', unidades: 30, mitades: 2,
            materiales: { papel: [] }, material_default: 'papel',
            corte: true, corte_default: true, materias: false,
            medida: '3,5 × 3 cm', uso: 'Lápices, crayones, fibras y lapiceras.',
            presentacion: 'Etiquetas de 3,5 × 3 cm',
            titulo_default: 'Lápices y crayones', saving_label: 'etiquetas para lápices'
        },
        ropa_premium: {
            item: 'plancha_ropa_oscura', unidades: 5, materiales: [], material_fijo: 'Transfer premium',
            corte: false, corte_default: false, materias: false,
            medida: '44 × 18 mm', uso: 'Ropa de algodón clara u oscura.',
            presentacion: 'Etiquetas de 44 × 18 mm',
            titulo_default: 'Ropa clara y oscura', saving_label: 'etiquetas de ropa'
        },
        ropa_clara: {
            item: 'plancha_ropa_clara', unidades: 5, materiales: [], material_fijo: 'Transfer clara',
            corte: false, corte_default: false, materias: false,
            medida: '44 × 18 mm', uso: 'Ropa de algodón clara.',
            presentacion: 'Etiquetas de 44 × 18 mm',
            titulo_default: 'Ropa clara', saving_label: 'etiquetas de ropa'
        },
        tela: {
            item: 'plancha_tela_sintetica', unidades: 5, materiales: [], material_fijo: 'Tela sintética',
            corte: false, corte_default: false, materias: false,
            medida: '48 × 19 mm', uso: 'Mochila, campera o cartuchera.',
            presentacion: 'Etiquetas de 48 × 19 mm',
            titulo_default: 'Mochila y campera', saving_label: 'etiquetas de tela'
        }
    }
};

const puro = api.puro;

function formulaV1(state, muConfig) {
    var basePrice = muConfig.general.precio_base_wc;
    var initialCredit = muConfig.general.precio_minimo_ref;
    var usedCredit = 0;
    var extrasCostTotal = 0;
    var p = muConfig.items;
    var defs = muConfig.extras_definitions;
    var calcCost = (qty, price) => (Math.floor(qty / 2) * (price * 1.5)) + ((qty % 2) * price);
    for (var k in state.items) {
        var i = state.items[k];
        if (i.qty > 0) {
            usedCredit += calcCost(i.qty, p[k].precio);
            if (i.extras) {
                for (var eK in i.extras) {
                    if (i.extras[eK].active) {
                        if (defs[eK].type === 'fixed_price') {
                            extrasCostTotal += defs[eK].precio;
                        } else if (i.extras[eK].qty > 0) {
                            extrasCostTotal += (i.extras[eK].qty * defs[eK].precio);
                        }
                    }
                }
            }
        }
    }
    var itemOverrun = Math.max(0, usedCredit - initialCredit);
    return basePrice + itemOverrun + extrasCostTotal;
}

/* ==================== 1. API ==================== */
console.log('== API ==');
check('expone version', typeof api.version === 'string' && /^\d+\.\d+\.\d+$/.test(api.version), api.version);
check('expone init', typeof api.init === 'function');
['unidadesVisibles', 'resumenCantidad', 'textoHint', 'sufijoPrecioExtra',
    'claveResumenOpciones', 'textoUso', 'ahorroLinea', 'previewNombre',
    'escaparHtml', 'patchSubmitJson', 'presetEtapaAEstado', 'snapshotDesdeLineas',
    'calcularTotales', 'mapearEstadoMu', 'necesitaResetV1',
    'paso1Valido', 'paso2Valido', 'paso3Valido'].forEach((fn) => {
    check('expone puro.' + fn, typeof puro[fn] === 'function');
});

/* ==================== 1b. Validación y desbloqueo de pasos ==================== */
console.log('== Pasos ==');
const envSimple = { aplicable: true, impresas: true, digital: false, sinVariacion: false, simple: true };
const envSinVar = { aplicable: true, impresas: true, digital: false, sinVariacion: true, simple: false };
const envDigital = { aplicable: true, impresas: false, digital: true, sinVariacion: false, simple: false };

check('paso1Valido exige al menos 2 caracteres sin contar espacios',
    puro.paso1Valido(' Ana ') === true
    && puro.paso1Valido('A') === false
    && puro.paso1Valido('   ') === false
    && puro.paso1Valido('') === false
    && puro.paso1Valido(null) === false);
check('paso2Valido exige pack y formato Impresas válido',
    puro.paso2Valido('jardin', envSimple) === true
    && puro.paso2Valido('elegir', envSimple) === true
    && puro.paso2Valido(null, envSimple) === false
    && puro.paso2Valido('jardin', envSinVar) === false
    && puro.paso2Valido('jardin', envDigital) === false
    && puro.paso2Valido('jardin', { aplicable: true, impresas: false, digital: false, sinVariacion: false }) === false
    && puro.paso2Valido('jardin', { aplicable: false }) === false);
const lineasMixtas = {
    a: { activa: true, qty: 1 },
    b: { activa: false, qty: 0 },
    c: { activa: true, qty: 0 }
};
check('paso3Valido exige pack con línea activa y cantidad > 0',
    puro.paso3Valido('jardin', { cuadernos: { activa: true, qty: 1 } }) === true
    && puro.paso3Valido('jardin', lineasMixtas) === true
    && puro.paso3Valido('jardin', { cuadernos: { activa: false, qty: 0 } }) === false
    && puro.paso3Valido('jardin', { cuadernos: { activa: true, qty: 0 } }) === false
    && puro.paso3Valido(null, { cuadernos: { activa: true, qty: 1 } }) === false
    && puro.paso3Valido('elegir', {}) === true);
check('desbloqueo secuencial: 2 con Paso 1 y 3 con Paso 1 + pack válido',
    puro.paso1Valido('Ana') === true
    && puro.paso2Valido(null, envSimple) === false
    && puro.paso2Valido('primaria', envSimple) === true
    && !(puro.paso1Valido('') && puro.paso2Valido('primaria', envSimple))
    && (puro.paso1Valido('Ana') && puro.paso2Valido('primaria', envSimple)) === true);

/* ==================== 2. Snapshot por línea ==================== */
console.log('== Snapshot por línea ==');

const estadoJardin = puro.presetEtapaAEstado('jardin', V2_CONFIG);
const snapJardin = puro.snapshotDesdeLineas('jardin', estadoJardin, V2_CONFIG);

check('Jardín default: cuadernos + ropa_premium',
    Object.keys(snapJardin.items).sort().join(',') === 'plancha_cuadernos,plancha_ropa_oscura',
    Object.keys(snapJardin.items).join(','));
check('Jardín cuadernos qty 1',
    snapJardin.items.plancha_cuadernos.qty === 1);
check('Jardín cuadernos corte(all) + vinilo(all)',
    snapJardin.items.plancha_cuadernos.extras.corte.active === true
    && snapJardin.items.plancha_cuadernos.extras.corte.mode === 'all'
    && snapJardin.items.plancha_cuadernos.extras.corte.qty === 1
    && snapJardin.items.plancha_cuadernos.extras.vinilo.active === true
    && snapJardin.items.plancha_cuadernos.extras.vinilo.mode === 'all');
check('Jardín ropa_premium qty 2 (10u) sin extras',
    snapJardin.items.plancha_ropa_oscura.qty === 2
    && Object.keys(snapJardin.items.plancha_ropa_oscura.extras).join(',') === '');
check('Jardín ropa_min 2 se respeta',
    estadoJardin.ropa_premium.min === 2 && estadoJardin.ropa_premium.qty === 2);
check('Jardín opcionales no se auto-marcan',
    estadoJardin.lapices.activa === false && estadoJardin.surtidas.activa === false
    && estadoJardin.tela.activa === false && estadoJardin.ropa_clara.activa === false);
check('Jardín cuadernos no permite materias (estado/snapshot)',
    estadoJardin.cuadernos.materias === false
    && snapJardin.items.plancha_cuadernos.extras.materias === undefined
    && puro.materiasPermitidas(V2_CONFIG, 'jardin', 'cuadernos', V2_CONFIG.lineas.cuadernos) === false
    && puro.materiasPermitidas(V2_CONFIG, 'primaria', 'cuadernos', V2_CONFIG.lineas.cuadernos) === true);

const estadoPrim = puro.presetEtapaAEstado('primaria', V2_CONFIG);
const snapPrim = puro.snapshotDesdeLineas('primaria', estadoPrim, V2_CONFIG);
check('Primaria default: cuadernos + lapices + surtidas',
    Object.keys(snapPrim.items).sort().join(',') === 'plancha_cuadernos,plancha_lapices,plancha_surtidas');
check('Primaria cuadernos papel: sin vinilo activo, corte activo, materias inactiva vacía',
    snapPrim.items.plancha_cuadernos.extras.vinilo.active === false
    && snapPrim.items.plancha_cuadernos.extras.corte.active === true
    && snapPrim.items.plancha_cuadernos.extras.materias.active === false
    && snapPrim.items.plancha_cuadernos.extras.materias.textValue === '');
check('Primaria surtidas vinilo activo',
    snapPrim.items.plancha_surtidas.extras.vinilo.active === true
    && snapPrim.items.plancha_surtidas.extras.corte.active === true);
check('Primaria lapices solo corte (sin vinilo)',
    snapPrim.items.plancha_lapices.extras.vinilo === undefined
    && snapPrim.items.plancha_lapices.extras.corte.active === true);

const estadoSec = puro.presetEtapaAEstado('secundaria', V2_CONFIG);
const snapSec = puro.snapshotDesdeLineas('secundaria', estadoSec, V2_CONFIG);
check('Secundaria default: cuadernos + surtidas',
    Object.keys(snapSec.items).sort().join(',') === 'plancha_cuadernos,plancha_surtidas');

const estadosLineas = {
    cuadernos: { activa: true, qty: 2, min: 1, material: 'papel', corte: false, materias: true, textoMaterias: 'Matemática\nLengua' },
    surtidas: { activa: true, qty: 1, min: 1, material: 'vinilo', corte: true, materias: false, textoMaterias: '' },
    lapices: { activa: true, qty: 1, min: 1, material: 'papel', corte: true, materias: false, textoMaterias: '' },
    ropa_premium: { activa: true, qty: 1, min: 1, material: null, corte: false, materias: false, textoMaterias: '' },
    ropa_clara: { activa: true, qty: 1, min: 1, material: null, corte: false, materias: false, textoMaterias: '' },
    tela: { activa: true, qty: 1, min: 1, material: null, corte: false, materias: false, textoMaterias: '' }
};
const snapTodas = puro.snapshotDesdeLineas('jardin', estadosLineas, V2_CONFIG);
check('Todas las líneas mapean a su item v1',
    Object.keys(snapTodas.items).sort().join(',') ===
    'plancha_cuadernos,plancha_lapices,plancha_ropa_clara,plancha_ropa_oscura,plancha_surtidas,plancha_tela_sintetica');
check('material papel -> vinilo extra inactivo',
    snapTodas.items.plancha_cuadernos.extras.vinilo.active === false);
check('corte destildado -> extra corte inactivo',
    snapTodas.items.plancha_cuadernos.extras.corte.active === false);
check('Jardín no envía extra de materias aunque el estado lo pida',
    snapTodas.items.plancha_cuadernos.extras.materias === undefined);
check('surtidas vinilo qty 1',
    snapTodas.items.plancha_surtidas.extras.vinilo.active === true
    && snapTodas.items.plancha_surtidas.extras.vinilo.qty === 1);
check('sin etapa/elegir -> snapshot vacío',
    Object.keys(puro.snapshotDesdeLineas('elegir', estadosLineas, V2_CONFIG).items).length === 0
    && Object.keys(puro.snapshotDesdeLineas(null, estadosLineas, V2_CONFIG).items).length === 0);

/* ==================== 3. Materias vacías ==================== */
console.log('== Materias ==');
const conMaterias = Object.assign({}, estadosLineas, {
    cuadernos: Object.assign({}, estadosLineas.cuadernos, { materias: true, textoMaterias: 'Matemática' })
});
const sinTexto = Object.assign({}, estadosLineas, {
    cuadernos: Object.assign({}, estadosLineas.cuadernos, { materias: true, textoMaterias: '   \n  ' })
});
check('materias con texto se envía activo (Primaria)',
    puro.snapshotDesdeLineas('primaria', conMaterias, V2_CONFIG).items.plancha_cuadernos.extras.materias.active === true
    && puro.snapshotDesdeLineas('primaria', conMaterias, V2_CONFIG).items.plancha_cuadernos.extras.materias.textValue === 'Matemática');
check('materias con solo espacios/vacío NO se envía activo (Primaria)',
    puro.snapshotDesdeLineas('primaria', sinTexto, V2_CONFIG).items.plancha_cuadernos.extras.materias.active === false
    && puro.snapshotDesdeLineas('primaria', sinTexto, V2_CONFIG).items.plancha_cuadernos.extras.materias.textValue === '');
check('vaciar el texto quita el extra activo (Primaria)',
    puro.snapshotDesdeLineas('primaria', Object.assign({}, sinTexto, {
        cuadernos: Object.assign({}, estadosLineas.cuadernos, { materias: true, textoMaterias: '' })
    }), V2_CONFIG).items.plancha_cuadernos.extras.materias.active === false);
check('Jardín ignora materias en snapshot aunque tengan texto',
    puro.snapshotDesdeLineas('jardin', conMaterias, V2_CONFIG).items.plancha_cuadernos.extras.materias === undefined);

/* ==================== 4. Unidades visibles ==================== */
console.log('== Unidades visibles ==');
check('cuadernos 1 plancha = 12u', puro.unidadesVisibles(V2_CONFIG.lineas.cuadernos, 1) === 12);
check('cuadernos 2 planchas = 24u', puro.unidadesVisibles(V2_CONFIG.lineas.cuadernos, 2) === 24);
check('surtidas 1 plancha = 40u', puro.unidadesVisibles(V2_CONFIG.lineas.surtidas, 1) === 40);
check('lapices 1 plancha = 30u / 60 mitades',
    puro.unidadesVisibles(V2_CONFIG.lineas.lapices, 1) === 30
    && puro.resumenCantidad(V2_CONFIG.lineas.lapices, 1) === '1 plancha trae 30 etiquetas · 60 mitades',
    puro.resumenCantidad(V2_CONFIG.lineas.lapices, 1));
check('ropa 2 planchas = 10 etiquetas',
    puro.unidadesVisibles(V2_CONFIG.lineas.ropa_premium, 2) === 10
    && puro.resumenCantidad(V2_CONFIG.lineas.ropa_premium, 2) === '2 planchas traen 10 etiquetas',
    puro.resumenCantidad(V2_CONFIG.lineas.ropa_premium, 2));
check('tela 5u / ropa clara 5u',
    puro.unidadesVisibles(V2_CONFIG.lineas.tela, 1) === 5
    && puro.unidadesVisibles(V2_CONFIG.lineas.ropa_clara, 1) === 5);
check('resumen cuadernos 1 plancha', puro.resumenCantidad(V2_CONFIG.lineas.cuadernos, 1) === '1 plancha trae 12 etiquetas');
check('resumen cuadernos 2 planchas', puro.resumenCantidad(V2_CONFIG.lineas.cuadernos, 2) === '2 planchas traen 24 etiquetas');
check('resumen lapices 2 planchas = 60 etiquetas · 120 mitades',
    puro.resumenCantidad(V2_CONFIG.lineas.lapices, 2) === '2 planchas traen 60 etiquetas · 120 mitades',
    puro.resumenCantidad(V2_CONFIG.lineas.lapices, 2));
check('hint cuadernos 12-24 / 12 = 1 a 2 planchas',
    puro.textoHint(V2_CONFIG.etapas.jardin.lineas.cuadernos, V2_CONFIG.lineas.cuadernos) === 'Sugerido: 1 a 2 planchas',
    puro.textoHint(V2_CONFIG.etapas.jardin.lineas.cuadernos, V2_CONFIG.lineas.cuadernos));
check('hint ropa 10-25 / 5 con min 2 = 2 a 5 planchas',
    puro.textoHint(V2_CONFIG.etapas.jardin.lineas.ropa_premium, V2_CONFIG.lineas.ropa_premium) === 'Sugerido: 2 a 5 planchas',
    puro.textoHint(V2_CONFIG.etapas.jardin.lineas.ropa_premium, V2_CONFIG.lineas.ropa_premium));
check('hint tela 0-5 / 5 = hasta 1 plancha',
    puro.textoHint(V2_CONFIG.etapas.jardin.lineas.tela, V2_CONFIG.lineas.tela) === 'Sugerido: hasta 1 plancha',
    puro.textoHint(V2_CONFIG.etapas.jardin.lineas.tela, V2_CONFIG.lineas.tela));
check('hint iguales 12-12 / 12 = 1 plancha',
    puro.textoHint({ hint: [12, 12], min: 1 }, V2_CONFIG.lineas.cuadernos) === 'Sugerido: 1 plancha',
    puro.textoHint({ hint: [12, 12], min: 1 }, V2_CONFIG.lineas.cuadernos));

/* ==================== 4b. Precios extra y opciones ==================== */
console.log('== Precios extra y opciones ==');
check('sufijo qty_dependent -> por plancha',
    puro.sufijoPrecioExtra('vinilo', MU_CONFIG) === 'por plancha'
    && puro.sufijoPrecioExtra('corte', MU_CONFIG) === 'por plancha');
check('sufijo fixed_price -> total',
    puro.sufijoPrecioExtra('materias', MU_CONFIG) === 'total');
check('summary opciones por línea',
    puro.claveResumenOpciones(true, true, true) === 'opciones_material_corte_materias'
    && puro.claveResumenOpciones(true, true, false) === 'opciones_material_corte'
    && puro.claveResumenOpciones(false, true, false) === 'opciones_corte'
    && puro.claveResumenOpciones(false, false, true) === 'opciones_materias'
    && puro.claveResumenOpciones(true, false, false) === 'opciones_material');
check('textoUso arma "Para ..." en minúscula',
    puro.textoUso('Cuadernos, carpetas, tapers, vasos y lonchera.') === 'Para cuadernos, carpetas, tapers, vasos y lonchera.');

/* ==================== 5. Totales / ahorro ==================== */
console.log('== Totales y ahorro ==');

function comparar(nombre, snap) {
    const v2 = puro.calcularTotales(snap, MU_CONFIG);
    const v1 = formulaV1(snap, MU_CONFIG);
    check(nombre + ' · total = v1', v2.total === v1, 'v2=' + v2.total + ' v1=' + v1);
    return v2;
}

const totJardin = comparar('Jardín default', snapJardin);
check('Jardín default total 9000',
    totJardin.total === 9000, String(totJardin.total));
check('Jardín ahorro 2x1.5 ropa = 1500',
    totJardin.ahorro === 1500, String(totJardin.ahorro));
check('ahorro línea ropa qty2 1500',
    puro.ahorroLinea(2, MU_CONFIG.items.plancha_ropa_oscura.precio) === 1500);

comparar('Primaria default', snapPrim);
comparar('Secundaria default', snapSec);
comparar('Todas las líneas', snapTodas);

// Recalcular con distintas cantidades y materiales (paridad exacta)
const variantesQty = [
    { nombre: 'cuadernos qty3', lineas: { cuadernos: Object.assign({}, estadosLineas.cuadernos, { qty: 3, material: 'vinilo', corte: true }) } },
    { nombre: 'ropa qty3', lineas: { ropa_premium: Object.assign({}, estadosLineas.ropa_premium, { qty: 3 }) } },
    { nombre: 'surtidas qty2 papel', lineas: { surtidas: Object.assign({}, estadosLineas.surtidas, { qty: 2, material: 'papel', corte: false }) } },
    { nombre: 'lapices qty2', lineas: { lapices: Object.assign({}, estadosLineas.lapices, { qty: 2 }) } }
];
variantesQty.forEach((v) => {
    comparar(v.nombre, puro.snapshotDesdeLineas('jardin', v.lineas, V2_CONFIG));
});

// Materias: +$1000 fijo solo con texto; mismo criterio que v1 con extra activo
const conMatSnap = puro.snapshotDesdeLineas('primaria', conMaterias, V2_CONFIG);
const sinMatSnap = puro.snapshotDesdeLineas('primaria', sinTexto, V2_CONFIG);
const totConMat = puro.calcularTotales(conMatSnap, MU_CONFIG);
const totSinMat = puro.calcularTotales(sinMatSnap, MU_CONFIG);
check('materias con texto suma exactamente $1000 fijo',
    totConMat.total - totSinMat.total === 1000,
    (totConMat.total - totSinMat.total) + '');
comparar('con materias', conMatSnap);
comparar('sin materias', sinMatSnap);

// Promo 2x1.5: el ahorro es la diferencia real contra el mismo estado sin promo
const snapPar = puro.snapshotDesdeLineas('jardin', { ropa_premium: { activa: true, qty: 2, min: 2, corte: false } }, V2_CONFIG);
const totPar = puro.calcularTotales(snapPar, MU_CONFIG);
check('par de planchas: ahorro = mitad de una plancha',
    totPar.ahorro === MU_CONFIG.items.plancha_ropa_oscura.precio * 0.5, String(totPar.ahorro));
const snapImpar = puro.snapshotDesdeLineas('jardin', { ropa_premium: { activa: true, qty: 3, min: 2, corte: false } }, V2_CONFIG);
const totImpar = puro.calcularTotales(snapImpar, MU_CONFIG);
check('par + impar: ahorro solo del par',
    totImpar.ahorro === MU_CONFIG.items.plancha_ropa_oscura.precio * 0.5, String(totImpar.ahorro));

/* ==================== 6. Reverso MU.state -> líneas ==================== */
console.log('== Reverso MU.state ==');

const muStateJardin = { mode: 'personalizar', items: snapJardin.items, packQty: 0, packRopa: {} };
const revJardin = puro.mapearEstadoMu(muStateJardin, V2_CONFIG, 'jardin');
check('Jardín default vuelve a líneas', revJardin.ok === true && revJardin.etapa === 'jardin');
check('reverso conserva cantidades/material/corte',
    revJardin.lineas.cuadernos.activa === true && revJardin.lineas.cuadernos.qty === 1
    && revJardin.lineas.cuadernos.material === 'vinilo'
    && revJardin.lineas.cuadernos.corte === true
    && revJardin.lineas.ropa_premium.qty === 2);
check('reverso deja inactivas las líneas no seleccionadas',
    revJardin.lineas.lapices.activa === false && revJardin.lineas.tela.activa === false);

const muStateTodas = { mode: 'personalizar', items: snapTodas.items, packQty: 0, packRopa: {} };
const revTodas = puro.mapearEstadoMu(muStateTodas, V2_CONFIG, 'jardin');
check('reverso de todas las líneas (jardín)', revTodas.ok === true);
check('reverso Jardín ignora materias (override) y conserva corte/vinilo',
    revTodas.lineas.cuadernos.materias === false
    && revTodas.lineas.cuadernos.textoMaterias === ''
    && revTodas.lineas.cuadernos.corte === false
    && revTodas.lineas.surtidas.material === 'vinilo');

const muStatePrim = { mode: 'personalizar', items: conMatSnap.items, packQty: 0, packRopa: {} };
const revPrim = puro.mapearEstadoMu(muStatePrim, V2_CONFIG, 'primaria');
check('reverso Primaria conserva materias y texto',
    revPrim.ok === true && revPrim.etapa === 'primaria'
    && revPrim.lineas.cuadernos.materias === true
    && revPrim.lineas.cuadernos.textoMaterias === 'Matemática');

check('Super Pack no es representable',
    puro.mapearEstadoMu({ mode: 'super_pack', items: {}, packQty: 1, packRopa: {} }, V2_CONFIG, 'jardin').ok === false);
check('Elegir Cant. (mode custom) no es representable',
    puro.mapearEstadoMu({
        mode: 'personalizar',
        items: { plancha_cuadernos: { qty: 1, extras: { corte: { active: true, mode: 'custom', qty: 1 } } } },
        packQty: 0, packRopa: {}
    }, V2_CONFIG, 'jardin').ok === false);
check('materias activas sin texto no son representables (Primaria)',
    puro.mapearEstadoMu({
        mode: 'personalizar',
        items: { plancha_cuadernos: { qty: 1, extras: { materias: { active: true, mode: 'all', qty: 1, isText: true, textValue: '  ' } } } },
        packQty: 0, packRopa: {}
    }, V2_CONFIG, 'primaria').ok === false);
check('Jardín no acepta extra de materias al reverso',
    puro.mapearEstadoMu({
        mode: 'personalizar',
        items: { plancha_cuadernos: { qty: 1, extras: { materias: { active: true, mode: 'all', qty: 1, isText: true, textValue: 'Lengua' } } } },
        packQty: 0, packRopa: {}
    }, V2_CONFIG, 'jardin').ok === false);
check('ítem desconocido no es representable',
    puro.mapearEstadoMu({
        mode: 'personalizar',
        items: { plancha_inexistente: { qty: 1, extras: {} } }, packQty: 0, packRopa: {}
    }, V2_CONFIG, 'jardin').ok === false);
check('estado vacío vuelve al asistente sin etapa',
    puro.mapearEstadoMu({ mode: 'personalizar', items: {}, packQty: 0, packRopa: {} }, V2_CONFIG, 'jardin') .ok === true
    && puro.mapearEstadoMu({ mode: 'personalizar', items: {}, packQty: 0, packRopa: {} }, V2_CONFIG, 'jardin').etapa === null);
check('Super Pack con packQty 0 no es representable',
    puro.mapearEstadoMu({ mode: 'super_pack', items: {}, packQty: 0, packRopa: {} }, V2_CONFIG, 'jardin').ok === false);

/* ==================== 6b. Reset condicional v1 ==================== */
console.log('== Reset condicional v1 ==');

const aEstadoV1 = (snapLike) => ({
    mode: 'personalizar',
    items: snapLike.items,
    packQty: 0,
    packRopa: {}
});
const prevVacio = { mode: 'personalizar', items: {}, packQty: 0, packRopa: {} };
check('estado vacío -> no necesita reset', puro.necesitaResetV1(prevVacio, snapJardin) === false);
check('preset inicial ya aplicado -> no necesita reset',
    puro.necesitaResetV1(aEstadoV1(snapJardin), snapJardin) === false);

const prevBaseJardin = aEstadoV1(snapJardin);
const cambiosValores = Object.assign({}, estadoJardin, {
    cuadernos: Object.assign({}, estadoJardin.cuadernos, {
        qty: 3, material: 'papel', corte: false, materias: true, textoMaterias: 'Lengua'
    })
});
check('cambio de qty/material/corte/materias/texto -> no necesita reset',
    puro.necesitaResetV1(prevBaseJardin,
        puro.snapshotDesdeLineas('jardin', cambiosValores, V2_CONFIG)) === false);

const conLapices = puro.snapshotDesdeLineas('jardin', Object.assign({}, estadoJardin, {
    lapices: Object.assign({}, estadoJardin.lapices, { activa: true, qty: 1 })
}), V2_CONFIG);
check('alta de ítem -> no necesita reset',
    puro.necesitaResetV1(prevBaseJardin, conLapices) === false);

const conCuadernosInactivo = puro.snapshotDesdeLineas('jardin', Object.assign({}, estadoJardin, {
    cuadernos: Object.assign({}, estadoJardin.cuadernos, { activa: false, qty: 0 })
}), V2_CONFIG);
check('desactivar línea con ítem previo -> necesita reset',
    puro.necesitaResetV1(prevBaseJardin, conCuadernosInactivo) === true);

check('cambiar de etapa -> necesita reset',
    puro.necesitaResetV1(prevBaseJardin, snapPrim) === true);

check('previo super_pack con packQty 0 -> necesita reset',
    puro.necesitaResetV1({ mode: 'super_pack', items: {}, packQty: 0, packRopa: {} }, snapJardin) === true);
check('packQty > 0 -> necesita reset',
    puro.necesitaResetV1({ mode: 'personalizar', items: {}, packQty: 1, packRopa: {} }, snapJardin) === true);
check('packRopa con qty > 0 -> necesita reset',
    puro.necesitaResetV1({
        mode: 'personalizar', items: {}, packQty: 0, packRopa: { plancha_ropa_clara: { qty: 1 } }
    }, snapJardin) === true);

const prevConExtraAusente = {
    mode: 'personalizar',
    items: {
        plancha_cuadernos: {
            qty: 2,
            extras: { corte: { active: true }, vinilo: { active: false }, materias: { active: false }, desconocido: { active: true } }
        }
    },
    packQty: 0,
    packRopa: {}
};
check('extra previo ausente en el snapshot nuevo -> necesita reset',
    puro.necesitaResetV1(prevConExtraAusente,
        puro.snapshotDesdeLineas('jardin', conMaterias, V2_CONFIG)) === true);

/* ==================== 7. Submit JSON ==================== */
console.log('== Submit JSON ==');
const dataV1 = JSON.stringify({
    total_calculated: 9000,
    display_lines: [{ value: '<strong>1x</strong> Cuadernos' }],
    raw_data: { mode: 'personalizar', items: snapJardin.items, packQty: 0, packRopa: {} }
});
const dataPatch = JSON.parse(puro.patchSubmitJson(dataV1, 'jardin'));
check('patch agrega source=v2 y preset',
    dataPatch.raw_data.source === 'v2' && dataPatch.raw_data.preset === 'jardin');
check('patch conserva total y display_lines',
    dataPatch.total_calculated === 9000
    && dataPatch.display_lines[0].value === '<strong>1x</strong> Cuadernos'
    && dataPatch.raw_data.items.plancha_cuadernos.qty === 1);
check('patch no rompe JSON inválido', puro.patchSubmitJson('no-json', 'jardin') === 'no-json');
check('patch no rompe string vacío', puro.patchSubmitJson('', 'jardin') === '');

/* ==================== 8. Preview ==================== */
console.log('== Preview ==');
check('preview placeholder si vacío', puro.previewNombre('   ', 25) === '');
check('preview máx 25 caracteres',
    puro.previewNombre('abcdefghijklmnopqrstuvwxyz0123456789', 25).length === 25,
    puro.previewNombre('abcdefghijklmnopqrstuvwxyz0123456789', 25));
check('preview respeta acentos/ñ',
    puro.previewNombre('  Ñoño Pérez Ávila  ', 25) === 'Ñoño Pérez Ávila');
check('preview conserva <script> como texto y el escape HTML lo neutraliza',
    puro.previewNombre('<script>alert(1)</script>', 25) === '<script>alert(1)</script>'
    && puro.escaparHtml('<script>alert(1)</script>') === '&lt;script&gt;alert(1)&lt;/script&gt;');
check('preview se pinta con textContent (sin innerHTML)',
    /previewNameEl\.textContent = nombre/.test(jsSinCom)
    && !/innerHTML|insertAdjacentHTML|outerHTML/.test(jsSinCom));

/* ==================== 9. Reglas de archivos ==================== */
console.log('== Reglas de archivos ==');

check('PHP: flag option y modo off/ids/all',
    /mu_etiquetas_v2_modo/.test(phpSinCom)
    && /\[ 'off', 'ids', 'all' \]/.test(phpSinCom));
check('PHP: v2 encendida por defecto (modo all)',
    /get_option\( 'mu_etiquetas_v2_modo', 'all' \)/.test(phpSinCom));
check('PHP: ids option y filtro activo',
    /mu_etiquetas_v2_ids/.test(phpSinCom)
    && /apply_filters\( 'mu_etiquetas_v2_activo'/.test(php));
check('PHP: guards WC_Product + categorías 19/18 + restringido',
    /is_a\( \$product, 'WC_Product' \)/.test(phpSinCom)
    && /has_term\( \[ 19, 18 \], 'product_cat'/.test(phpSinCom)
    && /muyu_is_restricted_user/.test(phpSinCom));
check('PHP: render en p12', /'mu_etiquetas_v2_render_panel', 12/.test(php));
check('PHP: enqueue en p30 con dependencias v1',
    /'wp_enqueue_scripts', 'mu_etiquetas_v2_enqueue', 30/.test(php)
    && /'mu-addon-etiquetas-v2'.*'mu-addon-etiquetas'/.test(php)
    && /'mu-product-builder-v2'.*'mu-product-builder'/.test(php));
check('PHP: localiza MU_V2_Config', /'MU_V2_Config'/.test(php));
check('PHP: mueve nombre p15 -> p5 sin tocar addon-nombre',
    /remove_action\( 'woocommerce_before_add_to_cart_button', 'mu_nombre_agregar_campo', 15 \)/.test(php)
    && /add_action\( 'woocommerce_before_add_to_cart_button', 'mu_nombre_agregar_campo', 5 \)/.test(php));
check('PHP: purga LiteSpeed por URL y fallback all',
    /litespeed_purge_url/.test(php) && /litespeed_purge_all/.test(php)
    && /mu_etiquetas_v2_purge_para_ids/.test(php));
check('PHP: carga el módulo después de addon-etiquetas en functions.php',
    func.indexOf("mu_load_module( 'addon-etiquetas' )") !== -1
    && func.indexOf("mu_load_module( 'addon-etiquetas-v2' )") > func.indexOf("mu_load_module( 'addon-etiquetas' )"));
check('PHP: no modifica archivos v1/Core',
    /addon-etiquetas-v2/.test(php) && !/function mu_etiquetas_get_configuracion/.test(php));

check('JS: sin innerHTML/outerHTML', !/innerHTML|insertAdjacentHTML|outerHTML/.test(jsSinCom));
check('JS: sin div onclick ni librerías nuevas',
    !/<div[^>]+onclick/.test(jsSinCom) && !/jQuery\(.*\)\.on\(/.test(jsSinCom));
check('JS: adapters resetStateGlobal -> restoreState -> calculate',
    /resetStateGlobal/.test(jsSinCom) && /restoreState/.test(jsSinCom) && /calculate/.test(jsSinCom));
check('JS: escucha found_variation/hide_variation',
    /found_variation/.test(jsSinCom) && /hide_variation/.test(jsSinCom));
check('JS: variaciones resincronizan diferido (Woo actualiza variation_id después del evento)',
    /function sincronizarDiferido/.test(jsSinCom)
    && /found_variation[\s\S]{0,120}sincronizarDiferido\(\)/.test(jsSinCom)
    && /hide_variation[\s\S]{0,120}sincronizarDiferido\(\)/.test(jsSinCom));
check('JS: envuelve MU.toggleBuilder sin reemplazar lógica v1',
    /origToggleBuilder/.test(jsSinCom) && /__muV2Wrapped/.test(jsSinCom));
check('JS: patch de submit sobre mu_data_input',
    /patchSubmitJson/.test(jsSinCom) && /mu_data_input/.test(jsSinCom));
check('JS: estado digitales/impresas/sin variación',
    /digitales/.test(jsSinCom) && /impresas/.test(jsSinCom) && /sinVariacion/.test(jsSinCom));
check('JS: Ver y ajustar / Volver al paso a paso / Empezar de nuevo',
    /Ver y ajustar|ver_ajustar/.test(js) && /Volver al paso a paso|volver/.test(js) && /Empezar de nuevo|reiniciar/.test(js));
check('JS: no duplica precios (lee MU_Config)',
    /MU_Config/.test(jsSinCom) && /precioExtra/.test(jsSinCom));
check('JS: reset condicional en aplicar con necesitaResetV1(prev, snap)',
    /var prev = global\.MU\.state;/.test(jsSinCom)
    && /necesitaResetV1\(prev, snap\)/.test(jsSinCom));
check('JS: resincronizar trata cualquier modo no-personalizar como no representable',
    /function resincronizarDesdeMu\(\)[\s\S]*?\(muState\.mode \|\| 'personalizar'\) !== 'personalizar'[\s\S]*?mostrarNoRepresentable\(\)[\s\S]*?return false;/.test(jsSinCom));
check('JS: estados body ready/detalle',
    /classList\.add\('mu-v2-ready'\)[\s\S]*?classList\.remove\('mu-v2-detalle'\)/.test(jsSinCom)
    && /classList\.remove\('mu-v2-ready'\)[\s\S]*?classList\.add\('mu-v2-detalle'\)/.test(jsSinCom));
check('JS: aviso de materias nace oculto', /avisoMat\.hidden = true;/.test(jsSinCom));
check('JS: badge de vinilo lee precioExtra("vinilo")',
    /matKey === 'vinilo'[\s\S]{0,220}precioExtra\('vinilo'\)/.test(jsSinCom));
check('JS: badges usan sufijoPrecioExtra por plancha/total',
    /badgePrecioExtra\(/.test(jsSinCom) && /sufijoPrecioExtra\(/.test(jsSinCom)
    && /'por plancha'/.test(jsSinCom) && /'total'/.test(jsSinCom));
check('JS: total simplificado sin ahorro-linea ni loop por línea',
    !/ahorro-linea/.test(jsSinCom) && !/ahorroLinea\(st\.qty/.test(jsSinCom)
    && /hayImpar/.test(jsSinCom) && /mu-v2-ahorro-total/.test(jsSinCom)
    && /mu-v2-ahorro-falta/.test(jsSinCom));
check('JS: initNombreV2 actualiza paso 1, aria-label y mueve preview',
    /function initNombreV2/.test(jsSinCom) && /mu-o-section-header/.test(jsSinCom)
    && /aria-label/.test(jsSinCom)
    && /mu-v2-preview-wrap/.test(jsSinCom) && /appendChild\(wrap\)/.test(jsSinCom));
check('JS: estado con paso y clases de body por paso',
    /var state = \{ paso: 1,/.test(jsSinCom)
    && /classList\.add\('mu-v2-paso-' \+ p\)/.test(jsSinCom)
    && /'mu-v2-paso-1'/.test(jsSinCom) && /'mu-v2-paso-2'/.test(jsSinCom)
    && /'mu-v2-paso-3'/.test(jsSinCom));
check('JS: initPasos mueve stepper, acciones de Paso 1 y valida en vivo',
    /function initPasos\(\)/.test(jsSinCom)
    && /insertBefore\(stepsEl, nc\)/.test(jsSinCom)
    && /function moverAccionesPaso1/.test(jsSinCom)
    && /input\.addEventListener\('input'/.test(jsSinCom)
    && /ev\.key === 'Enter'/.test(jsSinCom));
check('JS: stepper con aria-current, disabled e is-done/is-active',
    /aria-current/.test(jsSinCom) && /'step'/.test(jsSinCom)
    && /classList\.toggle\('is-active'/.test(jsSinCom)
    && /classList\.toggle\('is-done'/.test(jsSinCom)
    && /paso1Valido\(nombreActual\(\)\)/.test(jsSinCom)
    && /paso2Valido\(state\.etapa, env\)/.test(jsSinCom));
check('JS: validadores puros paso1/2/3 y detalle sale por stepper',
    /function paso1Valido/.test(jsSinCom) && /function paso2Valido/.test(jsSinCom)
    && /function paso3Valido/.test(jsSinCom)
    && /function salirDetalleAPaso/.test(jsSinCom)
    && /mapearEstadoMu\(global\.MU && global\.MU\.state, cfg, state\.etapa\)/.test(jsSinCom));
check('JS: Kit a medida se selecciona habilitado y recién avanza con Siguiente',
    /function seleccionarPack/.test(jsSinCom)
    && /seleccionarPack\(slug\)/.test(jsSinCom)
    && /state\.etapa = 'elegir'/.test(jsSinCom)
    && /function actualizarPackDetalle/.test(jsSinCom));
check('JS: sin botón redundante Volver al paso a paso ni mostrarVolver',
    !/mostrarVolver/.test(jsSinCom) && !/Volver al paso a paso/.test(jsSinCom)
    && /Empezar de nuevo/.test(jsSinCom));
check('JS: detalle conserva stepper visible en Paso 3 y oculta panel',
    /body\.classList\.remove\('mu-v2-ready'\)[\s\S]{0,160}body\.classList\.add\('mu-v2-detalle'\)[\s\S]{0,160}clasesPaso\(3\)/.test(jsSinCom));
check('JS: scroll preservado y foco sin scroll en navegación',
    /btn\.focus\(\{ preventScroll: true \}\)/.test(jsSinCom)
    && /function renderTodo\(\)/.test(jsSinCom));
check('JS: preview se busca en todo el documento',
    /global\.document\.querySelector\('\[data-mu-v2-preview-name\]'\)/.test(jsSinCom));
check('JS: hint usa unidades de la línea para planchas',
    /function textoHint\(presetLine, lineDef\)/.test(jsSinCom)
    && /textoHint\(presetLine, def\)/.test(jsSinCom) && /por plancha/.test(jsSinCom));
check('JS: copy v2 sin 2x1.5, /u ni badge fijo',
    !/2x1\.5/.test(jsSinCom) && !/\/u'/.test(jsSinCom) && !/ fijo'/.test(jsSinCom));
check('JS: foco de materias sin scroll automatico (preventScroll)',
    /ta\.focus\(\{ preventScroll: true \}\)/.test(jsSinCom)
    && !/ta\.focus\(\)/.test(jsSinCom));
check('JS: renderTodo preserva el scroll de la ventana',
    /function renderTodo\(\)[\s\S]*?global\.scrollY[\s\S]*?pintarTodo\(\)[\s\S]*?global\.scrollTo\(scrollX, scrollY\)/.test(jsSinCom));
check('PHP: copy v2 sin 2x1.5, /u, opt. ni Elegir yo',
    !/2x1\.5/.test(phpSinCom) && !/\/u'/.test(phpSinCom)
    && !/materias opt\./.test(phpSinCom) && !/Elegir yo/.test(phpSinCom));
check('JS: copy de líneas sin uso ni medida duplicada',
    !/mu-v2-line-uso/.test(jsSinCom) && !/mu-v2-line-medida/.test(jsSinCom)
    && /def\.presentacion/.test(jsSinCom) && !/textoUso\(def\.uso\)/.test(jsSinCom));
check('JS: etiquetaMaterial usa Vinilo (impermeable)',
    /Vinilo \(impermeable\)/.test(jsSinCom) && !/Vinilo \(agua fría\)/.test(jsSinCom));
check('JS: detalle de kit pinta pack_titulo y pack_descripcion sin sugerencia',
    /et\.pack_titulo/.test(jsSinCom) && /et\.pack_descripcion/.test(jsSinCom)
    && /mu-v2-pack-descripcion/.test(jsSinCom) && !/mu-v2-pack-sugerencia/.test(jsSinCom));
check('JS: materias respeta override por etapa',
    /function materiasPermitidas/.test(jsSinCom)
    && /materiasPermitidas\(config, etapa, id, def\)/.test(jsSinCom)
    && /materiasPermitidas\(cfg, state\.etapa, id, def\)/.test(jsSinCom)
    && /materiasPermitidas\(config, etapa, lineaId, ldef\)/.test(jsSinCom));
check('JS: fallback de copy sin pack ni pegar',
    /Elegí un kit para ver el detalle\./.test(jsSinCom)
    && /Listas para usar/.test(jsSinCom)
    && !/Listas para pegar/.test(jsSinCom) && !/Elegí un pack/.test(jsSinCom));
check('PHP: render pasos 2/3 con títulos y ayuda',
    /mu-v2-step-title/.test(phpSinCom) && /mu-v2-step-help/.test(phpSinCom)
    && /paso2_titulo/.test(phpSinCom) && /paso3_titulo/.test(phpSinCom)
    && /paso3_ayuda/.test(phpSinCom));
check('PHP: preview envuelto en .mu-v2-preview-wrap sin nota',
    /mu-v2-preview-wrap/.test(phpSinCom) && /data-mu-v2-preview/.test(phpSinCom));
check('PHP/JS/CSS sin preview_nota ni .mu-v2-nota',
    !/preview_nota/.test(phpSinCom) && !/mu-v2-nota/.test(phpSinCom)
    && !/preview_nota/.test(jsSinCom) && !/mu-v2-nota/.test(jsSinCom)
    && !/mu-v2-nota/.test(cssSinCom));
check('PHP: stepper con 3 botones data-paso, círculo y píldora',
    /mu-v2-steps/.test(phpSinCom)
    && /data-paso=/.test(phpSinCom)
    && /mu-v2-step-num/.test(phpSinCom)
    && /mu-v2-step-pill/.test(phpSinCom)
    && /paso_1/.test(phpSinCom) && /paso_2/.test(phpSinCom) && /paso_3/.test(phpSinCom)
    && /aria-current="step"/.test(php));
check('PHP: wrappers de pasos 1/2/3 y botones Siguiente',
    /id="mu-v2-paso-1"/.test(php) && /id="mu-v2-paso-2"/.test(php)
    && /id="mu-v2-body"/.test(php)
    && /id="mu-v2-paso1-next"/.test(php) && /id="mu-v2-paso2-next"/.test(php)
    && /mu-v2-paso1-acciones/.test(php));
check('PHP: paso 2 con fieldset, cards solo título y detalle de pack',
    /class="mu-v2-paso mu-v2-paso-2"/.test(php)
    && /id="mu-v2-pack-detalle"/.test(php)
    && !/mu-v2-etapa-copy/.test(php));
check('PHP: etapas con 3 niveles y A medida separado como Kit a medida',
    /mu-v2-etapa--elegir/.test(phpSinCom) && /data-etapa="elegir"/.test(phpSinCom)
    && /'elegir' === \$slug/.test(phpSinCom)
    && /'elegir_label'\s*=>\s*'Kit a medida'/.test(phpSinCom)
    && /'label'\s*=>\s*'Kit a medida'/.test(phpSinCom));
check('PHP: cache-bust de assets v2 con filemtime y fallback',
    /filemtime\( \$js_path \)/.test(phpSinCom) && /filemtime\( \$css_path \)/.test(phpSinCom)
    && /MU_CORE_VERSION/.test(phpSinCom));
check('PHP: helper normaliza IDs y lo usan ids + handlers de ids',
    /function mu_etiquetas_v2_normalizar_ids\( \$valor \)/.test(phpSinCom)
    && /function mu_etiquetas_v2_ids\(\)[\s\S]*?return mu_etiquetas_v2_normalizar_ids\( get_option/.test(phpSinCom)
    && /function mu_etiquetas_v2_on_ids_change[\s\S]*?mu_etiquetas_v2_normalizar_ids\( \$old_value \)[\s\S]*?mu_etiquetas_v2_normalizar_ids\( \$value \)/.test(phpSinCom)
    && /function mu_etiquetas_v2_on_ids_change_add[\s\S]*?mu_etiquetas_v2_normalizar_ids\( \$value \)/.test(phpSinCom));
check('PHP: hooks delete_option purgan todo',
    /delete_option_mu_etiquetas_v2_modo/.test(phpSinCom)
    && /delete_option_mu_etiquetas_v2_ids/.test(phpSinCom)
    && /mu_etiquetas_v2_on_option_delete/.test(phpSinCom)
    && /mu_etiquetas_v2_purge_para_ids\( \[\], true \)/.test(phpSinCom));

check('CSS: v2 nace oculta y solo body.mu-v2-ready la muestra',
    /\.mu-v2 \{ display: none; \}/.test(cssSinCom)
    && /body\.mu-v2-ready \.mu-v2 \{ display: block; \}/.test(cssSinCom));
check('CSS: oculta v1 solo con body.mu-v2-ready',
    /body\.mu-v2-ready #mu-builder-container/.test(cssSinCom)
    && /body\.mu-v2-ready #mu-total-wrapper/.test(cssSinCom));
check('CSS: sticky total en móvil', /position: sticky/.test(cssSinCom) && /bottom: 8px/.test(cssSinCom));
check('CSS: botones >=44px y foco visible',
    /width: 44px;[\s\S]*height: 44px;/.test(cssSinCom)
    && /focus-visible/.test(cssSinCom)
    && /min-height: 44px/.test(cssSinCom));
check('CSS: hidden vence a los display de botones/total',
    /\.mu-v2 \[hidden\],\s*\nbody\.mu-v2-detalle \.mu-v2-volver-wrap \[hidden\] \{ display: none !important; \}/.test(cssSinCom));
check('CSS: reduced motion', /prefers-reduced-motion/.test(cssSinCom));
check('CSS: una columna en móvil', /grid-template-columns: 1fr/.test(cssSinCom));
check('CSS: scopeado bajo .mu-v2 / body.mu-v2-ready (sin selectores v1 sueltos)',
    /\.mu-v2/.test(cssSinCom) && !/^\s*#mu-builder-container\s*\{/m.test(cssSinCom));

const reglasCss = [];
const reRegla = /([^{}]+)\{([^{}]*)\}/g;
let mr;
while ((mr = reRegla.exec(cssSinCom))) {
    const sel = mr[1].trim();
    if (!sel || sel.charAt(0) === '@') { continue; }
    reglasCss.push({ sel, decl: mr[2], partes: sel.split(',').map((s) => s.trim()) });
}
const fontPequenos = [];
reglasCss.forEach((r) => {
    const fm = r.decl.match(/font-size:\s*(\d+(?:\.\d+)?)px/);
    if (!fm) { return; }
    if (Number(fm[1]) < 16 && r.partes.some((p) => p.indexOf('.mu-v2') !== -1)) {
        fontPequenos.push(r.sel + '=' + fm[1] + 'px');
    }
});
check('CSS: todo font-size de v2/volver >= 16px',
    fontPequenos.length === 0, fontPequenos.join('; '));

const selectoresSueltos = [];
reglasCss.forEach((r) => {
    r.partes.forEach((p) => {
        if (/\.mu-v2-(volver-wrap|btn-volver|btn-reset|volver-aviso)\b/.test(p)
            && !/^body\.mu-v2-detalle\s+/.test(p)) {
            selectoresSueltos.push(p);
        }
    });
});
check('CSS: selectores del retorno scopeados bajo body.mu-v2-detalle',
    selectoresSueltos.length === 0, selectoresSueltos.join('; '));
check('CSS: hidden y foco incluyen el scope detalle',
    /body\.mu-v2-detalle \.mu-v2-volver-wrap \[hidden\]/.test(cssSinCom)
    && /body\.mu-v2-detalle \.mu-v2-volver-wrap :focus-visible/.test(cssSinCom));
check('CSS: tokens de marca reemplazan acento violeta',
    /--v2-accent:\s*var\(--primario, #2B9FCF\)/.test(cssSinCom)
    && /--v2-accent-soft:\s*#eef6fc/.test(cssSinCom)
    && /--v2-highlight:\s*var\(--secundario, #FFD77A\)/.test(cssSinCom)
    && /--v2-ink:\s*var\(--texto, #277292\)/.test(cssSinCom)
    && !/--mu-builder-accent/.test(cssSinCom));
check('CSS: etapas 3 columnas desktop y 1 columna móvil',
    /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/.test(cssSinCom)
    && /grid-template-columns: 1fr/.test(cssSinCom));
check('CSS: A medida es botón secundario punteado',
    /\.mu-v2-etapa--elegir[\s\S]*?dashed/.test(cssSinCom));
check('CSS: nombre reestilizado como tarjeta y foco azul',
    /body\.mu-v2-ready #mu-nombre-container \{[\s\S]*?border: 2px solid var\(--v2-line\)/.test(cssSinCom)
    && /body\.mu-v2-ready #mu-nombre-container :focus-visible/.test(cssSinCom));
check('CSS: detalles con chevron y cuerpo claro',
    /\.mu-v2-options-summary::after/.test(cssSinCom) && /content: '▾'/.test(cssSinCom)
    && /\.mu-v2-options-body[\s\S]*?background: #f7fbfd/.test(cssSinCom));
check('CSS: disabled con opacidad 0.4', /\.mu-v2-btn-sec:disabled[\s\S]*?opacity: 0\.4/.test(cssSinCom));
check('CSS: stepper oculto por defecto y visible en ready/detalle',
    /\.mu-v2-steps \{ display: none; \}/.test(cssSinCom)
    && /body\.mu-v2-ready \.mu-v2-steps,\s*\nbody\.mu-v2-detalle \.mu-v2-steps \{ display: flex; \}/.test(cssSinCom));
check('CSS: stepper con círculo, píldora activa, done y bloqueado',
    /\.mu-v2-step-num[\s\S]*?width: 40px;[\s\S]*?height: 40px;[\s\S]*?border: 2px solid/.test(cssSinCom)
    && /\.mu-v2-step-btn\.is-active \.mu-v2-step-num \{ display: none; \}/.test(cssSinCom)
    && /\.mu-v2-step-btn\.is-active \.mu-v2-step-pill \{ display: inline-flex; \}/.test(cssSinCom)
    && /\.mu-v2-step-btn\.is-done \.mu-v2-step-num/.test(cssSinCom)
    && /\.mu-v2-step-btn:disabled/.test(cssSinCom)
    && /\.mu-v2-step-connector/.test(cssSinCom));
check('CSS: visibilidad controlada por paso y nombre oculto en 2/3',
    /body\.mu-v2-ready\.mu-v2-paso-1 #mu-v2-paso-1/.test(cssSinCom)
    && /body\.mu-v2-ready\.mu-v2-paso-2 #mu-v2-paso-2/.test(cssSinCom)
    && /body\.mu-v2-ready\.mu-v2-paso-3 #mu-v2-body/.test(cssSinCom)
    && /body\.mu-v2-ready\.mu-v2-paso-1 #mu-nombre-container \{ display: block; \}/.test(cssSinCom)
    && /body\.mu-v2-detalle #mu-nombre-container \{ display: none !important; \}/.test(cssSinCom));
check('CSS: CTA oculta en pasos 1/2 y visible en Paso 3/detalle',
    /body\.mu-v2-ready\.mu-v2-paso-1 \.single_add_to_cart_button/.test(cssSinCom)
    && /body\.mu-v2-ready\.mu-v2-paso-2 \.single_add_to_cart_button/.test(cssSinCom));
check('CSS: bloque de detalle de pack y botón primario >=44px',
    /\.mu-v2-pack-detalle/.test(cssSinCom)
    && /\.mu-v2-pack-copy/.test(cssSinCom)
    && /\.mu-v2-btn-pri/.test(cssSinCom)
    && /\.mu-v2-btn-pri:disabled[\s\S]*?opacity: 0\.4/.test(cssSinCom));
check('CSS: tarjetas de etapa centradas y uniformes',
    /\.mu-v2-etapa \{[\s\S]*?align-items: center;[\s\S]*?justify-content: center;[\s\S]*?text-align: center;/.test(cssSinCom)
    && /\.mu-v2-etapa \{[\s\S]*?min-height: 88px;/.test(cssSinCom)
    && /\.mu-v2-etapa\.active \.mu-v2-etapa-titulo \{ color: var\(--v2-accent\); \}/.test(cssSinCom));
check('CSS: botón primario centrado, píldora, ancho completo y sombra',
    /\.mu-v2-btn-pri[\s\S]*?width: 100%;[\s\S]*?border-radius: 999px;[\s\S]*?box-shadow:/.test(cssSinCom)
    && /\.mu-v2-btn-pri:disabled[\s\S]*?box-shadow: none;/.test(cssSinCom));
check('CSS: stepper circular con borde de acento y hover de relleno',
    /\.mu-v2-step \{[\s\S]*?width: 44px;[\s\S]*?height: 44px;[\s\S]*?border: 2px solid var\(--v2-accent\);[\s\S]*?border-radius: 999px;[\s\S]*?background: #fff;/.test(cssSinCom)
    && /\.mu-v2-step:hover:not\(:disabled\) \{[\s\S]*?background: var\(--v2-accent\);[\s\S]*?color: #fff;/.test(cssSinCom));
check('CSS: summary de opciones en píldora centrado con chevron',
    /\.mu-v2-options-summary \{[\s\S]*?justify-content: center;[\s\S]*?border-radius: 999px;/.test(cssSinCom)
    && /\.mu-v2-options-summary::after/.test(cssSinCom));
check('CSS: sin estilos de uso ni medida de línea',
    !/\.mu-v2-line-uso/.test(cssSinCom) && !/\.mu-v2-line-medida/.test(cssSinCom));
check('CSS: detalle de kit con título 18px y descripción muted',
    /\.mu-v2-pack-copy[\s\S]*?font-size: 18px;/.test(cssSinCom)
    && /\.mu-v2-pack-descripcion \{ color: var\(--v2-muted\); \}/.test(cssSinCom));
check('CSS: tokens y foco incluyen el stepper fuera de .mu-v2',
    /\.mu-v2-steps,\s*\nbody\.mu-v2-ready #mu-nombre-container/.test(cssSinCom)
    && /\.mu-v2-steps :focus-visible/.test(cssSinCom)
    && !/\.mu-v2-nota/.test(cssSinCom));

/* ==================== 10. Config PHP vs fixture ==================== */
console.log('== Config PHP vs fixture ==');
const harnessPhp = path.join(RAIZ, 'tests/etiquetas-v2-config.php');
const phpRun = spawnSync('php', [harnessPhp], { encoding: 'utf8' });
if (phpRun.error && phpRun.error.code === 'ENOENT') {
    console.log('  SKIP config PHP: php no esta disponible en PATH');
} else {
    check('harness PHP corre sin error', phpRun.status === 0, String(phpRun.stderr || '').slice(0, 200));
    let cfgPhp = null;
    try { cfgPhp = JSON.parse(phpRun.stdout || ''); } catch (e) { cfgPhp = null; }
    check('harness PHP devuelve JSON valido',
        !!cfgPhp && typeof cfgPhp === 'object', String(phpRun.stdout || '').slice(0, 120));
    if (cfgPhp) {
        const lineasPhp = cfgPhp.lineas || {};
        const lineasOk = Object.keys(V2_CONFIG.lineas).every((id) => {
            const f = V2_CONFIG.lineas[id];
            const p = lineasPhp[id];
            return !!p
                && p.item === f.item
                && p.unidades === f.unidades
                && p.material_default === f.material_default
                && !!p.corte === !!f.corte
                && !!p.materias === !!f.materias;
        });
        check('config PHP lineas[].item/unidades/material_default/corte/materias = fixture', lineasOk);

        const etapasPhp = cfgPhp.etapas || {};
        const etapasOk = Object.keys(V2_CONFIG.etapas).every((slug) => {
            const fPreset = V2_CONFIG.etapas[slug].lineas || {};
            const pPreset = (etapasPhp[slug] && etapasPhp[slug].lineas) || {};
            if (Object.keys(fPreset).sort().join(',') !== Object.keys(pPreset).sort().join(',')) {
                return false;
            }
            return Object.keys(fPreset).every((id) => {
                const f = fPreset[id];
                const p = pPreset[id] || {};
                return !!p.activa === !!f.activa
                    && Number(p.qty) === Number(f.qty)
                    && Number(p.min) === Number(f.min)
                    && p.material === f.material
                    && JSON.stringify(p.hint) === JSON.stringify(f.hint);
            });
        });
        check('config PHP etapas[slug].lineas[id] activa/qty/min/material/hint = fixture', etapasOk);

        const textosOk = Object.keys(V2_CONFIG.textos).every((k) => (
            cfgPhp.textos && cfgPhp.textos[k] === V2_CONFIG.textos[k]
        ));
        check('config PHP textos = fixture', textosOk);

        const etapasCopyOk = Object.keys(V2_CONFIG.etapas).every((slug) => {
            const f = V2_CONFIG.etapas[slug];
            const p = etapasPhp[slug] || {};
            if (p.label !== f.label || p.pack_titulo !== f.pack_titulo
                || p.pack_descripcion !== f.pack_descripcion || p.sugerencia !== f.sugerencia) {
                return false;
            }
            const fPreset = f.lineas || {};
            const pPreset = p.lineas || {};
            return Object.keys(fPreset).every((id) => (pPreset[id] || {}).titulo === fPreset[id].titulo
                && !!(pPreset[id] || {}).materias === !!fPreset[id].materias);
        });
        check('config PHP etapas label/pack_titulo/pack_descripcion/sugerencia/titulos/materias = fixture', etapasCopyOk);

        const lineasCopyOk = Object.keys(V2_CONFIG.lineas).every((id) => {
            const f = V2_CONFIG.lineas[id];
            const p = lineasPhp[id] || {};
            return p.presentacion === f.presentacion
                && p.uso === f.uso
                && p.medida === f.medida
                && p.material_fijo === f.material_fijo
                && p.titulo_default === f.titulo_default;
        });
        check('config PHP lineas presentacion/uso/medida/material_fijo = fixture', lineasCopyOk);

        const cfgTxt = JSON.stringify(cfgPhp);
        check('config v2 sin 2x1.5, /u, opt., Elegir yo ni asistente',
            !/2x1\.5/.test(cfgTxt) && !/\/u\b/.test(cfgTxt) && !/opt\./.test(cfgTxt)
            && !/Elegir yo/.test(cfgTxt) && !/asistente/i.test(cfgTxt));
        check('config v2 sin preview_nota y con títulos sin prefijo de paso',
            !Object.prototype.hasOwnProperty.call(cfgPhp.textos, 'preview_nota')
            && cfgPhp.textos.paso1_titulo === 'Escribí el nombre'
            && cfgPhp.textos.paso2_titulo === 'Elegí el kit'
            && cfgPhp.textos.paso3_titulo === 'Revisá tu kit'
            && cfgPhp.textos.sin_etapa === 'Elegí un kit para ver el detalle.');
        check('config v2 incluye claves nuevas de pasos y opciones',
            ['paso_1', 'paso_2', 'paso_3', 'siguiente', 'paso1_titulo', 'paso1_label',
                'paso1_ayuda', 'paso2_titulo', 'paso3_titulo', 'paso3_ayuda', 'sin_lineas',
                'elegir_label', 'elegir_copy', 'materias_placeholder', 'sugerir_materias',
                'opciones_material_corte', 'opciones_material_corte_materias',
                'opciones_corte', 'opciones_materias', 'opciones_material']
                .every((k) => typeof cfgPhp.textos[k] === 'string' && cfgPhp.textos[k].length > 0));
        check('config v2 elegir label y etapa son Kit a medida',
            cfgPhp.textos.elegir_label === 'Kit a medida'
            && cfgPhp.etapas.elegir.label === 'Kit a medida'
            && cfgPhp.etapas.elegir.pack_titulo === 'Kit a medida'
            && cfgPhp.etapas.elegir.pack_descripcion === 'Elegís cada etiqueta a mano.');
    }
}

/* ==================== Resultado ==================== */
console.log('');
if (fallos > 0) {
    console.log('ETIQUETAS V2 FALLA (' + fallos + '/' + hechos + ' checks)');
    process.exit(1);
}
console.log('ETIQUETAS V2 OK (' + hechos + ' checks)');