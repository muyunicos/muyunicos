/**
 * Addon Etiquetas v2 — Capa guiada por etapa sobre la v1 (MU).
 *
 * - Preview del nombre en vivo (escapa por textContent, máx. 25)
 * - Tarjetas de etapa (Jardín / Primaria / Secundaria / Elegir yo)
 * - Checklist editable + "Sumar más etiquetas" + opciones de línea
 * - Adapter con v1: resetStateGlobal -> restoreState(snapshot) -> calculate()
 * - Total/ahorro desde #mu-final-price y la fórmula real de v1
 * - Estados de formato/variación, "Ver y ajustar" / "Volver al asistente"
 * - Patch de submit: raw_data.source = 'v2', raw_data.preset = etapa
 *
 * Depende de: MU (addon-etiquetas.js), MU_Config, muEtiquetasData, MU_V2_Config.
 */
(function (global) {
    'use strict';

    var VERSION = '1.0.0';

    // ========================================================================
    // 1. PUROS (testeables en Node sin DOM)
    // ========================================================================

    function calcCost(qty, price) {
        return (Math.floor(qty / 2) * (price * 1.5)) + ((qty % 2) * price);
    }

    function aEntero(valor, defecto) {
        var n = parseInt(valor, 10);
        return isNaN(n) ? (defecto || 0) : n;
    }

    function claveMaterial(def) {
        if (!def || !def.materiales) { return null; }
        for (var k in def.materiales) {
            if (Object.prototype.hasOwnProperty.call(def.materiales, k)) { return k; }
        }
        return null;
    }

    function materialDefault(def, presetLine) {
        if (presetLine && presetLine.material) { return presetLine.material; }
        if (def && def.material_default) { return def.material_default; }
        return claveMaterial(def);
    }

    function materiasPermitidas(config, etapa, lineaId, def) {
        if (!def || !def.materias) { return false; }
        var preset = config && config.etapas && config.etapas[etapa] && config.etapas[etapa].lineas;
        var p = (preset && Object.prototype.hasOwnProperty.call(preset, lineaId)) ? preset[lineaId] : null;
        if (p && p.materias === false) { return false; }
        return true;
    }

    function lineaEstadoInicial(presetLine, def) {
        var min = Math.max(1, aEntero(presetLine && presetLine.min, 1));
        var activa = !!(presetLine && presetLine.activa);
        var qty = activa ? Math.max(min, aEntero(presetLine && presetLine.qty, 1)) : 0;
        var corteDefault = false;
        if (def && def.corte) {
            corteDefault = (presetLine && presetLine.corte_default !== undefined)
                ? !!presetLine.corte_default
                : !!def.corte_default;
        }
        return {
            activa: activa,
            qty: qty,
            min: min,
            material: materialDefault(def, presetLine),
            corte: corteDefault,
            materias: !!(presetLine && presetLine.materias),
            textoMaterias: ''
        };
    }

    function presetEtapaAEstado(etapa, config) {
        var salida = {};
        if (!config || !config.etapas || !config.etapas[etapa]) { return salida; }
        var preset = config.etapas[etapa].lineas || {};
        for (var id in preset) {
            if (!Object.prototype.hasOwnProperty.call(preset, id)) { continue; }
            var def = config.lineas && config.lineas[id];
            salida[id] = lineaEstadoInicial(preset[id], def);
        }
        return salida;
    }

    function snapshotDesdeLineas(etapa, lineasEstado, config) {
        var snap = { mode: 'personalizar', items: {}, packQty: 0, packRopa: {} };
        if (!etapa || etapa === 'elegir' || !config || !config.etapas || !config.etapas[etapa]) {
            return snap;
        }
        var preset = config.etapas[etapa].lineas || {};
        for (var id in preset) {
            if (!Object.prototype.hasOwnProperty.call(preset, id)) { continue; }
            var st = lineasEstado && lineasEstado[id];
            if (!st || !st.activa) { continue; }
            var def = config.lineas && config.lineas[id];
            if (!def || !def.item) { continue; }
            var qty = Math.max(0, aEntero(st.qty, 0));
            if (qty <= 0) { continue; }
            var extras = {};

            if (def.corte) {
                extras.corte = { active: !!st.corte, mode: 'all', qty: qty, isText: false, textValue: '' };
            }

            if (def.materiales && Object.prototype.hasOwnProperty.call(def.materiales, 'vinilo')) {
                extras.vinilo = {
                    active: st.material === 'vinilo',
                    mode: 'all',
                    qty: qty,
                    isText: false,
                    textValue: ''
                };
            }

            if (materiasPermitidas(config, etapa, id, def)) {
                var texto = (st.textoMaterias === null || st.textoMaterias === undefined) ? '' : String(st.textoMaterias);
                var activoMat = !!st.materias && texto.replace(/^\s+|\s+$/g, '') !== '';
                extras.materias = {
                    active: activoMat,
                    mode: 'all',
                    qty: qty,
                    isText: true,
                    textValue: activoMat ? texto : ''
                };
            }

            snap.items[def.item] = { qty: qty, extras: extras };
        }
        return snap;
    }

    function calcularTotales(snapshot, muConfig) {
        var base = Number(muConfig && muConfig.general && muConfig.general.precio_base_wc) || 0;
        var credito = Number(muConfig && muConfig.general && muConfig.general.precio_minimo_ref) || 0;
        var defs = (muConfig && muConfig.extras_definitions) || {};
        var items = (snapshot && snapshot.items) || {};
        var usado = 0;
        var usadoSinPromo = 0;
        var extrasCosto = 0;

        for (var k in items) {
            if (!Object.prototype.hasOwnProperty.call(items, k)) { continue; }
            var it = items[k];
            if (!it || !(it.qty > 0)) { continue; }
            var itemCfg = muConfig && muConfig.items && muConfig.items[k];
            if (!itemCfg) { continue; }
            var precio = Number(itemCfg.precio) || 0;
            usado += calcCost(it.qty, precio);
            usadoSinPromo += it.qty * precio;
            if (it.extras) {
                for (var ek in it.extras) {
                    if (!Object.prototype.hasOwnProperty.call(it.extras, ek)) { continue; }
                    var ex = it.extras[ek];
                    if (!ex || !ex.active) { continue; }
                    var d = defs[ek];
                    if (!d) { continue; }
                    if (d.type === 'fixed_price') {
                        extrasCosto += Number(d.precio) || 0;
                    } else if (ex.qty > 0) {
                        extrasCosto += ex.qty * (Number(d.precio) || 0);
                    }
                }
            }
        }

        var excedente = Math.max(0, usado - credito);
        var total = base + excedente + extrasCosto;
        var excedenteSin = Math.max(0, usadoSinPromo - credito);
        var totalSinPromo = base + excedenteSin + extrasCosto;

        return {
            total: total,
            ahorro: Math.max(0, totalSinPromo - total),
            usado: usado,
            usadoSinPromo: usadoSinPromo,
            extrasCosto: extrasCosto,
            base: base,
            credito: credito
        };
    }

    function ahorroLinea(qty, precio) {
        qty = Math.max(0, aEntero(qty, 0));
        precio = Number(precio) || 0;
        return Math.floor(qty / 2) * precio * 0.5;
    }

    function unidadesVisibles(lineDef, qty) {
        var u = Number(lineDef && lineDef.unidades) || 0;
        return Math.max(0, aEntero(qty, 0)) * u;
    }

    function planchasTxt(n) {
        n = Math.max(0, aEntero(n, 0));
        return n === 1 ? '1 plancha' : n + ' planchas';
    }

    function resumenCantidad(lineDef, qty) {
        qty = Math.max(0, aEntero(qty, 0));
        var u = unidadesVisibles(lineDef, qty);
        var etiquetas = u === 1 ? 'etiqueta' : 'etiquetas';
        var txt = (qty === 1 ? '1 plancha trae ' : qty + ' planchas traen ')
            + u + ' ' + etiquetas;
        if (lineDef && lineDef.mitades && qty > 0) {
            var mitades = u * Number(lineDef.mitades);
            txt += ' · ' + mitades + (mitades === 1 ? ' mitad' : ' mitades');
        }
        return txt;
    }

    function textoHint(presetLine, lineDef) {
        var hint = presetLine && presetLine.hint;
        if (!hint || !hint.length) { return ''; }
        var min = aEntero(hint[0], 0);
        var max = aEntero(hint[1], 0);
        var units = Math.max(1, aEntero(lineDef && lineDef.unidades, 1));
        var baseMin = Math.max(1, aEntero(presetLine && presetLine.min, 1));
        var minP = Math.max(baseMin, Math.ceil(min / units));
        var maxP = Math.max(minP, Math.ceil(max / units));
        if (min === 0) { return 'Sugerido: hasta ' + planchasTxt(maxP); }
        if (minP === maxP) { return 'Sugerido: ' + planchasTxt(minP); }
        return 'Sugerido: ' + minP + ' a ' + planchasTxt(maxP);
    }

    function sufijoPrecioExtra(key, config) {
        var conf = config || muCfg || (global && global.MU_Config);
        var defs = conf && conf.extras_definitions;
        var def = defs && defs[key];
        if (!def) { return ''; }
        return def.type === 'fixed_price' ? 'total' : 'por plancha';
    }

    function claveResumenOpciones(tieneMateriales, tieneCorte, tieneMaterias) {
        if (tieneMateriales && tieneCorte && tieneMaterias) { return 'opciones_material_corte_materias'; }
        if (tieneMateriales && tieneCorte) { return 'opciones_material_corte'; }
        if (tieneMateriales && tieneMaterias) { return 'opciones_material_corte_materias'; }
        if (tieneCorte) { return 'opciones_corte'; }
        if (tieneMateriales) { return 'opciones_material'; }
        if (tieneMaterias) { return 'opciones_materias'; }
        return '';
    }

    function textoUso(uso) {
        var s = (uso === null || uso === undefined) ? '' : String(uso);
        s = s.replace(/^\s+|\s+$/g, '');
        if (!s) { return ''; }
        return 'Para ' + s.charAt(0).toLowerCase() + s.slice(1);
    }

    function previewNombre(valor, max) {
        var v = (valor === null || valor === undefined) ? '' : String(valor);
        var tope = aEntero(max, 25) || 25;
        var chars = (typeof Array.from === 'function') ? Array.from(v) : v.split('');
        if (chars.length > tope) { v = chars.slice(0, tope).join(''); }
        return v.replace(/^\s+|\s+$/g, '');
    }

    function escaparHtml(texto) {
        return String(texto === null || texto === undefined ? '' : texto)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function patchSubmitJson(jsonStr, etapa) {
        try {
            var data = JSON.parse(jsonStr);
            if (!data || typeof data !== 'object' || Array.isArray(data)) { return jsonStr; }
            if (!data.raw_data || typeof data.raw_data !== 'object' || Array.isArray(data.raw_data)) {
                data.raw_data = {};
            }
            data.raw_data.source = 'v2';
            data.raw_data.preset = etapa || '';
            return JSON.stringify(data);
        } catch (e) {
            return jsonStr;
        }
    }

    function extraRepresentable(extraKey, extra, lineDef, qtyItem, permiteMaterias) {
        if (!extra || !extra.active) { return true; }
        if (extraKey === 'corte') {
            if (!lineDef.corte) { return false; }
            if (extra.mode && extra.mode !== 'all') { return false; }
            return aEntero(extra.qty, 0) === qtyItem;
        }
        if (extraKey === 'vinilo') {
            if (!(lineDef.materiales && Object.prototype.hasOwnProperty.call(lineDef.materiales, 'vinilo'))) { return false; }
            if (extra.mode && extra.mode !== 'all') { return false; }
            return aEntero(extra.qty, 0) === qtyItem;
        }
        if (extraKey === 'materias') {
            if (!permiteMaterias) { return false; }
            if (!extra.isText) { return false; }
            return String(extra.textValue || '').replace(/^\s+|\s+$/g, '') !== '';
        }
        return false;
    }

    function mapearEstadoMu(muState, config, etapaActual) {
        var fail = function (motivo) {
            return { ok: false, motivo: motivo || 'no_representable', etapa: null, lineas: {} };
        };
        if (!muState || typeof muState !== 'object') { return fail('sin_estado'); }
        if ((muState.mode || 'personalizar') !== 'personalizar') { return fail('modo_no_personalizar'); }
        if (!config || !config.lineas || !config.etapas) { return fail('sin_config'); }

        var itemToLinea = {};
        for (var lid in config.lineas) {
            if (!Object.prototype.hasOwnProperty.call(config.lineas, lid)) { continue; }
            var ld = config.lineas[lid];
            if (ld && ld.item) { itemToLinea[ld.item] = lid; }
        }

        var items = muState.items || {};
        var clavesItems = [];
        var lineIds = [];
        for (var k in items) {
            if (!Object.prototype.hasOwnProperty.call(items, k)) { continue; }
            if (!items[k] || !(items[k].qty > 0)) { continue; }
            if (!itemToLinea[k]) { return fail('item_desconocido'); }
            clavesItems.push(k);
            lineIds.push(itemToLinea[k]);
        }

        if (!clavesItems.length) {
            return { ok: true, motivo: '', etapa: null, lineas: {} };
        }

        function etapaContiene(slug) {
            var preset = config.etapas[slug] && config.etapas[slug].lineas;
            if (!preset) { return false; }
            for (var i = 0; i < lineIds.length; i++) {
                if (!Object.prototype.hasOwnProperty.call(preset, lineIds[i])) { return false; }
            }
            return true;
        }

        var etapa = null;
        if (etapaActual && etapaActual !== 'elegir' && config.etapas[etapaActual]) {
            if (!etapaContiene(etapaActual)) { return fail('linea_fuera_de_etapa'); }
            etapa = etapaActual;
        } else {
            for (var slug in config.etapas) {
                if (!Object.prototype.hasOwnProperty.call(config.etapas, slug) || slug === 'elegir') { continue; }
                if (etapaContiene(slug)) { etapa = slug; break; }
            }
            if (!etapa) { return fail('sin_etapa_compatible'); }
        }

        var preset = config.etapas[etapa].lineas || {};
        var out = {};
        for (var id in preset) {
            if (!Object.prototype.hasOwnProperty.call(preset, id)) { continue; }
            var p = preset[id];
            var def = config.lineas[id] || {};
            var min = Math.max(1, aEntero(p && p.min, 1));
            var corteDefault = def.corte
                ? ((p && p.corte_default !== undefined) ? !!p.corte_default : !!def.corte_default)
                : false;
            out[id] = {
                activa: false,
                qty: 0,
                min: min,
                material: materialDefault(def, p),
                corte: corteDefault,
                materias: false,
                textoMaterias: ''
            };
        }

        for (var i = 0; i < clavesItems.length; i++) {
            var itemKey = clavesItems[i];
            var lineaId = itemToLinea[itemKey];
            var st = items[itemKey];
            var ldef = config.lineas[lineaId];
            if (!out[lineaId]) { return fail('linea_fuera_de_etapa'); }
            var qtyItem = aEntero(st.qty, 0);
            var exts = st.extras || {};
            var permiteMat = materiasPermitidas(config, etapa, lineaId, ldef);

            for (var ek in exts) {
                if (!Object.prototype.hasOwnProperty.call(exts, ek)) { continue; }
                if (!extraRepresentable(ek, exts[ek], ldef, qtyItem, permiteMat)) {
                    return fail('extra_no_representable_' + ek);
                }
            }

            var estadoLinea = out[lineaId];
            estadoLinea.activa = true;
            estadoLinea.qty = Math.max(1, qtyItem);
            estadoLinea.corte = ldef.corte ? !!(exts.corte && exts.corte.active) : false;

            if (ldef.materiales && Object.prototype.hasOwnProperty.call(ldef.materiales, 'vinilo')) {
                estadoLinea.material = (exts.vinilo && exts.vinilo.active) ? 'vinilo' : 'papel';
            } else {
                estadoLinea.material = materialDefault(ldef, preset[lineaId]);
            }

            if (permiteMat) {
                estadoLinea.materias = !!(exts.materias && exts.materias.active);
                estadoLinea.textoMaterias = estadoLinea.materias ? String(exts.materias.textValue || '') : '';
            }
        }

        return { ok: true, motivo: '', etapa: etapa, lineas: out };
    }

    function necesitaResetV1(prevState, snapshot) {
        if (prevState) {
            if ((prevState.mode || 'personalizar') !== 'personalizar') { return true; }
            if (Number(prevState.packQty) > 0) { return true; }
            if (prevState.packRopa) {
                for (var rk in prevState.packRopa) {
                    if (Object.prototype.hasOwnProperty.call(prevState.packRopa, rk)
                        && prevState.packRopa[rk] && Number(prevState.packRopa[rk].qty) > 0) {
                        return true;
                    }
                }
            }
        }

        var prevItems = (prevState && prevState.items) || {};
        var nextItems = (snapshot && snapshot.items) || {};
        for (var k in prevItems) {
            if (!Object.prototype.hasOwnProperty.call(prevItems, k)) { continue; }
            var prevItem = prevItems[k];
            if (!prevItem || !(Number(prevItem.qty) > 0)) { continue; }
            var nextItem = nextItems[k];
            if (!nextItem || !(Number(nextItem.qty) > 0)) { return true; }

            var prevExtras = prevItem.extras || {};
            var nextExtras = nextItem.extras || {};
            for (var ek in prevExtras) {
                if (!Object.prototype.hasOwnProperty.call(prevExtras, ek)) { continue; }
                if (!Object.prototype.hasOwnProperty.call(nextExtras, ek)) { return true; }
            }
        }
        return false;
    }

    function paso1Valido(nombre) {
        var v = (nombre === null || nombre === undefined) ? '' : String(nombre);
        return v.replace(/^\s+|\s+$/g, '').length >= 2;
    }

    function paso2Valido(etapa, env) {
        if (!etapa || typeof etapa !== 'string') { return false; }
        if (env) {
            if (env.aplicable === false) { return false; }
            if (env.digital) { return false; }
            if (env.sinVariacion) { return false; }
            if (env.impresas === false) { return false; }
        }
        return true;
    }

    function paso3Valido(etapa, lineas) {
        if (!etapa) { return false; }
        if (etapa === 'elegir') { return true; }
        if (!lineas || typeof lineas !== 'object') { return false; }
        for (var id in lineas) {
            if (!Object.prototype.hasOwnProperty.call(lineas, id)) { continue; }
            var st = lineas[id];
            if (st && st.activa && aEntero(st.qty, 0) > 0) { return true; }
        }
        return false;
    }

    var puro = {
        calcCost: calcCost,
        unidadesVisibles: unidadesVisibles,
        resumenCantidad: resumenCantidad,
        textoHint: textoHint,
        sufijoPrecioExtra: sufijoPrecioExtra,
        claveResumenOpciones: claveResumenOpciones,
        textoUso: textoUso,
        materiasPermitidas: materiasPermitidas,
        ahorroLinea: ahorroLinea,
        previewNombre: previewNombre,
        escaparHtml: escaparHtml,
        patchSubmitJson: patchSubmitJson,
        presetEtapaAEstado: presetEtapaAEstado,
        snapshotDesdeLineas: snapshotDesdeLineas,
        calcularTotales: calcularTotales,
        mapearEstadoMu: mapearEstadoMu,
        necesitaResetV1: necesitaResetV1,
        paso1Valido: paso1Valido,
        paso2Valido: paso2Valido,
        paso3Valido: paso3Valido
    };

    // ========================================================================
    // 2. ESTADO Y REFERENCIAS DOM
    // ========================================================================

    var state = { paso: 1, etapa: null, lineas: {} };
    var inicializado = false;
    var modoDetalle = false;
    var necesitaResync = true;
    var variacionValida = null;
    var nombreV2Listo = false;
    var timerSinVar = null;

    var cfg = null;
    var muCfg = null;
    var panel = null;
    var avisoEl = null;
    var bodyEl = null;
    var checksEl = null;
    var masEl = null;
    var totalEl = null;
    var totalPriceEl = null;
    var ahorroEl = null;
    var verBtn = null;
    var previewNameEl = null;
    var stepsEl = null;
    var paso1Next = null;
    var paso2Next = null;
    var packDetalleEl = null;
    var origToggleBuilder = null;
    var origTransformName = null;

    function byId(id) {
        return global.document ? global.document.getElementById(id) : null;
    }

    function crear(tag, clase, texto) {
        var el = global.document.createElement(tag);
        if (clase) { el.className = clase; }
        if (texto !== null && texto !== undefined) { el.textContent = String(texto); }
        return el;
    }

    function vaciar(el) {
        if (!el) { return; }
        while (el.firstChild) { el.removeChild(el.firstChild); }
    }

    function dinero(n) {
        if (global.MU && typeof global.MU.formatMoney === 'function') {
            return global.MU.formatMoney(Number(n) || 0);
        }
        var code = (global.muEtiquetasData && typeof global.muEtiquetasData.currencyCode === 'string' && global.muEtiquetasData.currencyCode)
            ? global.muEtiquetasData.currencyCode : 'ARS';
        try {
            return new Intl.NumberFormat('es-AR', { style: 'currency', currency: code, minimumFractionDigits: 0 }).format(Number(n) || 0);
        } catch (e) {
            return '$' + (Number(n) || 0);
        }
    }

    function precioExtra(key) {
        var defs = muCfg && muCfg.extras_definitions;
        if (defs && defs[key]) { return Number(defs[key].precio) || 0; }
        return 0;
    }

    function badgePrecioExtra(key) {
        var sufijo = sufijoPrecioExtra(key);
        return '+ ' + dinero(precioExtra(key)) + (sufijo ? ' ' + sufijo : '');
    }

    function textoCfg(key, fallback) {
        return (cfg && cfg.textos && cfg.textos[key]) ? cfg.textos[key] : (fallback || '');
    }

    function etapaActualConfig() {
        if (!state.etapa || state.etapa === 'elegir') { return null; }
        return cfg && cfg.etapas ? cfg.etapas[state.etapa] || null : null;
    }

    function lineasActivasCantidad() {
        var n = 0;
        for (var id in state.lineas) {
            if (!Object.prototype.hasOwnProperty.call(state.lineas, id)) { continue; }
            var st = state.lineas[id];
            if (st && st.activa && st.qty > 0) { n++; }
        }
        return n;
    }

    function nombreActual() {
        var input = byId('nombre_personalizado');
        return input ? String(input.value || '') : '';
    }

    function clasesPaso(paso) {
        if (!global.document || !global.document.body) { return; }
        var b = global.document.body;
        b.classList.remove('mu-v2-paso-1');
        b.classList.remove('mu-v2-paso-2');
        b.classList.remove('mu-v2-paso-3');
        var p = (paso === 2 || paso === 3) ? paso : 1;
        b.classList.add('mu-v2-paso-' + p);
    }

    function actualizarPackDetalle() {
        if (!packDetalleEl) { return; }
        vaciar(packDetalleEl);
        var et = (state.etapa && cfg && cfg.etapas && cfg.etapas[state.etapa]) ? cfg.etapas[state.etapa] : null;
        if (!et) {
            packDetalleEl.appendChild(crear('p', 'mu-v2-pack-detalle-vacio', textoCfg('sin_etapa', 'Elegí un kit para ver el detalle.')));
            return;
        }
        var titulo = et.pack_titulo || (state.etapa === 'elegir' ? textoCfg('elegir_label', 'Kit a medida') : '');
        var descripcion = et.pack_descripcion || (state.etapa === 'elegir' ? textoCfg('elegir_copy', 'Elegís cada etiqueta a mano.') : '');
        if (titulo) { packDetalleEl.appendChild(crear('p', 'mu-v2-pack-copy', titulo)); }
        if (descripcion) { packDetalleEl.appendChild(crear('p', 'mu-v2-pack-descripcion', descripcion)); }
    }

    function actualizarEstadoPasos() {
        if (!global.document) { return; }
        var env = estadoEntorno();
        var v1 = paso1Valido(nombreActual());
        var v2 = paso2Valido(state.etapa, env);
        var actual = modoDetalle ? 3 : ((state.paso === 2 || state.paso === 3) ? state.paso : 1);
        var btns = global.document.querySelectorAll('.mu-v2-steps [data-paso]');
        for (var i = 0; i < btns.length; i++) {
            var btn = btns[i];
            var n = aEntero(btn.getAttribute('data-paso'), 0);
            if (n < 1 || n > 3) { continue; }
            var activo = n === actual;
            var habilitado = activo ? true : (n === 1 ? true : (n === 2 ? v1 : (v1 && v2)));
            btn.disabled = !habilitado;
            if (habilitado) { btn.removeAttribute('aria-disabled'); }
            else { btn.setAttribute('aria-disabled', 'true'); }
            btn.classList.toggle('is-active', activo);
            btn.classList.toggle('is-done', !activo && n < actual && habilitado);
            if (activo) { btn.setAttribute('aria-current', 'step'); }
            else { btn.removeAttribute('aria-current'); }
        }
        if (paso1Next) { paso1Next.disabled = !v1; }
        if (paso2Next) { paso2Next.disabled = !v2; }
    }

    function mostrarPaso() {
        if (!global.document || !global.document.body) { return; }
        var actual = modoDetalle ? 3 : ((state.paso === 2 || state.paso === 3) ? state.paso : 1);
        clasesPaso(actual);
        if (bodyEl) {
            var tienePack = !!etapaActualConfig();
            bodyEl.hidden = modoDetalle || actual !== 3 || !tienePack;
        }
        if (actual === 2 && !modoDetalle) { actualizarPackDetalle(); }
        actualizarEstadoPasos();
    }

    function irAPaso(n) {
        n = aEntero(n, 0);
        if (n < 1 || n > 3 || modoDetalle) { return false; }
        var env = estadoEntorno();
        if (n === 2 && state.paso < 2 && !paso1Valido(nombreActual())) { return false; }
        if (n === 3 && state.paso < 3) {
            if (!paso1Valido(nombreActual())) { return false; }
            if (!paso2Valido(state.etapa, env)) { return false; }
        }
        if (n === 3 && state.etapa === 'elegir') {
            state.paso = 3;
            mostrarPaso();
            elegirYo();
            return true;
        }
        state.paso = n;
        if (n === 2) {
            renderTodo();
            refrescarTotal();
        } else if (n === 3) {
            renderTodo();
            sincronizarControlesV2();
            if (!tieneItemsMu() && lineasActivasCantidad() > 0) { aplicar(); }
            refrescarTotal();
        }
        mostrarPaso();
        return true;
    }

    // ========================================================================
    // 3. DOM — RENDER DE ETAPAS Y LÍNEAS
    // ========================================================================

    function renderEtapas() {
        if (!panel) { return; }
        var btns = panel.querySelectorAll('.mu-v2-etapa');
        for (var i = 0; i < btns.length; i++) {
            var slug = btns[i].getAttribute('data-etapa');
            var activa = state.etapa === slug;
            btns[i].classList.toggle('active', activa);
            btns[i].setAttribute('aria-pressed', activa ? 'true' : 'false');
        }
    }

    function bloquearEtapas(bloquear) {
        if (!panel) { return; }
        var btns = panel.querySelectorAll('.mu-v2-etapa');
        for (var i = 0; i < btns.length; i++) {
            btns[i].disabled = !!bloquear;
            if (bloquear) { btns[i].setAttribute('aria-disabled', 'true'); }
            else { btns[i].removeAttribute('aria-disabled'); }
        }
    }

    function etiquetaMaterial(def, material) {
        if (!def) { return ''; }
        if (def.material_fijo) { return def.material_fijo; }
        if (def.materiales) {
            var claves = [];
            for (var k in def.materiales) {
                if (Object.prototype.hasOwnProperty.call(def.materiales, k)) { claves.push(k); }
            }
            if (claves.length > 1) {
                return material === 'vinilo' ? 'Vinilo (impermeable)' : 'Papel';
            }
            if (claves.length === 1) {
                return claves[0].charAt(0).toUpperCase() + claves[0].slice(1);
            }
        }
        return '';
    }

    function crearOpcionesLinea(id, presetLine, def, st) {
        var tieneMateriales = false;
        var matClaves = [];
        if (def.materiales) {
            for (var mk in def.materiales) {
                if (Object.prototype.hasOwnProperty.call(def.materiales, mk)) { matClaves.push(mk); }
            }
            tieneMateriales = matClaves.length > 1;
        }
        var tieneCorte = !!def.corte;
        var tieneMaterias = materiasPermitidas(cfg, state.etapa, id, def);
        if (!tieneMateriales && !tieneCorte && !tieneMaterias) { return null; }

        var claveResumen = claveResumenOpciones(tieneMateriales, tieneCorte, tieneMaterias);
        var resumenFallback = 'Material y corte';
        if (claveResumen === 'opciones_material_corte_materias') { resumenFallback = 'Material, corte y materias'; }
        else if (claveResumen === 'opciones_corte') { resumenFallback = 'Cambiar corte'; }
        else if (claveResumen === 'opciones_materias') { resumenFallback = 'Agregar materias'; }
        else if (claveResumen === 'opciones_material') { resumenFallback = 'Cambiar material'; }
        var detalles = crear('details', 'mu-v2-options');
        var summary = crear('summary', 'mu-v2-options-summary', textoCfg(claveResumen, resumenFallback));
        detalles.appendChild(summary);
        var cuerpo = crear('div', 'mu-v2-options-body');
        detalles.appendChild(cuerpo);

        if (tieneMateriales) {
            var fs = crear('fieldset', 'mu-v2-material');
            fs.appendChild(crear('legend', 'mu-v2-options-legend', 'Material'));
            for (var i = 0; i < matClaves.length; i++) {
                (function (matKey) {
                    var lab = crear('label', 'mu-v2-radio-box');
                    var input = crear('input');
                    input.type = 'radio';
                    input.name = 'mu-v2-mat-' + id;
                    input.value = matKey;
                    input.setAttribute('data-mu-v2-material', '1');
                    input.checked = st.material === matKey;
                    input.addEventListener('change', function () {
                        if (input.checked) { cambiarMaterial(id, matKey); }
                    });
                    lab.appendChild(input);
                    lab.appendChild(crear('span', 'mu-v2-radio-label', etiquetaMaterial(def, matKey)));
                    if (matKey === 'vinilo' && precioExtra('vinilo') > 0) {
                        lab.appendChild(crear('span', 'mu-v2-price-badge', badgePrecioExtra('vinilo')));
                    }
                    fs.appendChild(lab);
                })(matClaves[i]);
            }
            cuerpo.appendChild(fs);
            var notaVinilo = crear('p', 'mu-v2-option-note', textoCfg('vinilo_nota', ''));
            notaVinilo.setAttribute('data-mu-v2-vinilo-nota', '1');
            notaVinilo.hidden = st.material !== 'vinilo';
            cuerpo.appendChild(notaVinilo);
        }

        if (tieneCorte) {
            var labCorte = crear('label', 'mu-v2-check-opcion');
            var chkCorte = crear('input');
            chkCorte.type = 'checkbox';
            chkCorte.setAttribute('data-mu-v2-corte', '1');
            chkCorte.checked = !!st.corte;
            chkCorte.addEventListener('change', function () {
                if (!state.lineas[id]) { return; }
                state.lineas[id].corte = chkCorte.checked;
                actualizarFilaTextos(id);
                aplicar();
                refrescarTotal();
            });
            var txtCorte = crear('span', 'mu-v2-opcion-texto');
            txtCorte.appendChild(crear('span', null, textoCfg('corte_label', 'Cortadas y listas para usar')));
            txtCorte.appendChild(crear('span', 'mu-v2-price-badge', badgePrecioExtra('corte')));
            labCorte.appendChild(chkCorte);
            labCorte.appendChild(txtCorte);
            cuerpo.appendChild(labCorte);
            cuerpo.appendChild(crear('p', 'mu-v2-option-help', textoCfg('corte_ayuda', '')));
        }

        if (tieneMaterias) {
            var labMat = crear('label', 'mu-v2-check-opcion');
            var chkMat = crear('input');
            chkMat.type = 'checkbox';
            chkMat.setAttribute('data-mu-v2-materias', '1');
            chkMat.checked = !!st.materias;
            var txtMat = crear('span', 'mu-v2-opcion-texto');
            txtMat.appendChild(crear('span', null, textoCfg('materias_label', 'Agregar materias')));
            txtMat.appendChild(crear('span', 'mu-v2-price-badge', badgePrecioExtra('materias')));
            labMat.appendChild(chkMat);
            labMat.appendChild(txtMat);

            var wrapTexto = crear('div', 'mu-v2-materias-wrap');
            wrapTexto.hidden = !st.materias;
            var ta = crear('textarea', 'mu-v2-textarea');
            ta.setAttribute('data-mu-v2-texto-materias', '1');
            ta.placeholder = textoCfg('materias_placeholder', 'Ej: Matemática\nLengua');
            ta.value = st.textoMaterias || '';
            ta.setAttribute('aria-label', 'Materias');
            var avisoMat = crear('p', 'mu-v2-option-help mu-v2-materias-aviso', textoCfg('materias_vacio', ''));
            avisoMat.setAttribute('data-mu-v2-materias-aviso', '1');
            avisoMat.hidden = true;
            wrapTexto.appendChild(ta);
            wrapTexto.appendChild(crear('p', 'mu-v2-option-help', textoCfg('materias_ayuda', '')));
            wrapTexto.appendChild(avisoMat);

            chkMat.addEventListener('change', function () {
                if (!state.lineas[id]) { return; }
                state.lineas[id].materias = chkMat.checked;
                wrapTexto.hidden = !chkMat.checked;
                if (chkMat.checked) { try { ta.focus({ preventScroll: true }); } catch (e) {} }
                actualizarFilaTextos(id);
                aplicar();
                refrescarTotal();
            });
            ta.addEventListener('input', function () {
                if (!state.lineas[id]) { return; }
                state.lineas[id].textoMaterias = ta.value;
                actualizarFilaTextos(id);
                aplicar();
                refrescarTotal();
            });

            cuerpo.appendChild(labMat);
            cuerpo.appendChild(wrapTexto);
        }

        return detalles;
    }

    function crearFilaLinea(id, presetLine, esActiva) {
        var def = cfg.lineas[id] || {};
        var st = state.lineas[id] || lineaEstadoInicial(presetLine, def);
        state.lineas[id] = st;
        var titulo = (presetLine && presetLine.titulo) || def.titulo_default || id;

        var fila = crear('div', 'mu-v2-line ' + (esActiva ? 'mu-v2-line--activa' : 'mu-v2-line--opcional'));
        fila.setAttribute('data-linea', id);

        var head = crear('label', 'mu-v2-line-head');
        var chk = crear('input');
        chk.type = 'checkbox';
        chk.className = 'mu-v2-line-check';
        chk.setAttribute('data-mu-v2-check', '1');
        chk.checked = !!st.activa;
        chk.addEventListener('change', function () {
            cambiarActiva(id, chk.checked);
        });
        head.appendChild(chk);
        head.appendChild(crear('span', 'mu-v2-line-title', titulo));
        fila.appendChild(head);

        if (def.presentacion) {
            fila.appendChild(crear('p', 'mu-v2-line-presentacion', def.presentacion));
        }

        var lineaMeta = crear('p', 'mu-v2-line-meta');
        var matSpan = crear('span', 'mu-v2-line-material', 'Material: ' + etiquetaMaterial(def, st.material));
        matSpan.setAttribute('data-mu-v2-material-label', '1');
        lineaMeta.appendChild(matSpan);
        fila.appendChild(lineaMeta);

        if (!esActiva) {
            var hintOpt = textoHint(presetLine, def);
            if (hintOpt) {
                fila.appendChild(crear('p', 'mu-v2-hint', hintOpt));
            }
            return fila;
        }

        if (def.corte) {
            var status = crear('p', 'mu-v2-line-status', st.corte ? textoCfg('listas_pegar', 'Listas para usar') : textoCfg('para_cortar', 'Sin cortar'));
            status.setAttribute('data-mu-v2-status', '1');
            status.classList.toggle('mu-v2-status--corte', !st.corte);
            fila.appendChild(status);
        }

        var franja = crear('div', 'mu-v2-cantidad');

        var stepper = crear('div', 'mu-v2-stepper');
        var btnMenos = crear('button', 'mu-v2-step', '−');
        btnMenos.type = 'button';
        btnMenos.setAttribute('data-mu-v2-menos', '1');
        btnMenos.setAttribute('aria-label', 'Quitar una plancha de ' + titulo);
        btnMenos.disabled = st.qty <= st.min;
        btnMenos.addEventListener('click', function () { cambiarQty(id, -1); });

        var qtySpan = crear('span', 'mu-v2-qty', st.qty);
        qtySpan.setAttribute('data-mu-v2-qty', '1');
        qtySpan.setAttribute('aria-live', 'polite');

        var btnMas = crear('button', 'mu-v2-step', '+');
        btnMas.type = 'button';
        btnMas.setAttribute('data-mu-v2-mas', '1');
        btnMas.setAttribute('aria-label', 'Agregar una plancha de ' + titulo);
        btnMas.addEventListener('click', function () { cambiarQty(id, 1); });

        stepper.appendChild(btnMenos);
        stepper.appendChild(qtySpan);
        stepper.appendChild(btnMas);
        franja.appendChild(stepper);

        var unidades = crear('p', 'mu-v2-units', resumenCantidad(def, st.qty));
        unidades.setAttribute('data-mu-v2-units', '1');
        franja.appendChild(unidades);

        var hint = textoHint(presetLine, def);
        if (hint) {
            franja.appendChild(crear('p', 'mu-v2-hint', hint));
        }
        fila.appendChild(franja);

        var opciones = crearOpcionesLinea(id, presetLine, def, st);
        if (opciones) { fila.appendChild(opciones); }

        return fila;
    }

    function crearSugerenciaMaterias() {
        var wrap = crear('div', 'mu-v2-sugerencia-materias');
        var lab = crear('label', 'mu-v2-check-opcion');
        var chk = crear('input');
        chk.type = 'checkbox';
        chk.setAttribute('data-mu-v2-sug-materias', '1');
        chk.checked = false;
        chk.addEventListener('change', function () {
            if (!state.lineas.cuadernos) { return; }
            state.lineas.cuadernos.materias = true;
            renderTodo();
            sincronizarControlesV2();
            aplicar();
            refrescarTotal();
            var fila = panel.querySelector('[data-linea="cuadernos"]');
            if (fila) {
                var det = fila.querySelector('details.mu-v2-options');
                if (det) { det.open = true; }
                var ta = fila.querySelector('[data-mu-v2-texto-materias]');
                if (ta) { try { ta.focus({ preventScroll: true }); } catch (e) {} }
            }
        });
        var txt = crear('span', 'mu-v2-opcion-texto');
        txt.appendChild(crear('span', null, textoCfg('sugerir_materias', 'Agregar materias a los cuadernos')));
        txt.appendChild(crear('span', 'mu-v2-price-badge', badgePrecioExtra('materias')));
        lab.appendChild(chk);
        lab.appendChild(txt);
        wrap.appendChild(lab);
        return wrap;
    }

    function renderTodo() {
        var scrollX = (global && typeof global.scrollX === 'number') ? global.scrollX : 0;
        var scrollY = (global && typeof global.scrollY === 'number') ? global.scrollY : 0;
        pintarTodo();
        if (typeof global.scrollTo === 'function'
            && (global.scrollX !== scrollX || global.scrollY !== scrollY)) {
            try { global.scrollTo(scrollX, scrollY); } catch (e) {}
        }
    }

    function pintarTodo() {
        renderEtapas();
        if (!checksEl || !masEl || !bodyEl) { return; }

        var etapaCfg = etapaActualConfig();
        if (!etapaCfg) {
            vaciar(checksEl);
            vaciar(masEl);
            masEl.hidden = true;
            bodyEl.hidden = true;
            if (totalEl) { totalEl.hidden = true; }
            return;
        }

        bodyEl.hidden = state.paso !== 3;
        var preset = etapaCfg.lineas || {};
        var activas = [];
        var opcionales = [];
        for (var id in preset) {
            if (!Object.prototype.hasOwnProperty.call(preset, id)) { continue; }
            var st = state.lineas[id];
            if (st && st.activa) { activas.push(id); }
            else { opcionales.push(id); }
        }

        vaciar(checksEl);
        vaciar(masEl);

        if (!activas.length) {
            checksEl.appendChild(crear('p', 'mu-v2-vacio', textoCfg('sin_lineas', 'Elegí al menos una etiqueta para armar tu kit.')));
        }
        for (var i = 0; i < activas.length; i++) {
            checksEl.appendChild(crearFilaLinea(activas[i], preset[activas[i]], true));
        }

        var cuadernosSug = etapaCfg.sugerir_materias
            && materiasPermitidas(cfg, state.etapa, 'cuadernos', cfg.lineas && cfg.lineas.cuadernos)
            && state.lineas.cuadernos && state.lineas.cuadernos.activa
            && !state.lineas.cuadernos.materias;
        var hayMas = opcionales.length > 0 || cuadernosSug;

        if (!hayMas) {
            masEl.hidden = true;
            return;
        }

        masEl.hidden = false;
        masEl.appendChild(crear('h4', 'mu-v2-mas-titulo', textoCfg('mas_opciones', '¿Sumamos más etiquetas?')));
        if (etapaCfg.sugerencia) {
            masEl.appendChild(crear('p', 'mu-v2-mas-sugerencia', etapaCfg.sugerencia));
        }
        for (var j = 0; j < opcionales.length; j++) {
            masEl.appendChild(crearFilaLinea(opcionales[j], preset[opcionales[j]], false));
        }
        if (cuadernosSug) {
            masEl.appendChild(crearSugerenciaMaterias());
        }
    }

    function actualizarFilaTextos(id) {
        if (!panel) { return; }
        var fila = panel.querySelector('[data-linea="' + id + '"]');
        if (!fila) { return; }
        var st = state.lineas[id];
        var def = cfg.lineas[id] || {};
        if (!st) { return; }

        var matSpan = fila.querySelector('[data-mu-v2-material-label]');
        if (matSpan) { matSpan.textContent = 'Material: ' + etiquetaMaterial(def, st.material); }

        var nota = fila.querySelector('[data-mu-v2-vinilo-nota]');
        if (nota) { nota.hidden = st.material !== 'vinilo'; }

        var status = fila.querySelector('[data-mu-v2-status]');
        if (status) {
            status.textContent = st.corte ? textoCfg('listas_pegar', 'Listas para usar') : textoCfg('para_cortar', 'Sin cortar');
            status.classList.toggle('mu-v2-status--corte', !st.corte);
        }

        var avisoMat = fila.querySelector('[data-mu-v2-materias-aviso]');
        if (avisoMat) {
            var vacio = !st.textoMaterias || String(st.textoMaterias).replace(/^\s+|\s+$/g, '') === '';
            avisoMat.hidden = !(st.materias && vacio);
        }
    }

    function actualizarFilaCantidad(id) {
        if (!panel) { return; }
        var fila = panel.querySelector('[data-linea="' + id + '"]');
        if (!fila) { return; }
        var st = state.lineas[id];
        var def = cfg.lineas[id] || {};
        if (!st) { return; }

        var qtySpan = fila.querySelector('[data-mu-v2-qty]');
        if (qtySpan) { qtySpan.textContent = String(st.qty); }
        var units = fila.querySelector('[data-mu-v2-units]');
        if (units) { units.textContent = resumenCantidad(def, st.qty); }
        var menos = fila.querySelector('[data-mu-v2-menos]');
        if (menos) { menos.disabled = st.qty <= st.min; }
        actualizarFilaTextos(id);
    }

    // ========================================================================
    // 4. INTERACCIÓN
    // ========================================================================

    function cambiarActiva(id, activa) {
        var st = state.lineas[id];
        if (!st) { return; }
        st.activa = !!activa;
        if (st.activa) {
            if (!(st.qty > 0)) { st.qty = Math.max(1, aEntero(st.min, 1)); }
            var def = cfg.lineas[id];
            if (def && def.materiales && Object.prototype.hasOwnProperty.call(def.materiales, 'vinilo') && st.material !== 'vinilo' && st.material !== 'papel') {
                st.material = materialDefault(def, null);
            }
        }
        renderTodo();
        sincronizarControlesV2();
        aplicar();
        refrescarTotal();
    }

    function cambiarQty(id, delta) {
        var st = state.lineas[id];
        if (!st || !st.activa) { return; }
        var min = Math.max(1, aEntero(st.min, 1));
        var nuevo = Math.max(min, aEntero(st.qty, 0) + delta);
        if (nuevo === st.qty) { return; }
        st.qty = nuevo;
        actualizarFilaCantidad(id);
        aplicar();
        refrescarTotal();
    }

    function cambiarMaterial(id, mat) {
        var st = state.lineas[id];
        if (!st) { return; }
        st.material = mat;
        actualizarFilaTextos(id);
        aplicar();
        refrescarTotal();
    }

    function seleccionarPack(etapa) {
        if (!cfg.etapas[etapa]) { return; }
        if (etapa === 'elegir') {
            if (state.etapa === 'elegir') {
                actualizarPackDetalle();
                actualizarEstadoPasos();
                return;
            }
            state.etapa = 'elegir';
            state.lineas = {};
            modoDetalle = false;
            entrarReady();
            renderTodo();
            sincronizarControlesV2();
            aplicar();
            refrescarTotal();
            actualizarPackDetalle();
            actualizarEstadoPasos();
            return;
        }
        if (state.etapa === etapa) {
            actualizarPackDetalle();
            actualizarEstadoPasos();
            return;
        }
        state.etapa = etapa;
        state.lineas = presetEtapaAEstado(etapa, cfg);
        modoDetalle = false;
        entrarReady();
        renderTodo();
        sincronizarControlesV2();
        aplicar();
        refrescarTotal();
        actualizarPackDetalle();
        actualizarEstadoPasos();
    }

    function seleccionarEtapa(etapa) {
        seleccionarPack(etapa);
    }

    function elegirYo() {
        state.etapa = null;
        state.lineas = {};
        modoDetalle = true;
        state.paso = 3;

        document.body.classList.remove('mu-v2-ready');
        document.body.classList.add('mu-v2-detalle');
        clasesPaso(3);
        restaurarCta();
        ocultarVolver();

        if (global.MU) {
            if (!global.MU.isBuilderActive && origToggleBuilder) {
                origToggleBuilder.call(global.MU, true);
            }
            if (typeof global.MU.setMode === 'function') {
                global.MU.setMode('personalizar');
            }
        }
        actualizarEstadoPasos();
    }

    // ========================================================================
    // 5. ADAPTER CON v1
    // ========================================================================

    function aplicar() {
        if (!global.MU) { return; }
        var prev = global.MU.state;
        var snap = snapshotDesdeLineas(state.etapa, state.lineas, cfg);
        if (typeof global.MU.resetStateGlobal === 'function' && necesitaResetV1(prev, snap)) {
            global.MU.resetStateGlobal();
        }
        if (typeof global.MU.restoreState === 'function') { global.MU.restoreState(snap); }
        if (typeof global.MU.calculate === 'function') { global.MU.calculate(); }
        sincronizarControlesV2();
    }

    function sincronizarControlesV2() {
        if (!panel) { return; }
        var filas = panel.querySelectorAll('.mu-v2-line');
        for (var i = 0; i < filas.length; i++) {
            var id = filas[i].getAttribute('data-linea');
            var st = state.lineas[id];
            if (!st) { continue; }

            var chk = filas[i].querySelector('[data-mu-v2-check]');
            if (chk) { chk.checked = !!st.activa; }

            var corte = filas[i].querySelector('[data-mu-v2-corte]');
            if (corte) { corte.checked = !!st.corte; }

            var radios = filas[i].querySelectorAll('[data-mu-v2-material]');
            for (var r = 0; r < radios.length; r++) {
                radios[r].checked = radios[r].value === st.material;
            }

            var materias = filas[i].querySelector('[data-mu-v2-materias]');
            if (materias) { materias.checked = !!st.materias; }

            var wrapTexto = filas[i].querySelector('.mu-v2-materias-wrap');
            if (wrapTexto) { wrapTexto.hidden = !st.materias; }
            var ta = filas[i].querySelector('[data-mu-v2-texto-materias]');
            if (ta && document.activeElement !== ta && ta.value !== (st.textoMaterias || '')) {
                ta.value = st.textoMaterias || '';
            }
            actualizarFilaTextos(id);
        }
    }

    function tieneItemsMu() {
        if (!global.MU || !global.MU.state) { return false; }
        var st = global.MU.state;
        if ((st.mode || 'personalizar') !== 'personalizar') {
            if (st.packQty > 0) { return true; }
            if (st.packRopa) {
                for (var rk in st.packRopa) {
                    if (Object.prototype.hasOwnProperty.call(st.packRopa, rk) && st.packRopa[rk] && st.packRopa[rk].qty > 0) {
                        return true;
                    }
                }
            }
            return false;
        }
        var items = st.items || {};
        for (var k in items) {
            if (Object.prototype.hasOwnProperty.call(items, k) && items[k] && items[k].qty > 0) {
                return true;
            }
        }
        return false;
    }

    function refrescarTotal() {
        if (!totalEl) { return; }
        var activas = lineasActivasCantidad();
        var etapaCfg = etapaActualConfig();
        var mostrar = !!etapaCfg && activas > 0 && !modoDetalle;
        if (!mostrar) {
            totalEl.hidden = true;
            if (ahorroEl) { vaciar(ahorroEl); }
            return;
        }

        var precioEl = byId('mu-final-price');
        var txt = precioEl ? precioEl.textContent : '$0';
        totalEl.hidden = false;
        if (totalPriceEl) { totalPriceEl.textContent = txt; }

        if (!ahorroEl) { return; }
        vaciar(ahorroEl);

        var snap = snapshotDesdeLineas(state.etapa, state.lineas, cfg);
        var tot = calcularTotales(snap, muCfg);

        var hayImpar = false;
        for (var id in state.lineas) {
            if (!Object.prototype.hasOwnProperty.call(state.lineas, id)) { continue; }
            var st = state.lineas[id];
            if (st && st.activa && st.qty > 0 && st.qty % 2 === 1) { hayImpar = true; }
        }

        if (tot.ahorro > 0) {
            var plantilla = textoCfg('ahorro', 'Ahorrás %s en este kit');
            ahorroEl.appendChild(crear('p', 'mu-v2-ahorro-total', plantilla.replace('%s', dinero(tot.ahorro))));
        }
        if (hayImpar) {
            ahorroEl.appendChild(crear('p', 'mu-v2-ahorro-falta', textoCfg('promo_falta', 'Sumá 1 plancha más y te sale al 50%.')));
        }
    }

    // ========================================================================
    // 6. FORMATO / VARIACIÓN / VISIBILIDAD
    // ========================================================================

    function estadoEntorno() {
        var form = global.document.querySelector('form.variations_form');
        if (!form) {
            return { aplicable: true, impresas: true, digital: false, sinVariacion: false, simple: true };
        }
        var sel = global.document.getElementById('pa_formato')
            || form.querySelector('select[name^="attribute_pa_formato"], select[name^="attribute_formato"]');
        if (!sel) {
            return { aplicable: true, impresas: true, digital: false, sinVariacion: false, simple: false };
        }
        var fmt = String(sel.value || '').toLowerCase();
        if (!fmt) {
            return { aplicable: true, impresas: false, digital: false, sinVariacion: true, simple: false };
        }
        if (fmt === 'digitales') {
            return { aplicable: true, impresas: false, digital: true, sinVariacion: false, simple: false };
        }
        if (fmt === 'impresas') {
            var varInput = form.querySelector('input[name="variation_id"]');
            var varId = varInput ? aEntero(varInput.value, 0) : 0;
            var sinVar = false;
            if (variacionValida === false) { sinVar = true; }
            else if (varInput && varId <= 0) { sinVar = true; }
            return { aplicable: true, impresas: true, digital: false, sinVariacion: sinVar, simple: false };
        }
        return { aplicable: true, impresas: false, digital: false, sinVariacion: true, simple: false };
    }

    function botonCarrito() {
        return global.document.querySelector('form.cart .single_add_to_cart_button')
            || global.document.querySelector('.single_add_to_cart_button');
    }

    function aplicarCtaLabel() {
        var b = botonCarrito();
        if (!b) { return; }
        if (!b.getAttribute('data-mu-v2-label')) {
            b.setAttribute('data-mu-v2-label', b.textContent);
        }
        var label = textoCfg('cta', 'Agregar este kit al carrito');
        if (b.textContent !== label) { b.textContent = label; }
    }

    function restaurarCta() {
        var b = botonCarrito();
        if (!b) { return; }
        var original = b.getAttribute('data-mu-v2-label');
        if (original) { b.textContent = original; }
    }

    function entrarReady() {
        var b = global.document.body;
        b.classList.add('mu-v2-ready');
        b.classList.remove('mu-v2-detalle');
        clasesPaso(state.paso);
        if (!nombreV2Listo) {
            nombreV2Listo = true;
            initNombreV2();
        }
        moverAccionesPaso1();
        aplicarCtaLabel();
    }

    function salirV2(ocultarRetorno) {
        var b = global.document.body;
        b.classList.remove('mu-v2-ready');
        restaurarCta();
        if (totalEl) { totalEl.hidden = true; }
        if (ocultarRetorno) {
            b.classList.remove('mu-v2-detalle');
            b.classList.remove('mu-v2-paso-1');
            b.classList.remove('mu-v2-paso-2');
            b.classList.remove('mu-v2-paso-3');
            ocultarVolver();
        } else {
            b.classList.add('mu-v2-detalle');
            state.paso = 3;
            clasesPaso(3);
            actualizarEstadoPasos();
        }
    }

    function mostrarAvisoSinVariacion() {
        if (!avisoEl) { return; }
        avisoEl.textContent = textoCfg('sin_variacion', 'Primero elegí el formato Impresas.');
        avisoEl.hidden = false;
    }

    function limpiarAviso() {
        if (!avisoEl) { return; }
        avisoEl.textContent = '';
        avisoEl.hidden = true;
    }

    function resincronizarDesdeMu() {
        var muState = global.MU && global.MU.state;
        if (muState && (muState.mode || 'personalizar') !== 'personalizar') {
            modoDetalle = true;
            salirV2(false);
            mostrarNoRepresentable();
            return false;
        }
        if (!tieneItemsMu()) {
            if (!state.etapa || !cfg.etapas[state.etapa] || state.etapa === 'elegir') {
                state.etapa = null;
                state.lineas = {};
            }
            return true;
        }

        var mapped = mapearEstadoMu(global.MU.state, cfg, state.etapa);
        if (mapped.ok) {
            state.etapa = mapped.etapa || null;
            state.lineas = mapped.lineas || {};
            return true;
        }

        // Estado no representable (Super Pack / Elegir Cant.): mantener flujo v1.
        modoDetalle = true;
        salirV2(false);
        mostrarNoRepresentable();
        return false;
    }

    function sincronizar() {
        if (!inicializado) { return; }
        var env = estadoEntorno();
        if (!env.aplicable || env.digital) {
            modoDetalle = false;
            if (timerSinVar) {
                global.clearTimeout(timerSinVar);
                timerSinVar = null;
            }
            salirV2(true);
            return;
        }
        if (modoDetalle) {
            salirV2(false);
            return;
        }

        entrarReady();

        if (env.sinVariacion) {
            if (state.paso === 3 && !timerSinVar) {
                timerSinVar = global.setTimeout(function () {
                    timerSinVar = null;
                    if (!inicializado || modoDetalle) { return; }
                    var e2 = estadoEntorno();
                    if (e2.aplicable && !e2.digital && e2.sinVariacion && state.paso === 3) {
                        state.paso = 2;
                        mostrarPaso();
                    }
                }, 250);
            }
            mostrarAvisoSinVariacion();
            bloquearEtapas(true);
            if (totalEl) { totalEl.hidden = true; }
            mostrarPaso();
            if (bodyEl) { bodyEl.hidden = true; }
            return;
        }
        if (timerSinVar) {
            global.clearTimeout(timerSinVar);
            timerSinVar = null;
        }

        limpiarAviso();
        bloquearEtapas(false);

        if (necesitaResync) {
            necesitaResync = false;
            if (!resincronizarDesdeMu()) { return; }
        }

        if (state.etapa && cfg.etapas[state.etapa] && state.etapa !== 'elegir') {
            renderTodo();
            sincronizarControlesV2();
            if (!tieneItemsMu() && lineasActivasCantidad() > 0) {
                aplicar();
            }
            refrescarTotal();
        } else {
            renderTodo();
            refrescarTotal();
        }
        mostrarPaso();
    }

    // ========================================================================
    // 7. "VER Y AJUSTAR" / "VOLVER AL ASISTENTE"
    // ========================================================================

    function obtenerVolverWrap() {
        var wrap = byId('mu-v2-volver-wrap');
        if (wrap) { return wrap; }
        wrap = crear('div', 'mu-v2-volver-wrap');
        wrap.id = 'mu-v2-volver-wrap';
        wrap.hidden = true;

        var aviso = crear('p', 'mu-v2-volver-aviso', textoCfg('no_representable', ''));
        aviso.id = 'mu-v2-volver-aviso';
        aviso.hidden = true;
        wrap.appendChild(aviso);

        var reset = crear('button', 'mu-v2-btn-reset', textoCfg('reiniciar', 'Empezar de nuevo'));
        reset.type = 'button';
        reset.id = 'mu-v2-reset';
        reset.hidden = true;
        reset.addEventListener('click', reiniciarYVolver);
        wrap.appendChild(reset);

        var builder = byId('mu-builder-container');
        if (builder && builder.parentNode) {
            builder.parentNode.insertBefore(wrap, builder);
        } else if (panel && panel.parentNode) {
            panel.parentNode.insertBefore(wrap, panel);
        }
        return wrap;
    }

    function ocultarVolver() {
        var wrap = byId('mu-v2-volver-wrap');
        if (wrap) { wrap.hidden = true; }
    }

    function mostrarNoRepresentable() {
        var wrap = obtenerVolverWrap();
        wrap.hidden = false;
        var aviso = byId('mu-v2-volver-aviso');
        var reset = byId('mu-v2-reset');
        if (aviso) {
            aviso.textContent = textoCfg('no_representable', 'Estos cambios se editan acá. Para volver al paso a paso, empezá de nuevo.');
            aviso.hidden = false;
        }
        if (reset) { reset.hidden = false; }
    }

    function entrarDetalle() {
        modoDetalle = true;
        state.paso = 3;
        var b = global.document.body;
        b.classList.remove('mu-v2-ready');
        b.classList.add('mu-v2-detalle');
        clasesPaso(3);
        restaurarCta();
        if (totalEl) { totalEl.hidden = true; }
        ocultarVolver();
        if (global.MU && !global.MU.isBuilderActive && origToggleBuilder) {
            origToggleBuilder.call(global.MU, true);
        }
        actualizarEstadoPasos();
    }

    function salirDetalleAPaso(destino) {
        destino = destino === 1 ? 1 : 2;
        var mapped = mapearEstadoMu(global.MU && global.MU.state, cfg, state.etapa);
        if (!mapped.ok) {
            mostrarNoRepresentable();
            return false;
        }
        state.etapa = mapped.etapa || null;
        state.lineas = mapped.lineas || {};
        modoDetalle = false;
        necesitaResync = false;
        ocultarVolver();
        if (global.MU && typeof global.MU.calculate === 'function') { global.MU.calculate(); }
        entrarReady();
        state.paso = destino;
        renderTodo();
        sincronizarControlesV2();
        refrescarTotal();
        mostrarPaso();
        if (stepsEl) {
            var btn = stepsEl.querySelector('[data-paso="' + destino + '"]');
            if (btn) {
                try { btn.focus({ preventScroll: true }); }
                catch (e) { try { btn.focus(); } catch (e2) {} }
            }
        }
        return true;
    }

    function volverAlAsistente() {
        return salirDetalleAPaso(2);
    }

    function reiniciarYVolver() {
        state.etapa = null;
        state.lineas = {};
        state.paso = 1;
        modoDetalle = false;
        necesitaResync = false;
        if (global.MU) {
            if (typeof global.MU.setMode === 'function') { global.MU.setMode('personalizar'); }
            else if (typeof global.MU.resetStateGlobal === 'function') { global.MU.resetStateGlobal(); }
            if (typeof global.MU.calculate === 'function') { global.MU.calculate(); }
        }
        ocultarVolver();
        entrarReady();
        limpiarAviso();
        bloquearEtapas(false);
        renderTodo();
        refrescarTotal();
        mostrarPaso();
        if (stepsEl) {
            var btn = stepsEl.querySelector('[data-paso="1"]');
            if (btn) {
                try { btn.focus({ preventScroll: true }); }
                catch (e) { try { btn.focus(); } catch (e2) {} }
            }
        }
    }

    // ========================================================================
    // 8. PREVIEW, SUBMIT Y EVENTOS
    // ========================================================================

    function initNombreV2() {
        var container = byId('mu-nombre-container');
        if (!container) { return; }
        container.classList.add('mu-v2-nombre');

        var header = container.querySelector('.mu-o-section-header');
        if (header) {
            header.textContent = textoCfg('paso1_titulo', 'Escribí el nombre');
        }

        var contenido = container.querySelector('.mu-o-section-content');
        if (!contenido) { return; }

        var label = contenido.querySelector('label[for="nombre_personalizado"]');
        if (label) {
            vaciar(label);
            label.appendChild(global.document.createTextNode(textoCfg('paso1_label', 'Nombre y apellido') + ' '));
            var req = crear('span', 'required', '*');
            req.style.color = 'red';
            label.appendChild(req);
        }

        var ayuda = null;
        var hijos = contenido.children;
        for (var i = 0; i < hijos.length; i++) {
            var h = hijos[i];
            if (h.tagName === 'DIV'
                && h.id !== 'mu-nombre-error'
                && !h.classList.contains('mu-case-controls')
                && !h.classList.contains('mu-v2-preview-wrap')
                && !h.classList.contains('mu-v2-paso1-acciones')) {
                ayuda = h;
            }
        }
        if (ayuda) {
            ayuda.classList.add('mu-v2-nombre-ayuda');
            ayuda.removeAttribute('style');
            ayuda.textContent = textoCfg('paso1_ayuda', 'Se imprime tal cual lo escribís, con acentos y mayúsculas.');
        }

        var caseBtns = contenido.querySelectorAll('.mu-btn-case');
        for (var j = 0; j < caseBtns.length; j++) {
            var t = (caseBtns[j].getAttribute('title') || '').toLowerCase();
            caseBtns[j].setAttribute('aria-label', t.indexOf('primera') !== -1 ? 'Primera mayúscula' : 'MAYÚSCULAS');
        }

        var wrap = panel ? panel.querySelector('.mu-v2-preview-wrap') : null;
        if (!wrap) { wrap = global.document.querySelector('.mu-v2-preview-wrap'); }
        if (wrap) { contenido.appendChild(wrap); }
        moverAccionesPaso1();
    }

    function initPreview() {
        var input = byId('nombre_personalizado');
        previewNameEl = global.document.querySelector('[data-mu-v2-preview-name]');
        if (!previewNameEl) { return; }

        function actualizar() {
            var crudo = input ? input.value : '';
            var nombre = previewNombre(crudo, 25);
            if (nombre) {
                previewNameEl.textContent = nombre;
                previewNameEl.classList.remove('mu-v2-preview-vacio');
            } else {
                previewNameEl.textContent = textoCfg('preview_placeholder', 'Tu nombre');
                previewNameEl.classList.add('mu-v2-preview-vacio');
            }
        }

        if (input) {
            input.addEventListener('input', actualizar);
            input.addEventListener('change', actualizar);
        }

        if (global.muTransformName && typeof global.muTransformName === 'function' && !origTransformName) {
            origTransformName = global.muTransformName;
            global.muTransformName = function () {
                var r = origTransformName.apply(this, arguments);
                global.setTimeout(function () { actualizar(); actualizarEstadoPasos(); }, 0);
                return r;
            };
        }

        if (global.document) {
            global.document.addEventListener('click', function (ev) {
                var t = ev.target;
                if (t && t.closest && t.closest('.mu-btn-case')) {
                    global.setTimeout(function () { actualizar(); actualizarEstadoPasos(); }, 0);
                }
            });
        }

        actualizar();
    }

    function patchSubmit() {
        var form = panel && panel.closest ? panel.closest('form.cart') : null;
        if (!form) { form = global.document.querySelector('form.cart'); }
        if (!form || form.__muV2Patch) { return; }
        form.__muV2Patch = true;
        form.addEventListener('submit', function () {
            if (!state.etapa || state.etapa === 'elegir' || !cfg.etapas[state.etapa]) { return; }
            var input = byId('mu_data_input');
            if (!input) { return; }
            input.value = patchSubmitJson(input.value, state.etapa);
        }, true);
    }

    function bindEtapas() {
        if (!panel) { return; }
        var btns = panel.querySelectorAll('.mu-v2-etapa');
        for (var i = 0; i < btns.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    if (btn.disabled) { return; }
                    var slug = btn.getAttribute('data-etapa');
                    seleccionarPack(slug);
                });
            })(btns[i]);
        }
    }

    function moverPasosArriba() {
        if (!stepsEl) { return; }
        var nc = byId('mu-nombre-container');
        if (nc && nc.parentNode) {
            nc.parentNode.insertBefore(stepsEl, nc);
        }
    }

    function moverAccionesPaso1() {
        var acciones = byId('mu-v2-paso1-acciones');
        if (!acciones) { return; }
        var nc = byId('mu-nombre-container');
        var contenido = nc ? nc.querySelector('.mu-o-section-content') : null;
        if (contenido) {
            contenido.appendChild(acciones);
        }
    }

    function bindPasos() {
        if (!global.document) { return; }
        var btns = global.document.querySelectorAll('.mu-v2-steps [data-paso]');
        for (var i = 0; i < btns.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    if (btn.disabled) { return; }
                    var n = aEntero(btn.getAttribute('data-paso'), 0);
                    if (!n) { return; }
                    if (modoDetalle || global.document.body.classList.contains('mu-v2-detalle')) {
                        if (n === 3) { return; }
                        salirDetalleAPaso(n);
                        return;
                    }
                    if (irAPaso(n)) {
                        try { btn.focus({ preventScroll: true }); }
                        catch (e) { try { btn.focus(); } catch (e2) {} }
                    }
                });
            })(btns[i]);
        }
        if (paso1Next) {
            paso1Next.addEventListener('click', function () {
                if (paso1Next.disabled) { return; }
                irAPaso(2);
            });
        }
        if (paso2Next) {
            paso2Next.addEventListener('click', function () {
                if (paso2Next.disabled) { return; }
                irAPaso(3);
            });
        }
        var input = byId('nombre_personalizado');
        if (input && !input.__muV2Pasos) {
            input.__muV2Pasos = true;
            input.addEventListener('input', function () { actualizarEstadoPasos(); });
            input.addEventListener('change', function () { actualizarEstadoPasos(); });
            input.addEventListener('keydown', function (ev) {
                if (!ev) { return; }
                if (ev.key === 'Enter' || ev.keyCode === 13) {
                    ev.preventDefault();
                    if (paso1Valido(input.value)) { irAPaso(2); }
                }
            });
        }
    }

    function initPasos() {
        moverPasosArriba();
        bindPasos();
        moverAccionesPaso1();
        mostrarPaso();
    }

    function bindVer() {
        if (verBtn) {
            verBtn.addEventListener('click', function () { entrarDetalle(); });
        }
    }

    function wrapToggleBuilder() {
        if (!global.MU || typeof global.MU.toggleBuilder !== 'function' || global.MU.__muV2Wrapped) { return; }
        origToggleBuilder = global.MU.toggleBuilder;
        global.MU.toggleBuilder = function (show) {
            var r = origToggleBuilder.apply(this, arguments);
            if (inicializado) {
                if (show) { necesitaResync = true; }
                sincronizar();
            }
            return r;
        };
        global.MU.__muV2Wrapped = true;
    }

    function sincronizarDiferido() {
        global.setTimeout(function () {
            if (inicializado) { sincronizar(); }
        }, 0);
    }

    function bindVariationEvents() {
        var jq = global.jQuery;
        var form = global.document.querySelector('form.variations_form');
        if (!form) { return; }
        if (jq) {
            jq(form).on('found_variation', function () {
                variacionValida = true;
                sincronizarDiferido();
            });
            jq(form).on('hide_variation', function () {
                variacionValida = false;
                sincronizarDiferido();
            });
        }
    }

    function init() {
        if (inicializado) { return; }
        if (!global.document || !global.MU || !global.MU_Config || !global.MU_V2_Config) { return; }

        panel = byId('mu-v2-panel');
        if (!panel) { return; }

        cfg = global.MU_V2_Config;
        muCfg = global.MU_Config;

        avisoEl = byId('mu-v2-aviso');
        bodyEl = byId('mu-v2-body');
        checksEl = byId('mu-v2-checks');
        masEl = byId('mu-v2-mas');
        totalEl = byId('mu-v2-total');
        totalPriceEl = byId('mu-v2-total-price');
        ahorroEl = byId('mu-v2-ahorro');
        verBtn = byId('mu-v2-ver');
        stepsEl = byId('mu-v2-steps');
        paso1Next = byId('mu-v2-paso1-next');
        paso2Next = byId('mu-v2-paso2-next');
        packDetalleEl = byId('mu-v2-pack-detalle');

        bindEtapas();
        bindVer();
        initPreview();
        initPasos();
        patchSubmit();
        wrapToggleBuilder();
        bindVariationEvents();

        inicializado = true;
        sincronizar();
    }

    // ========================================================================
    // 9. API / EXPORT
    // ========================================================================

    var api = {
        version: VERSION,
        state: state,
        init: init,
        puro: puro,
        seleccionarEtapa: seleccionarEtapa,
        seleccionarPack: seleccionarPack,
        irAPaso: irAPaso,
        aplicar: aplicar,
        refrescarTotal: refrescarTotal
    };

    global.MUV2 = api;
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }

    if (global.document) {
        if (global.document.readyState === 'loading') {
            global.document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }
})(typeof window !== 'undefined' ? window : globalThis);