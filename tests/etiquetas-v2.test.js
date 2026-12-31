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
        preview_placeholder: 'Tu nombre',
        preview_nota: 'Este nombre va en todas las etiquetas del pedido.',
        sin_variacion: 'Elegí el formato (Impresas) para armar tu kit.',
        corte_label: 'Ya cortadas y listas para pegar',
        materias_label: 'Imprimir materias',
        promo_par: '2da plancha al 50%',
        ahorro: 'Ahorrás %s con la promo 2x1.5'
    },
    etapas: {
        jardin: {
            label: 'Jardín',
            card_copy: 'mochila, vasitos, lonchera, ropa',
            sugerencia: 'La mayoría de las familias de jardín también etiqueta la mochila y los útiles.',
            lineas: {
                cuadernos: { titulo: 'Tapers, vasos y lonchera', material: 'vinilo', activa: true, qty: 1, min: 1, hint: [12, 24] },
                ropa_premium: { titulo: 'Ropa clara y oscura', material: null, activa: true, qty: 2, min: 2, hint: [10, 25] },
                lapices: { titulo: 'Lápices y crayones', material: 'papel', activa: false, qty: 0, min: 1, hint: [0, 30] },
                surtidas: { titulo: 'Surtidas para útiles y mochila', material: 'papel', activa: false, qty: 0, min: 1, hint: [0, 40] },
                tela: { titulo: 'Mochila y campera', material: null, activa: false, qty: 0, min: 1, hint: [0, 5] },
                ropa_clara: { titulo: 'Ropa clara', material: null, activa: false, qty: 0, min: 1, hint: [0, 10] }
            }
        },
        primaria: {
            label: 'Primaria',
            card_copy: 'cuadernos, lápices, cartuchera',
            sugerencia: 'La mayoría de las familias de primaria también etiqueta la ropa y la mochila.',
            sugerir_materias: true,
            lineas: {
                cuadernos: { titulo: 'Cuadernos y carpetas (materias opt.)', material: 'papel', activa: true, qty: 1, min: 1, hint: [6, 12] },
                lapices: { titulo: 'Lápices, crayones y fibras', material: 'papel', activa: true, qty: 1, min: 1, hint: [30, 60] },
                surtidas: { titulo: 'Surtidas para útiles y botella', material: 'vinilo', activa: true, qty: 1, min: 1, hint: [40, 80] },
                ropa_premium: { titulo: 'Ropa', material: null, activa: false, qty: 0, min: 1, hint: [0, 20] },
                tela: { titulo: 'Mochila y campera', material: null, activa: false, qty: 0, min: 1, hint: [0, 5] }
            }
        },
        secundaria: {
            label: 'Secundaria',
            card_copy: 'cuadernos, lapiceras, botella',
            sugerencia: 'La mayoría de las familias de secundaria también etiqueta la ropa y los lápices.',
            sugerir_materias: true,
            lineas: {
                cuadernos: { titulo: 'Cuadernos y carpetas (materias opt.)', material: 'papel', activa: true, qty: 1, min: 1, hint: [12, 24] },
                surtidas: { titulo: 'Surtidas para lápices, lapiceras y botella', material: 'vinilo', activa: true, qty: 1, min: 1, hint: [40, 80] },
                lapices: { titulo: 'Lápices, crayones y fibras', material: 'papel', activa: false, qty: 0, min: 1, hint: [0, 30] },
                ropa_premium: { titulo: 'Ropa', material: null, activa: false, qty: 0, min: 1, hint: [0, 10] }
            }
        },
        elegir: { label: 'Elegir yo', card_copy: 'Armá tu kit a medida con todas las opciones', sugerencia: '', lineas: {} }
    },
    lineas: {
        cuadernos: {
            item: 'plancha_cuadernos', unidades: 12,
            materiales: { papel: [], vinilo: ['vinilo'] }, material_default: 'papel',
            corte: true, corte_default: true, materias: true,
            medida: '6,5 × 3,5 cm', uso: 'Cuadernos, carpetas, tapers, vasos, lonchera',
            presentacion: 'Etiquetas 6,5 × 3,5 cm con espacio para datos',
            titulo_default: 'Cuadernos y carpetas', saving_label: 'etiquetas de cuadernos'
        },
        surtidas: {
            item: 'plancha_surtidas', unidades: 40,
            materiales: { papel: [], vinilo: ['vinilo'] }, material_default: 'papel',
            corte: true, corte_default: true, materias: false,
            medida: 'Medidas surtidas', uso: 'Útiles, mochila, botella, cartuchera',
            presentacion: '40u mix: 5 de 5×3, 14 de 5×2, 9 de 5×1, 12 mini de 5×0,4',
            titulo_default: 'Surtidas para útiles', saving_label: 'etiquetas surtidas'
        },
        lapices: {
            item: 'plancha_lapices', unidades: 30, mitades: 2,
            materiales: { papel: [] }, material_default: 'papel',
            corte: true, corte_default: true, materias: false,
            medida: '3,5 × 3 cm', uso: 'Lápices, crayones, fibras, lapiceras',
            presentacion: '30 u. de 3,5 × 3 cm; nombre doble para ambas caras',
            titulo_default: 'Lápices y crayones', saving_label: 'etiquetas para lápices'
        },
        ropa_premium: {
            item: 'plancha_ropa_oscura', unidades: 5, materiales: [], material_fijo: 'Transfer premium',
            corte: false, corte_default: false, materias: false,
            medida: '44 × 18 mm', uso: 'Ropa de algodón clara u oscura',
            presentacion: '5u 44 × 18 mm, base blanca, algodón claro u oscuro, más resistente',
            titulo_default: 'Ropa clara y oscura', saving_label: 'etiquetas de ropa'
        },
        ropa_clara: {
            item: 'plancha_ropa_clara', unidades: 5, materiales: [], material_fijo: 'Transfer clara',
            corte: false, corte_default: false, materias: false,
            medida: '44 × 18 mm', uso: 'Ropa de algodón clara',
            presentacion: '5u 44 × 18 mm, base transparente, algodón claro',
            titulo_default: 'Ropa clara', saving_label: 'etiquetas de ropa'
        },
        tela: {
            item: 'plancha_tela_sintetica', unidades: 5, materiales: [], material_fijo: 'Tela sintética',
            corte: false, corte_default: false, materias: false,
            medida: '48 × 19 mm', uso: 'Mochila, campera, cartuchera',
            presentacion: '5u 48 × 19 mm, mochila/campera/cartuchera, coser o pegar',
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
['unidadesVisibles', 'resumenCantidad', 'textoHint', 'ahorroLinea', 'previewNombre',
    'escaparHtml', 'patchSubmitJson', 'presetEtapaAEstado', 'snapshotDesdeLineas',
    'calcularTotales', 'mapearEstadoMu', 'necesitaResetV1'].forEach((fn) => {
    check('expone puro.' + fn, typeof puro[fn] === 'function');
});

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
check('materias con texto -> activo + texto',
    snapTodas.items.plancha_cuadernos.extras.materias.active === true
    && snapTodas.items.plancha_cuadernos.extras.materias.textValue === 'Matemática\nLengua');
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
check('materias con texto se envía activo',
    puro.snapshotDesdeLineas('jardin', conMaterias, V2_CONFIG).items.plancha_cuadernos.extras.materias.active === true);
check('materias con solo espacios/vacío NO se envía activo',
    puro.snapshotDesdeLineas('jardin', sinTexto, V2_CONFIG).items.plancha_cuadernos.extras.materias.active === false
    && puro.snapshotDesdeLineas('jardin', sinTexto, V2_CONFIG).items.plancha_cuadernos.extras.materias.textValue === '');
check('vaciar el texto quita el extra activo',
    puro.snapshotDesdeLineas('jardin', Object.assign({}, sinTexto, {
        cuadernos: Object.assign({}, estadosLineas.cuadernos, { materias: true, textoMaterias: '' })
    }), V2_CONFIG).items.plancha_cuadernos.extras.materias.active === false);

/* ==================== 4. Unidades visibles ==================== */
console.log('== Unidades visibles ==');
check('cuadernos 1 plancha = 12u', puro.unidadesVisibles(V2_CONFIG.lineas.cuadernos, 1) === 12);
check('cuadernos 2 planchas = 24u', puro.unidadesVisibles(V2_CONFIG.lineas.cuadernos, 2) === 24);
check('surtidas 1 plancha = 40u', puro.unidadesVisibles(V2_CONFIG.lineas.surtidas, 1) === 40);
check('lapices 1 plancha = 30u / 60 mitades',
    puro.unidadesVisibles(V2_CONFIG.lineas.lapices, 1) === 30
    && /60 mitades/.test(puro.resumenCantidad(V2_CONFIG.lineas.lapices, 1)),
    puro.resumenCantidad(V2_CONFIG.lineas.lapices, 1));
check('ropa 2 planchas = 10 etiquetas',
    puro.unidadesVisibles(V2_CONFIG.lineas.ropa_premium, 2) === 10
    && /2 planchas = 10 etiquetas/.test(puro.resumenCantidad(V2_CONFIG.lineas.ropa_premium, 2)));
check('tela 5u / ropa clara 5u',
    puro.unidadesVisibles(V2_CONFIG.lineas.tela, 1) === 5
    && puro.unidadesVisibles(V2_CONFIG.lineas.ropa_clara, 1) === 5);
check('hint 12-24', puro.textoHint({ hint: [12, 24] }) === 'Sugerido: 12 a 24 etiquetas');
check('hint opcional 0-30', puro.textoHint({ hint: [0, 30] }) === 'Sugerido: hasta 30 etiquetas');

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
const conMatSnap = puro.snapshotDesdeLineas('jardin', conMaterias, V2_CONFIG);
const sinMatSnap = puro.snapshotDesdeLineas('jardin', sinTexto, V2_CONFIG);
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
check('reverso conserva materias y corte/vinilo',
    revTodas.lineas.cuadernos.materias === true
    && revTodas.lineas.cuadernos.textoMaterias === 'Matemática\nLengua'
    && revTodas.lineas.cuadernos.corte === false
    && revTodas.lineas.surtidas.material === 'vinilo');

check('Super Pack no es representable',
    puro.mapearEstadoMu({ mode: 'super_pack', items: {}, packQty: 1, packRopa: {} }, V2_CONFIG, 'jardin').ok === false);
check('Elegir Cant. (mode custom) no es representable',
    puro.mapearEstadoMu({
        mode: 'personalizar',
        items: { plancha_cuadernos: { qty: 1, extras: { corte: { active: true, mode: 'custom', qty: 1 } } } },
        packQty: 0, packRopa: {}
    }, V2_CONFIG, 'jardin').ok === false);
check('materias activas sin texto no son representables',
    puro.mapearEstadoMu({
        mode: 'personalizar',
        items: { plancha_cuadernos: { qty: 1, extras: { materias: { active: true, mode: 'all', qty: 1, isText: true, textValue: '  ' } } } },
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
check('JS: Ver y ajustar / Volver al asistente / Reiniciar',
    /Ver y ajustar|ver_ajustar/.test(js) && /Volver al asistente|volver/.test(js) && /Reiniciar kit/.test(js));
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
    }
}

/* ==================== Resultado ==================== */
console.log('');
if (fallos > 0) {
    console.log('ETIQUETAS V2 FALLA (' + fallos + '/' + hechos + ' checks)');
    process.exit(1);
}
console.log('ETIQUETAS V2 OK (' + hechos + ' checks)');