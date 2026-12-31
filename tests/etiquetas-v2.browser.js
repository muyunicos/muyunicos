/* PUERTA de navegador de la capa guiada v2 de etiquetas.

 * Precondiciones (si fallan, la puerta lo dice con la causa):
 *   1. El laboratorio responde en `PMU_BASE` (por defecto http://localhost:8091).
 *   2. El producto (`PMU_V2_PRODUCTO`) tiene la flag v2 activa (`mu_etiquetas_v2_modo`
 *      = ids o all) y los productos de etiquetas del lab cargados.
 *
 * Uso:
 *   $env:NODE_PATH="$env:TEMP\pmu-pw\node_modules"
 *   $env:TEXTMUY_CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe'
 *   node tests/etiquetas-v2.browser.js
 */
const { chromium } = require('playwright');
const fs = require('node:fs');

const BASE = process.env.PMU_BASE || 'http://localhost:8091';
const PRODUCTO = process.env.PMU_V2_PRODUCTO || BASE + '/product/etiquetas-escolares-lab/';
const CHROME = process.env.TEXTMUY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
let mal = 0;
function chk(nombre, cond, detalle) {
    if (cond) { ok++; console.log('  OK   ' + nombre + (detalle ? ' | ' + detalle : '')); }
    else { mal++; console.log('  FALLA ' + nombre + (detalle ? ' | ' + detalle : '')); }
}
function pendiente(causa) {
    console.log('ETIQUETAS V2 FICHA: pendiente (' + causa + ')');
    process.exit(0);
}

(async () => {
    if (!fs.existsSync(CHROME)) { pendiente('Chrome no esta en ' + CHROME + ' (usa TEXTMUY_CHROME)'); }

    const browser = await chromium.launch({ executablePath: CHROME });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

    const errores = [];
    page.on('pageerror', (e) => errores.push('PAGEERROR: ' + String(e.message).slice(0, 120)));
    page.on('console', (m) => { if (m.type() === 'error') { errores.push('ERROR: ' + m.text().slice(0, 120)); } });

    const resp = await page.goto(PRODUCTO, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null);
    if (!resp || resp.status() >= 400) {
        await browser.close();
        pendiente('el producto no responde (' + PRODUCTO + ')');
    }
    await esperar(3500);
    await page.evaluate(() => {
        const m = document.getElementById('muyu-country-modal-overlay');
        if (m) { m.remove(); }
    });

    const panel = await page.evaluate(() => !!document.getElementById('mu-v2-panel'));
    if (!panel) {
        await browser.close();
        pendiente('el producto no tiene el panel v2 (flag v2 apagada o producto sin categorias 18/19)');
    }

    // 1. Init: panel visible, v1 oculto.
    const init = await page.evaluate(() => {
        const b = document.body;
        const p = document.getElementById('mu-v2-panel');
        const v1 = document.getElementById('mu-builder-container');
        return {
            ready: b.classList.contains('mu-v2-ready'),
            detalle: b.classList.contains('mu-v2-detalle'),
            panelVisible: !!p && p.offsetParent !== null,
            v1Visible: !!v1 && v1.offsetParent !== null
        };
    });
    chk('v2 inicializada muestra panel y oculta v1',
        init.ready && !init.detalle && init.panelVisible && !init.v1Visible, JSON.stringify(init));

    const elegirBtn = await page.evaluate(() => {
        const b = document.querySelector('.mu-v2-etapa--elegir');
        return {
            existe: !!b,
            label: b && b.querySelector('.mu-v2-etapa-titulo') ? b.querySelector('.mu-v2-etapa-titulo').textContent.trim() : '',
            fueraDeGrid: !!(b && !b.closest('.mu-v2-etapas'))
        };
    });
    chk('A medida es botón secundario fuera del grid de niveles',
        elegirBtn.existe && elegirBtn.label === 'A medida' && elegirBtn.fueraDeGrid,
        JSON.stringify(elegirBtn));

    // 2. Jardín default.
    // En ficha variable hay que tener un formato con variación válida para desbloquear etapas.
    let etapasListas = await page.evaluate(() => {
        const b = document.querySelector('[data-etapa="jardin"]');
        return !!b && !b.disabled;
    });
    if (!etapasListas) {
        await page.evaluate(() => {
            const sel = document.getElementById('pa_formato');
            if (sel) { sel.value = 'impresas'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        });
        await esperar(1500);
        etapasListas = await page.evaluate(() => {
            const b = document.querySelector('[data-etapa="jardin"]');
            return !!b && !b.disabled;
        });
    }
    if (!etapasListas) {
        await browser.close();
        pendiente('ficha variable sin variacion Impresas seleccionable para desbloquear etapas');
    }
    await page.click('[data-etapa="jardin"]');
    await esperar(400);
    const jardin = await page.evaluate(() => {
        const total = document.getElementById('mu-v2-total');
        const precio = document.getElementById('mu-v2-total-price');
        const v1Precio = document.getElementById('mu-final-price');
        const ropa = document.querySelector('[data-linea="ropa_premium"] [data-mu-v2-units]');
        const ver = document.getElementById('mu-v2-ver');
        return {
            totalVisible: !!total && total.offsetParent !== null,
            precio: precio ? precio.textContent.trim() : '',
            v1Precio: v1Precio ? v1Precio.textContent.trim() : '',
            ropa: ropa ? ropa.textContent : '',
            ver: ver ? ver.textContent.trim() : ''
        };
    });
    chk('Jardín default: total visible con precio de v1',
        jardin.totalVisible && jardin.precio.length > 0 && jardin.precio === jardin.v1Precio,
        JSON.stringify(jardin));
    chk('Jardín default: ropa 2 planchas = 10 etiquetas',
        /2 planchas traen 10 etiquetas/.test(jardin.ropa), jardin.ropa);
    chk('Jardín default: botón "Ver y ajustar"', /Ver y ajustar/.test(jardin.ver), jardin.ver);

    const pasos = await page.evaluate(() => {
        const nc = document.getElementById('mu-nombre-container');
        const nameHeader = document.querySelector('#mu-nombre-container .mu-o-section-header');
        const titulos = Array.from(document.querySelectorAll('.mu-v2-step-title'))
            .filter((el) => el.offsetParent !== null).map((el) => el.textContent.trim());
        const previewWrap = document.querySelector('.mu-v2-preview-wrap');
        const hintC = document.querySelector('[data-linea="cuadernos"] .mu-v2-hint');
        const hintTela = document.querySelector('[data-linea="tela"] .mu-v2-hint');
        const ahorro = document.getElementById('mu-v2-ahorro');
        const caseBtns = Array.from(document.querySelectorAll('#mu-nombre-container .mu-btn-case'))
            .map((b) => b.getAttribute('aria-label') || '');
        return {
            nameHeader: nameHeader ? nameHeader.textContent.trim() : '',
            titulos: titulos,
            previewInside: !!(nc && previewWrap && nc.contains(previewWrap)),
            caseBtns: caseBtns,
            hintCuadernos: hintC ? hintC.textContent : '',
            hintTela: hintTela ? hintTela.textContent : '',
            ahorro: ahorro ? ahorro.textContent : '',
            nudgeCount: document.querySelectorAll('.mu-v2-ahorro-falta').length
        };
    });
    chk('Paso 1: título, preview dentro del bloque nombre y aria-label en Aa/AA',
        /Paso 1/.test(pasos.nameHeader) && pasos.previewInside
        && pasos.caseBtns.indexOf('Primera mayúscula') !== -1
        && pasos.caseBtns.indexOf('MAYÚSCULAS') !== -1,
        JSON.stringify({ h: pasos.nameHeader, inside: pasos.previewInside, btns: pasos.caseBtns }));
    chk('Pasos 2 y 3 visibles',
        pasos.titulos.some((t) => /Paso 2/.test(t)) && pasos.titulos.some((t) => /Paso 3/.test(t)),
        JSON.stringify(pasos.titulos));
    chk('hints en planchas',
        /Sugerido: 1 a 2 planchas/.test(pasos.hintCuadernos)
        && /Sugerido: hasta 1 plancha/.test(pasos.hintTela),
        JSON.stringify({ cuadernos: pasos.hintCuadernos, tela: pasos.hintTela }));
    chk('ahorro total sin 2x1.5 y nudge único',
        /Ahorrás/.test(pasos.ahorro) && /Sumá 1 plancha más/.test(pasos.ahorro)
        && !/2x1\.5/.test(pasos.ahorro) && pasos.nudgeCount <= 1,
        pasos.ahorro);

    // 3. Stepper, material, corte y materias.
    await page.click('[data-linea="cuadernos"] .mu-v2-options-summary');
    await esperar(250);
    const antesQty = await page.evaluate(() => {
        const el = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-qty]');
        return el ? el.textContent.trim() : '';
    });
    await page.click('[data-linea="cuadernos"] [data-mu-v2-mas]');
    await esperar(300);
    const despuesQty = await page.evaluate(() => {
        const el = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-qty]');
        return el ? el.textContent.trim() : '';
    });
    chk('stepper suma planchas', antesQty === '1' && despuesQty === '2', antesQty + ' -> ' + despuesQty);

    await page.click('[data-linea="cuadernos"] [data-mu-v2-material][value="papel"]');
    await esperar(300);
    const papel = await page.evaluate(() => {
        const nota = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-vinilo-nota]');
        const label = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-material-label]');
        return { notaOculta: !nota || nota.hidden, label: label ? label.textContent : '' };
    });
    chk('material papel oculta nota de vinilo', papel.notaOculta && /Papel/.test(papel.label), JSON.stringify(papel));

    await page.click('[data-linea="cuadernos"] [data-mu-v2-material][value="vinilo"]');
    await esperar(300);
    const vinilo = await page.evaluate(() => {
        const nota = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-vinilo-nota]');
        const badge = document.querySelector('[data-linea="cuadernos"] input[value="vinilo"]');
        const lab = badge ? badge.closest('label') : null;
        return {
            notaVisible: !!nota && !nota.hidden,
            badge: lab && lab.querySelector('.mu-v2-price-badge') ? lab.querySelector('.mu-v2-price-badge').textContent : ''
        };
    });
    chk('material vinilo muestra nota y badge por plancha',
        vinilo.notaVisible && /\+\s.+/.test(vinilo.badge) && /por plancha/.test(vinilo.badge),
        JSON.stringify(vinilo));

    const corteAntes = await page.evaluate(() => {
        const c = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-corte]');
        return c ? c.checked : null;
    });
    await page.click('[data-linea="cuadernos"] [data-mu-v2-corte]');
    await esperar(250);
    const corteDespues = await page.evaluate(() => {
        const c = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-corte]');
        const s = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-status]');
        return { checked: c ? c.checked : null, status: s ? s.textContent : '' };
    });
    chk('corte alterna estado y texto "Sin cortar"', corteAntes === true && corteDespues.checked === false
        && /Sin cortar/.test(corteDespues.status), JSON.stringify(corteDespues));

    await page.click('[data-linea="cuadernos"] [data-mu-v2-materias]');
    await esperar(300);
    const materiasVacio = await page.evaluate(() => {
        const aviso = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-materias-aviso]');
        const ta = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-texto-materias]');
        return {
            avisoVisible: !!aviso && !aviso.hidden,
            taVisible: !!ta && ta.offsetParent !== null
        };
    });
    chk('materias activas vacías muestran aviso y textarea',
        materiasVacio.avisoVisible && materiasVacio.taVisible, JSON.stringify(materiasVacio));

    await page.fill('[data-linea="cuadernos"] [data-mu-v2-texto-materias]', 'Matemática\nLengua');
    await esperar(300);
    const materiasTexto = await page.evaluate(() => {
        const aviso = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-materias-aviso]');
        return { avisoOculto: !aviso || aviso.hidden };
    });
    chk('materias con texto ocultan aviso', materiasTexto.avisoOculto, JSON.stringify(materiasTexto));

    // 4. Ver y ajustar ida/vuelta + no representable.
    await page.click('#mu-v2-ver');
    await esperar(900);
    const detalle = await page.evaluate(() => {
        const b = document.body;
        const v1 = document.getElementById('mu-builder-container');
        const wrap = document.getElementById('mu-v2-volver-wrap');
        const btn = document.getElementById('mu-v2-volver');
        return {
            detalle: b.classList.contains('mu-v2-detalle'),
            ready: b.classList.contains('mu-v2-ready'),
            v1Visible: !!v1 && v1.offsetParent !== null,
            wrapVisible: !!wrap && !wrap.hidden && wrap.offsetParent !== null,
            volver: btn ? btn.textContent.trim() : ''
        };
    });
    chk('"Ver y ajustar" cambia a detalle con v1 visible y retorno "Volver al paso a paso"',
        detalle.detalle && !detalle.ready && detalle.v1Visible && detalle.wrapVisible
        && /Volver al paso a paso/.test(detalle.volver),
        JSON.stringify(detalle));

    await page.click('#mu-v2-volver');
    await esperar(900);
    const vuelta = await page.evaluate(() => {
        const b = document.body;
        return {
            ready: b.classList.contains('mu-v2-ready'),
            detalle: b.classList.contains('mu-v2-detalle'),
            activa: document.querySelector('[data-linea="cuadernos"] .mu-v2-line-check')
                ? document.querySelector('[data-linea="cuadernos"] .mu-v2-line-check').checked : null
        };
    });
    chk('"Volver al paso a paso" restaura ready y quita detalle',
        vuelta.ready && !vuelta.detalle && vuelta.activa === true, JSON.stringify(vuelta));

    await page.evaluate(() => {
        if (window.MU && typeof window.MU.setMode === 'function') { window.MU.setMode('super_pack'); }
        if (window.MU && typeof window.MU.toggleBuilder === 'function') { window.MU.toggleBuilder(true); }
    });
    await esperar(600);
    const noRep = await page.evaluate(() => {
        const b = document.body;
        const aviso = document.getElementById('mu-v2-volver-aviso');
        const reset = document.getElementById('mu-v2-reset');
        return {
            detalle: b.classList.contains('mu-v2-detalle'),
            ready: b.classList.contains('mu-v2-ready'),
            avisoVisible: !!aviso && !aviso.hidden,
            avisoTexto: aviso ? aviso.textContent.trim() : '',
            resetVisible: !!reset && !reset.hidden,
            resetTexto: reset ? reset.textContent.trim() : ''
        };
    });
    chk('Super Pack se detecta como no representable con aviso y "Empezar de nuevo"',
        noRep.detalle && !noRep.ready && noRep.avisoVisible && noRep.resetVisible
        && /empezá de nuevo/i.test(noRep.avisoTexto) && /Empezar de nuevo/.test(noRep.resetTexto),
        JSON.stringify(noRep));

    await page.click('#mu-v2-reset');
    await esperar(700);
    const reinicio = await page.evaluate(() => {
        const b = document.body;
        return { ready: b.classList.contains('mu-v2-ready'), detalle: b.classList.contains('mu-v2-detalle') };
    });
    chk('reiniciar vuelve a ready', reinicio.ready && !reinicio.detalle, JSON.stringify(reinicio));

    // 5. Variaciones (si la ficha es variable).
    const esVariable = await page.evaluate(() => !!document.querySelector('form.variations_form'));
    if (esVariable) {
        const sinVar = await page.evaluate(() => {
            const sel = document.getElementById('pa_formato');
            if (sel) { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            return !!sel;
        });
        if (sinVar) {
            await esperar(700);
            const sinVariacion = await page.evaluate(() => {
                const aviso = document.getElementById('mu-v2-aviso');
                return { visible: !!aviso && !aviso.hidden, texto: aviso ? aviso.textContent : '' };
            });
            chk('variable sin formato muestra aviso y bloquea',
                sinVariacion.visible && /Primero elegí el formato Impresas\./.test(sinVariacion.texto),
                JSON.stringify(sinVariacion));

            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'digitales'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(700);
            const digital = await page.evaluate(() => {
                const b = document.body;
                const p = document.getElementById('mu-v2-panel');
                return { ready: b.classList.contains('mu-v2-ready'), panelVisible: !!p && p.offsetParent !== null };
            });
            chk('formato digitales oculta v2', !digital.ready && !digital.panelVisible, JSON.stringify(digital));

            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'impresas'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(1200);
            const impresas = await page.evaluate(() => {
                const b = document.body;
                const p = document.getElementById('mu-v2-panel');
                return { ready: b.classList.contains('mu-v2-ready'), panelVisible: !!p && p.offsetParent !== null };
            });
            chk('formato impresas vuelve a mostrar v2',
                impresas.ready && impresas.panelVisible, JSON.stringify(impresas));

            await page.click('[data-etapa="jardin"]');
            await esperar(400);
            await page.click('[data-linea="cuadernos"] [data-mu-v2-mas]');
            await esperar(350);
            const antesAlt = await page.evaluate(() => ({
                etapa: window.MUV2 && window.MUV2.state.etapa,
                qty: window.MUV2 && window.MUV2.state.lineas.cuadernos ? window.MUV2.state.lineas.cuadernos.qty : null
            }));
            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'digitales'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(900);
            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'impresas'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(1500);
            const despuesAlt = await page.evaluate(() => ({
                ready: document.body.classList.contains('mu-v2-ready'),
                etapa: window.MUV2 && window.MUV2.state.etapa,
                qty: window.MUV2 && window.MUV2.state.lineas.cuadernos ? window.MUV2.state.lineas.cuadernos.qty : null
            }));
            chk('alternar digitales -> impresas preserva etapa y cantidad',
                antesAlt.etapa === 'jardin' && antesAlt.qty === 2
                && despuesAlt.ready && despuesAlt.etapa === 'jardin' && despuesAlt.qty === 2,
                JSON.stringify({ antesAlt, despuesAlt }));
        }
    } else {
        console.log('  info  ficha simple: no hay variaciones para probar');
    }

    // 6. Preview con <script> y acentos.
    await page.evaluate(() => {
        const input = document.getElementById('nombre_personalizado');
        if (!input) { return; }
        input.value = 'Ñoño <script>alert(1)</script>';
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await esperar(250);
    const preview = await page.evaluate(() => {
        const el = document.querySelector('[data-mu-v2-preview-name]');
        return {
            texto: el ? el.textContent : '',
            scripts: el ? el.querySelectorAll('script').length : -1,
            dentroNombre: !!(el && el.closest('#mu-nombre-container'))
        };
    });
    chk('preview respeta acentos, pinta <script> como texto y vive en el Paso 1',
        /^Ñoño <script>/.test(preview.texto) && preview.texto.length <= 25
        && preview.scripts === 0 && preview.dentroNombre,
        JSON.stringify(preview));

    // 7. Viewport 390 y 360: sin scroll horizontal.
    for (const ancho of [390, 360]) {
        await page.setViewportSize({ width: ancho, height: 844 });
        await esperar(500);
        const movil = await page.evaluate(() => ({
            desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth
        }));
        chk(ancho + 'px sin scroll horizontal', movil.desborde <= 1, 'desborde=' + movil.desborde);
    }

    // 7b. Foco visible por teclado en v2.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        window.scrollTo(0, 0);
    });
    let foco = null;
    for (let i = 0; i < 90; i++) {
        await page.keyboard.press('Tab');
        foco = await page.evaluate(() => {
            const el = document.activeElement;
            if (!el || !el.closest) { return null; }
            if (!(el.closest('#mu-v2-panel') || el.closest('#mu-nombre-container') || el.closest('#mu-v2-volver-wrap'))) {
                return null;
            }
            const cs = window.getComputedStyle(el);
            return {
                tag: el.tagName,
                texto: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40),
                outline: cs.outlineStyle,
                ancho: cs.outlineWidth
            };
        });
        if (foco) { break; }
    }
    chk('foco por teclado visible en controles v2',
        !!foco && foco.outline !== 'none' && parseFloat(foco.ancho) >= 2, JSON.stringify(foco));

    // 8. Fallo del JS v2: v1 sigue visible/usable.
    const pageSinV2 = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await pageSinV2.route('**/addon-etiquetas-v2.js*', (route) => route.abort());
    const respSin = await pageSinV2.goto(PRODUCTO, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => null);
    if (respSin && respSin.status() < 400) {
        await esperar(3000);
        await pageSinV2.evaluate(() => {
            const m = document.getElementById('muyu-country-modal-overlay');
            if (m) { m.remove(); }
        });
        const fallback = await pageSinV2.evaluate(() => {
            const b = document.body;
            const p = document.getElementById('mu-v2-panel');
            const v1 = document.getElementById('mu-builder-container');
            const data = document.getElementById('mu_data_input');
            return {
                ready: b.classList.contains('mu-v2-ready'),
                panelVisible: !!p && p.offsetParent !== null,
                v1Visible: !!v1 && v1.offsetParent !== null,
                dataEnabled: !!data && !data.disabled
            };
        });
        chk('si falla JS v2, v1 sigue visible y operativa',
            !fallback.ready && !fallback.panelVisible && fallback.v1Visible && fallback.dataEnabled,
            JSON.stringify(fallback));
        await pageSinV2.evaluate(() => {
            const btns = document.querySelectorAll('#row-plancha_cuadernos .mu-qty-btn');
            if (btns.length > 1) { btns[1].click(); }
        });
        await esperar(500);
        const compra = await pageSinV2.evaluate(() => {
            const btn = document.querySelector('form.cart .single_add_to_cart_button');
            const data = document.getElementById('mu_data_input');
            return {
                cta: !!btn && !btn.disabled && !btn.classList.contains('disabled'),
                data: !!data && !data.disabled && data.value.length > 10
            };
        });
        chk('si falla JS v2, v1 permite seleccionar y comprar',
            compra.cta && compra.data, JSON.stringify(compra));
    }
    await pageSinV2.close();

    chk('sin errores de pagina', errores.length === 0, errores.slice(0, 3).join(' | '));

    await browser.close();
    console.log((mal === 0 ? 'ETIQUETAS V2 FICHA OK (' : 'ETIQUETAS V2 FICHA FALLA (')
        + ok + '/' + (ok + mal) + ' checks)');
    process.exit(mal === 0 ? 0 : 1);
})();