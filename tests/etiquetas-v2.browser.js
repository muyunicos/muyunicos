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

    // 1. Init: panel visible, Paso 1 con stepper, v1 y CTA ocultos.
    const init = await page.evaluate(() => {
        const b = document.body;
        const p = document.getElementById('mu-v2-panel');
        const v1 = document.getElementById('mu-builder-container');
        const steps = document.querySelector('.mu-v2-steps');
        const nc = document.getElementById('mu-nombre-container');
        const btns = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        const next = document.getElementById('mu-v2-paso1-next');
        return {
            ready: b.classList.contains('mu-v2-ready'),
            detalle: b.classList.contains('mu-v2-detalle'),
            paso1: b.classList.contains('mu-v2-paso-1'),
            paso2: b.classList.contains('mu-v2-paso-2'),
            paso3: b.classList.contains('mu-v2-paso-3'),
            panelVisible: !!p && p.offsetParent !== null,
            v1Visible: !!v1 && v1.offsetParent !== null,
            stepsVisible: !!steps && steps.offsetParent !== null,
            stepsBeforeName: !!(steps && nc && (steps.compareDocumentPosition(nc) & Node.DOCUMENT_POSITION_FOLLOWING)),
            stepsCount: btns.length,
            active: btns.filter((x) => x.classList.contains('is-active')).map((x) => x.getAttribute('data-paso')),
            disabled: btns.map((x) => !!x.disabled),
            ariaCurrent: btns.map((x) => x.getAttribute('aria-current') || ''),
            nameVisible: !!nc && nc.offsetParent !== null,
            ctaVisible: !!cta && cta.offsetParent !== null,
            nextDisabled: !!next && next.disabled,
            notaCount: document.querySelectorAll('.mu-v2-nota').length,
            copyCount: document.querySelectorAll('.mu-v2-etapa-copy').length
        };
    });
    chk('v2 iniciada en Paso 1: stepper 3 pasos, v1 y CTA ocultos',
        init.ready && !init.detalle && init.paso1 && !init.paso2 && !init.paso3
        && init.panelVisible && !init.v1Visible && init.stepsVisible && init.stepsBeforeName
        && init.stepsCount === 3 && init.active.join(',') === '1'
        && init.disabled.join(',') === 'false,true,true'
        && init.ariaCurrent.join(',') === 'step,,'
        && init.nameVisible && !init.ctaVisible && init.nextDisabled
        && init.notaCount === 0 && init.copyCount === 0,
        JSON.stringify(init));

    const elegirBtn = await page.evaluate(() => {
        const b = document.querySelector('.mu-v2-etapa--elegir');
        return {
            existe: !!b,
            label: b && b.querySelector('.mu-v2-etapa-titulo') ? b.querySelector('.mu-v2-etapa-titulo').textContent.trim() : '',
            copyDentro: !!(b && b.querySelector('.mu-v2-etapa-copy')),
            fueraDeGrid: !!(b && !b.closest('.mu-v2-etapas'))
        };
    });
    chk('Kit a medida es botón secundario fuera del grid, solo con título',
        elegirBtn.existe && elegirBtn.label === 'Kit a medida' && !elegirBtn.copyDentro && elegirBtn.fueraDeGrid,
        JSON.stringify(elegirBtn));

    // 1b. En ficha variable, Impresas con variación válida antes de avanzar.
    const esVariable = await page.evaluate(() => !!document.querySelector('form.variations_form'));
    let formatoListo = true;
    if (esVariable) {
        formatoListo = await page.evaluate(() => {
            const sel = document.getElementById('pa_formato');
            return !!sel && String(sel.value || '').toLowerCase() === 'impresas'
                && !document.querySelector('[data-etapa="jardin"]').disabled;
        });
        if (!formatoListo) {
            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'impresas'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(1500);
            formatoListo = await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                return !!sel && String(sel.value || '').toLowerCase() === 'impresas'
                    && !document.querySelector('[data-etapa="jardin"]').disabled;
            });
        }
    }
    if (!formatoListo) {
        await browser.close();
        pendiente('ficha variable sin variacion Impresas seleccionable para desbloquear el paso 2');
    }

    // 2. Paso 1: nombre valida en vivo y habilita Siguiente / Paso 2.
    await page.fill('#nombre_personalizado', 'Ana Pérez');
    await esperar(300);
    const paso1 = await page.evaluate(() => {
        const nc = document.getElementById('mu-nombre-container');
        const nameHeader = document.querySelector('#mu-nombre-container .mu-o-section-header');
        const previewWrap = document.querySelector('.mu-v2-preview-wrap');
        const previewName = document.querySelector('[data-mu-v2-preview-name]');
        const next = document.getElementById('mu-v2-paso1-next');
        const steps = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        const caseBtns = Array.from(document.querySelectorAll('#mu-nombre-container .mu-btn-case'))
            .map((b) => b.getAttribute('aria-label') || '');
        return {
            nameHeader: nameHeader ? nameHeader.textContent.trim() : '',
            previewInside: !!(nc && previewWrap && nc.contains(previewWrap)),
            previewTexto: previewName ? previewName.textContent.trim() : '',
            nextDisabled: !!next && next.disabled,
            stepsDisabled: steps.map((x) => !!x.disabled),
            stepsDone: steps.map((x) => x.classList.contains('is-done')),
            caseBtns: caseBtns,
            ctaVisible: !!cta && cta.offsetParent !== null,
            notaCount: document.querySelectorAll('.mu-v2-nota').length
        };
    });
    chk('Paso 1: nombre valida en vivo, preview y Siguiente quedan habilitados',
        /Escribí el nombre/.test(paso1.nameHeader) && paso1.previewInside
        && paso1.previewTexto === 'Ana Pérez' && paso1.nextDisabled === false
        && paso1.stepsDisabled.join(',') === 'false,false,true'
        && paso1.stepsDone.join(',') === 'false,false,false'
        && paso1.caseBtns.indexOf('Primera mayúscula') !== -1
        && paso1.caseBtns.indexOf('MAYÚSCULAS') !== -1
        && !paso1.ctaVisible && paso1.notaCount === 0,
        JSON.stringify(paso1));

    // 3. Paso 1 -> Paso 2 con Siguiente.
    await page.click('#mu-v2-paso1-next');
    await esperar(450);
    const paso2 = await page.evaluate(() => {
        const b = document.body;
        const nc = document.getElementById('mu-nombre-container');
        const p2 = document.getElementById('mu-v2-paso-2');
        const body = document.getElementById('mu-v2-body');
        const detalle = document.getElementById('mu-v2-pack-detalle');
        const next = document.getElementById('mu-v2-paso2-next');
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        const steps = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
        const active = steps.find((x) => x.classList.contains('is-active'));
        const pill = active ? active.querySelector('.mu-v2-step-pill') : null;
        return {
            paso2: b.classList.contains('mu-v2-paso-2'),
            paso1: b.classList.contains('mu-v2-paso-1'),
            paso3: b.classList.contains('mu-v2-paso-3'),
            nameVisible: !!nc && nc.offsetParent !== null,
            p2Visible: !!p2 && p2.offsetParent !== null,
            bodyVisible: !!body && body.offsetParent !== null,
            titulo: p2 && p2.querySelector('.mu-v2-step-title') ? p2.querySelector('.mu-v2-step-title').textContent.trim() : '',
            detalle: detalle ? detalle.textContent.trim() : '',
            nextDisabled: !!next && next.disabled,
            ctaVisible: !!cta && cta.offsetParent !== null,
            active: active ? active.getAttribute('data-paso') : '',
            pill: pill ? pill.textContent.trim() : '',
            done: steps.map((x) => x.classList.contains('is-done')),
            disabled: steps.map((x) => !!x.disabled),
            cardsCopy: p2 ? p2.querySelectorAll('.mu-v2-etapa-copy').length : -1
        };
    });
    chk('Paso 2: píldora PASO 2, nombre oculto, detalle sin selección y Siguiente bloqueado',
        paso2.paso2 && !paso2.paso1 && !paso2.paso3 && !paso2.nameVisible
        && paso2.p2Visible && !paso2.bodyVisible
        && /Elegí el kit/.test(paso2.titulo)
        && /Elegí un kit para ver el detalle\./.test(paso2.detalle)
        && paso2.nextDisabled && !paso2.ctaVisible
        && paso2.active === '2' && paso2.pill === 'PASO 2'
        && paso2.done.join(',') === 'true,false,false'
        && paso2.disabled.join(',') === 'false,false,true'
        && paso2.cardsCopy === 0,
        JSON.stringify(paso2));

    // 4. Seleccionar Jardín solo actualiza detalle y no salta al Paso 3.
    await page.click('[data-etapa="jardin"]');
    await esperar(500);
    const paso2sel = await page.evaluate(() => {
        const b = document.body;
        const detalle = document.getElementById('mu-v2-pack-detalle');
        const next = document.getElementById('mu-v2-paso2-next');
        const card = document.querySelector('[data-etapa="jardin"]');
        const steps = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
        return {
            paso2: b.classList.contains('mu-v2-paso-2'),
            paso3: b.classList.contains('mu-v2-paso-3'),
            detalle: detalle ? detalle.textContent.trim() : '',
            nextDisabled: !!next && next.disabled,
            activeCard: !!card && card.classList.contains('active'),
            cardCopy: !!(card && card.querySelector('.mu-v2-etapa-copy')),
            stepsDisabled: steps.map((x) => !!x.disabled)
        };
    });
    chk('Paso 2: tarjeta solo selecciona kit, muestra detalle debajo y desbloquea Paso 3',
        paso2sel.paso2 && !paso2sel.paso3 && paso2sel.activeCard && !paso2sel.cardCopy
        && /Para la mochila, los tapers y la ropa/.test(paso2sel.detalle)
        && /Kit de etiquetas impermeables para vasito, tapers, ropa, mochila/.test(paso2sel.detalle)
        && !/Muchas familias/.test(paso2sel.detalle)
        && !paso2sel.nextDisabled && paso2sel.stepsDisabled.join(',') === 'false,false,false',
        JSON.stringify(paso2sel));

    // 5. Paso 2 -> Paso 3 con el stepper.
    await page.click('.mu-v2-steps [data-paso="3"]');
    await esperar(600);
    const jardin = await page.evaluate(() => {
        const b = document.body;
        const total = document.getElementById('mu-v2-total');
        const precio = document.getElementById('mu-v2-total-price');
        const v1Precio = document.getElementById('mu-final-price');
        const ropa = document.querySelector('[data-linea="ropa_premium"] [data-mu-v2-units]');
        const ver = document.getElementById('mu-v2-ver');
        const body = document.getElementById('mu-v2-body');
        const p2 = document.getElementById('mu-v2-paso-2');
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        const steps = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
        const active = steps.find((x) => x.classList.contains('is-active'));
        const pill = active ? active.querySelector('.mu-v2-step-pill') : null;
        return {
            paso3: b.classList.contains('mu-v2-paso-3'),
            bodyVisible: !!body && body.offsetParent !== null,
            p2Visible: !!p2 && p2.offsetParent !== null,
            totalVisible: !!total && total.offsetParent !== null,
            precio: precio ? precio.textContent.trim() : '',
            v1Precio: v1Precio ? v1Precio.textContent.trim() : '',
            ropa: ropa ? ropa.textContent : '',
            ver: ver ? ver.textContent.trim() : '',
            ctaVisible: !!cta && cta.offsetParent !== null,
            active: active ? active.getAttribute('data-paso') : '',
            pill: pill ? pill.textContent.trim() : '',
            done: steps.map((x) => x.classList.contains('is-done')),
            disabled: steps.map((x) => !!x.disabled)
        };
    });
    chk('Paso 3: título/kit visible, píldora PASO 3 y CTA visible',
        jardin.paso3 && jardin.bodyVisible && !jardin.p2Visible && jardin.ctaVisible
        && jardin.active === '3' && jardin.pill === 'PASO 3'
        && jardin.done.join(',') === 'true,true,false'
        && jardin.disabled.join(',') === 'false,false,false',
        JSON.stringify(jardin));
    chk('Jardín default: total visible con precio de v1',
        jardin.totalVisible && jardin.precio.length > 0 && jardin.precio === jardin.v1Precio,
        JSON.stringify({ totalVisible: jardin.totalVisible, precio: jardin.precio, v1: jardin.v1Precio }));
    chk('Jardín default: ropa 2 planchas = 10 etiquetas',
        /2 planchas traen 10 etiquetas/.test(jardin.ropa), jardin.ropa);
    chk('Jardín default: botón "Ver y ajustar"', /Ver y ajustar/.test(jardin.ver), jardin.ver);

    const pasos = await page.evaluate(() => {
        const titulos = Array.from(document.querySelectorAll('.mu-v2-step-title'))
            .filter((el) => el.offsetParent !== null).map((el) => el.textContent.trim());
        const hintC = document.querySelector('[data-linea="cuadernos"] .mu-v2-hint');
        const hintTela = document.querySelector('[data-linea="tela"] .mu-v2-hint');
        const ahorro = document.getElementById('mu-v2-ahorro');
        return {
            titulos: titulos,
            hintCuadernos: hintC ? hintC.textContent : '',
            hintTela: hintTela ? hintTela.textContent : '',
            ahorro: ahorro ? ahorro.textContent : '',
            nudgeCount: document.querySelectorAll('.mu-v2-ahorro-falta').length
        };
    });
    chk('Paso 3: título "Revisá tu kit" y sin títulos de pasos 1/2 visibles',
        pasos.titulos.some((t) => /Revisá tu kit/.test(t))
        && !pasos.titulos.some((t) => /Elegí el kit|Escribí el nombre/.test(t)),
        JSON.stringify(pasos.titulos));
    chk('hints en planchas',
        /Sugerido: 1 a 2 planchas/.test(pasos.hintCuadernos)
        && /Sugerido: hasta 1 plancha/.test(pasos.hintTela),
        JSON.stringify({ cuadernos: pasos.hintCuadernos, tela: pasos.hintTela }));
    chk('ahorro total sin 2x1.5 y nudge único',
        /Ahorrás/.test(pasos.ahorro) && /Sumá 1 plancha más/.test(pasos.ahorro)
        && !/2x1\.5/.test(pasos.ahorro) && pasos.nudgeCount <= 1,
        pasos.ahorro);

    const copyJardin = await page.evaluate(() => {
        const fila = document.querySelector('[data-linea="cuadernos"]');
        const ropa = document.querySelector('[data-linea="ropa_premium"]');
        const summary = fila ? fila.querySelector('.mu-v2-options-summary') : null;
        const material = fila ? fila.querySelector('[data-mu-v2-material-label]') : null;
        const status = fila ? fila.querySelector('[data-mu-v2-status]') : null;
        const presentacion = fila ? fila.querySelector('.mu-v2-line-presentacion') : null;
        const titulo = fila ? fila.querySelector('.mu-v2-line-title') : null;
        const tituloRopa = ropa ? ropa.querySelector('.mu-v2-line-title') : null;
        const mas = document.getElementById('mu-v2-mas');
        return {
            titulo: titulo ? titulo.textContent.trim() : '',
            tituloRopa: tituloRopa ? tituloRopa.textContent.trim() : '',
            presentacion: presentacion ? presentacion.textContent.trim() : '',
            material: material ? material.textContent.trim() : '',
            status: status ? status.textContent.trim() : '',
            summary: summary ? summary.textContent.trim() : '',
            materias: !!document.querySelector('[data-linea="cuadernos"] [data-mu-v2-materias]'),
            usoCount: document.querySelectorAll('.mu-v2-line-uso').length,
            medidaCount: document.querySelectorAll('.mu-v2-line-medida').length,
            masTitulo: mas && mas.querySelector('.mu-v2-mas-titulo') ? mas.querySelector('.mu-v2-mas-titulo').textContent.trim() : '',
            masSugerencia: mas && mas.querySelector('.mu-v2-mas-sugerencia') ? mas.querySelector('.mu-v2-mas-sugerencia').textContent.trim() : ''
        };
    });
    chk('Jardín: copy de líneas, sin uso/medida, resumen Material y corte y sin materias',
        copyJardin.titulo === 'Para tapers, vasos y objetos'
        && copyJardin.tituloRopa === 'Para ropa (planchables)'
        && copyJardin.presentacion === 'Etiquetas de 6,5 × 3,5 cm'
        && copyJardin.material === 'Material: Vinilo (impermeable)'
        && copyJardin.status === 'Listas para usar'
        && copyJardin.summary === 'Material y corte'
        && !copyJardin.materias && copyJardin.usoCount === 0 && copyJardin.medidaCount === 0
        && /¿Sumamos más etiquetas\?/.test(copyJardin.masTitulo)
        && /Muchas familias también agregan etiquetas para útiles y para coser\./.test(copyJardin.masSugerencia),
        JSON.stringify(copyJardin));

    // 5b. Stepper vuelve a Paso 2 y Siguiente regresa a Paso 3.
    await page.click('.mu-v2-steps [data-paso="2"]');
    await esperar(350);
    const vueltaPaso2 = await page.evaluate(() => ({
        paso2: document.body.classList.contains('mu-v2-paso-2'),
        p2Visible: !!document.getElementById('mu-v2-paso-2') && document.getElementById('mu-v2-paso-2').offsetParent !== null,
        nextDisabled: !!document.getElementById('mu-v2-paso2-next') && document.getElementById('mu-v2-paso2-next').disabled,
        activa: !!document.querySelector('[data-etapa="jardin"]').classList.contains('active')
    }));
    chk('stepper permite volver a Pasos anteriores (Paso 2 conserva pack)',
        vueltaPaso2.paso2 && vueltaPaso2.p2Visible && !vueltaPaso2.nextDisabled && vueltaPaso2.activa,
        JSON.stringify(vueltaPaso2));
    await page.click('#mu-v2-paso2-next');
    await esperar(500);
    const vueltaPaso3 = await page.evaluate(() => ({
        paso3: document.body.classList.contains('mu-v2-paso-3'),
        bodyVisible: !!document.getElementById('mu-v2-body') && document.getElementById('mu-v2-body').offsetParent !== null
    }));
    chk('Siguiente desde Paso 2 vuelve a mostrar Paso 3',
        vueltaPaso3.paso3 && vueltaPaso3.bodyVisible, JSON.stringify(vueltaPaso3));

    // 5c. Primaria conserva materias (Jardín las oculta).
    await page.click('.mu-v2-steps [data-paso="2"]');
    await esperar(350);
    await page.click('[data-etapa="primaria"]');
    await esperar(450);
    await page.click('#mu-v2-paso2-next');
    await esperar(600);
    const primariaBase = await page.evaluate(() => {
        const fila = document.querySelector('[data-linea="cuadernos"]');
        const summary = fila ? fila.querySelector('.mu-v2-options-summary') : null;
        const chkMat = fila ? fila.querySelector('[data-mu-v2-materias]') : null;
        const masSug = document.querySelector('.mu-v2-mas-sugerencia');
        return {
            summary: summary ? summary.textContent.trim() : '',
            tieneMaterias: !!chkMat,
            sugerenciaMas: masSug ? masSug.textContent.trim() : ''
        };
    });
    chk('Primaria conserva resumen Material, corte y materias y sugerencia',
        primariaBase.summary === 'Material, corte y materias' && primariaBase.tieneMaterias
        && /Muchas familias también agregan etiquetas para la ropa y la mochila\./.test(primariaBase.sugerenciaMas),
        JSON.stringify(primariaBase));

    await page.click('[data-linea="cuadernos"] .mu-v2-options-summary');
    await esperar(250);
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
    chk('materias activas vacías muestran aviso y textarea (Primaria)',
        materiasVacio.avisoVisible && materiasVacio.taVisible, JSON.stringify(materiasVacio));

    await page.fill('[data-linea="cuadernos"] [data-mu-v2-texto-materias]', 'Matemática\nLengua');
    await esperar(300);
    const materiasTexto = await page.evaluate(() => {
        const aviso = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-materias-aviso]');
        return { avisoOculto: !aviso || aviso.hidden };
    });
    chk('materias con texto ocultan aviso (Primaria)', materiasTexto.avisoOculto, JSON.stringify(materiasTexto));

    await page.click('.mu-v2-steps [data-paso="2"]');
    await esperar(350);
    await page.click('[data-etapa="jardin"]');
    await esperar(450);
    await page.click('#mu-v2-paso2-next');
    await esperar(600);

    // 6. Stepper, material y corte.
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

    const sinMateriasJardin = await page.evaluate(() => ({
        chk: !!document.querySelector('[data-linea="cuadernos"] [data-mu-v2-materias]'),
        texto: !!document.querySelector('[data-linea="cuadernos"] [data-mu-v2-texto-materias]')
    }));
    chk('Jardín no renderiza checkbox ni textarea de materias',
        !sinMateriasJardin.chk && !sinMateriasJardin.texto, JSON.stringify(sinMateriasJardin));

// 4. Ver y ajustar: detalle v1 con stepper en Paso 3 y retorno por stepper.
    await page.click('#mu-v2-ver');
    await esperar(900);
    const detalle = await page.evaluate(() => {
        const b = document.body;
        const v1 = document.getElementById('mu-builder-container');
        const steps = document.querySelector('.mu-v2-steps');
        const active = document.querySelector('.mu-v2-steps [data-paso].is-active');
        const pill = active ? active.querySelector('.mu-v2-step-pill') : null;
        const wrap = document.getElementById('mu-v2-volver-wrap');
        const btn = document.getElementById('mu-v2-volver');
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        const nc = document.getElementById('mu-nombre-container');
        const p = document.getElementById('mu-v2-panel');
        return {
            detalle: b.classList.contains('mu-v2-detalle'),
            ready: b.classList.contains('mu-v2-ready'),
            paso3: b.classList.contains('mu-v2-paso-3'),
            v1Visible: !!v1 && v1.offsetParent !== null,
            panelVisible: !!p && p.offsetParent !== null,
            stepsVisible: !!steps && steps.offsetParent !== null,
            active: active ? active.getAttribute('data-paso') : '',
            pill: pill ? pill.textContent.trim() : '',
            wrapVisible: !!wrap && !wrap.hidden && wrap.offsetParent !== null,
            volverBtn: !!btn,
            ctaVisible: !!cta && cta.offsetParent !== null,
            nameVisible: !!nc && nc.offsetParent !== null
        };
    });
    chk('"Ver y ajustar" muestra v1 con stepper visible en Paso 3 y sin botón redundante',
        detalle.detalle && !detalle.ready && detalle.paso3 && detalle.v1Visible
        && !detalle.panelVisible && detalle.stepsVisible && detalle.active === '3'
        && detalle.pill === 'PASO 3' && !detalle.wrapVisible && !detalle.volverBtn
        && detalle.ctaVisible && !detalle.nameVisible,
        JSON.stringify(detalle));

    await page.click('.mu-v2-steps [data-paso="2"]');
    await esperar(800);
    const vuelta2 = await page.evaluate(() => {
        const b = document.body;
        const p2 = document.getElementById('mu-v2-paso-2');
        const card = document.querySelector('[data-etapa="jardin"]');
        const next = document.getElementById('mu-v2-paso2-next');
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        return {
            ready: b.classList.contains('mu-v2-ready'),
            detalle: b.classList.contains('mu-v2-detalle'),
            paso2: b.classList.contains('mu-v2-paso-2'),
            p2Visible: !!p2 && p2.offsetParent !== null,
            activa: !!card && card.classList.contains('active'),
            nextDisabled: !!next && next.disabled,
            ctaVisible: !!cta && cta.offsetParent !== null
        };
    });
    chk('stepper desde detalle vuelve a Paso 2 conservando pack',
        vuelta2.ready && !vuelta2.detalle && vuelta2.paso2 && vuelta2.p2Visible
        && vuelta2.activa && !vuelta2.nextDisabled && !vuelta2.ctaVisible,
        JSON.stringify(vuelta2));

    await page.click('.mu-v2-steps [data-paso="3"]');
    await esperar(700);
    const vuelta3 = await page.evaluate(() => {
        const b = document.body;
        const body = document.getElementById('mu-v2-body');
        const chkC = document.querySelector('[data-linea="cuadernos"] .mu-v2-line-check');
        return {
            paso3: b.classList.contains('mu-v2-paso-3'),
            bodyVisible: !!body && body.offsetParent !== null,
            activa: chkC ? chkC.checked : null,
            qty: window.MUV2 && window.MUV2.state.lineas.cuadernos ? window.MUV2.state.lineas.cuadernos.qty : null
        };
    });
    chk('stepper vuelve a Paso 3 conservando selección y cantidades',
        vuelta3.paso3 && vuelta3.bodyVisible && vuelta3.activa === true && vuelta3.qty === 2,
        JSON.stringify(vuelta3));

    await page.evaluate(() => {
        if (window.MU && typeof window.MU.setMode === 'function') { window.MU.setMode('super_pack'); }
        if (window.MU && typeof window.MU.toggleBuilder === 'function') { window.MU.toggleBuilder(true); }
    });
    await esperar(600);
    const noRep = await page.evaluate(() => {
        const b = document.body;
        const aviso = document.getElementById('mu-v2-volver-aviso');
        const reset = document.getElementById('mu-v2-reset');
        const steps = document.querySelector('.mu-v2-steps');
        const active = document.querySelector('.mu-v2-steps [data-paso].is-active');
        return {
            detalle: b.classList.contains('mu-v2-detalle'),
            ready: b.classList.contains('mu-v2-ready'),
            stepsVisible: !!steps && steps.offsetParent !== null,
            active: active ? active.getAttribute('data-paso') : '',
            avisoVisible: !!aviso && !aviso.hidden,
            avisoTexto: aviso ? aviso.textContent.trim() : '',
            resetVisible: !!reset && !reset.hidden,
            resetTexto: reset ? reset.textContent.trim() : '',
            volverBtn: !!document.getElementById('mu-v2-volver')
        };
    });
    chk('Super Pack se detecta como no representable con aviso y "Empezar de nuevo"',
        noRep.detalle && !noRep.ready && noRep.stepsVisible && noRep.active === '3'
        && noRep.avisoVisible && noRep.resetVisible && !noRep.volverBtn
        && /empezá de nuevo/i.test(noRep.avisoTexto) && /Empezar de nuevo/.test(noRep.resetTexto),
        JSON.stringify(noRep));

    await page.click('#mu-v2-reset');
    await esperar(800);
    const reinicio = await page.evaluate(() => {
        const b = document.body;
        const nc = document.getElementById('mu-nombre-container');
        const active = document.querySelector('.mu-v2-steps [data-paso].is-active');
        return {
            ready: b.classList.contains('mu-v2-ready'),
            detalle: b.classList.contains('mu-v2-detalle'),
            paso1: b.classList.contains('mu-v2-paso-1'),
            nameVisible: !!nc && nc.offsetParent !== null,
            active: active ? active.getAttribute('data-paso') : ''
        };
    });
    chk('reiniciar vuelve a Paso 1',
        reinicio.ready && !reinicio.detalle && reinicio.paso1 && reinicio.nameVisible && reinicio.active === '1',
        JSON.stringify(reinicio));

    // 4b. Kit a medida: se elige en Paso 2 y recién Siguiente entra a v1 en Paso 3.
    await page.click('#mu-v2-paso1-next');
    await esperar(450);
    await page.click('[data-etapa="elegir"]');
    await esperar(400);
    const packMedida = await page.evaluate(() => {
        const b = document.body;
        const detalle = document.getElementById('mu-v2-pack-detalle');
        const card = document.querySelector('[data-etapa="elegir"]');
        const next = document.getElementById('mu-v2-paso2-next');
        return {
            paso2: b.classList.contains('mu-v2-paso-2'),
            paso3: b.classList.contains('mu-v2-paso-3'),
            detalle: detalle ? detalle.textContent.trim() : '',
            activa: !!card && card.classList.contains('active'),
            nextDisabled: !!next && next.disabled
        };
    });
    chk('Kit a medida se selecciona en Paso 2 sin salir del paso',
        packMedida.paso2 && !packMedida.paso3 && packMedida.activa
        && /Kit a medida/.test(packMedida.detalle)
        && /Elegís cada etiqueta a mano\./.test(packMedida.detalle)
        && !packMedida.nextDisabled,
        JSON.stringify(packMedida));

    await page.click('#mu-v2-paso2-next');
    await esperar(900);
    const detalleElegir = await page.evaluate(() => {
        const b = document.body;
        const v1 = document.getElementById('mu-builder-container');
        const steps = document.querySelector('.mu-v2-steps');
        const active = document.querySelector('.mu-v2-steps [data-paso].is-active');
        const pill = active ? active.querySelector('.mu-v2-step-pill') : null;
        const wrap = document.getElementById('mu-v2-volver-wrap');
        const cta = document.querySelector('form.cart .single_add_to_cart_button');
        return {
            detalle: b.classList.contains('mu-v2-detalle'),
            ready: b.classList.contains('mu-v2-ready'),
            paso3: b.classList.contains('mu-v2-paso-3'),
            v1Visible: !!v1 && v1.offsetParent !== null,
            stepsVisible: !!steps && steps.offsetParent !== null,
            active: active ? active.getAttribute('data-paso') : '',
            pill: pill ? pill.textContent.trim() : '',
            wrapVisible: !!wrap && !wrap.hidden && wrap.offsetParent !== null,
            ctaVisible: !!cta && cta.offsetParent !== null
        };
    });
    chk('Kit a medida con Siguiente entra al armador v1 con stepper en Paso 3',
        detalleElegir.detalle && !detalleElegir.ready && detalleElegir.paso3 && detalleElegir.v1Visible
        && detalleElegir.stepsVisible && detalleElegir.active === '3' && detalleElegir.pill === 'PASO 3'
        && !detalleElegir.wrapVisible && detalleElegir.ctaVisible,
        JSON.stringify(detalleElegir));

    await page.click('.mu-v2-steps [data-paso="2"]');
    await esperar(900);
    const vueltaElegir = await page.evaluate(() => {
        const b = document.body;
        const p2 = document.getElementById('mu-v2-paso-2');
        return {
            ready: b.classList.contains('mu-v2-ready'),
            detalle: b.classList.contains('mu-v2-detalle'),
            paso2: b.classList.contains('mu-v2-paso-2'),
            p2Visible: !!p2 && p2.offsetParent !== null
        };
    });
    chk('stepper desde Kit a medida vuelve a Paso 2',
        vueltaElegir.ready && !vueltaElegir.detalle && vueltaElegir.paso2 && vueltaElegir.p2Visible,
        JSON.stringify(vueltaElegir));

    // 5. Variaciones (si la ficha es variable).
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
                const next = document.getElementById('mu-v2-paso2-next');
                const cards = Array.from(document.querySelectorAll('.mu-v2-etapa'));
                const steps = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
                return {
                    visible: !!aviso && !aviso.hidden,
                    texto: aviso ? aviso.textContent : '',
                    nextDisabled: !!next && next.disabled,
                    cardsDisabled: cards.every((c) => c.disabled),
                    step3Disabled: steps[2] ? steps[2].disabled : false,
                    paso2: document.body.classList.contains('mu-v2-paso-2')
                };
            });
            chk('variable sin formato muestra aviso y bloquea Paso 2/Siguiente',
                sinVariacion.paso2 && sinVariacion.visible
                && /Primero elegí el formato Impresas\./.test(sinVariacion.texto)
                && sinVariacion.nextDisabled && sinVariacion.cardsDisabled
                && sinVariacion.step3Disabled,
                JSON.stringify(sinVariacion));

            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'digitales'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(700);
            const digital = await page.evaluate(() => {
                const b = document.body;
                const p = document.getElementById('mu-v2-panel');
                const steps = document.querySelector('.mu-v2-steps');
                return {
                    ready: b.classList.contains('mu-v2-ready'),
                    detalle: b.classList.contains('mu-v2-detalle'),
                    panelVisible: !!p && p.offsetParent !== null,
                    stepsVisible: !!steps && steps.offsetParent !== null
                };
            });
            chk('formato digitales oculta v2 y stepper',
                !digital.ready && !digital.detalle && !digital.panelVisible && !digital.stepsVisible,
                JSON.stringify(digital));

            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'impresas'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(1200);
            const impresas = await page.evaluate(() => {
                const b = document.body;
                const p = document.getElementById('mu-v2-panel');
                const p2 = document.getElementById('mu-v2-paso-2');
                return {
                    ready: b.classList.contains('mu-v2-ready'),
                    panelVisible: !!p && p.offsetParent !== null,
                    paso2: b.classList.contains('mu-v2-paso-2'),
                    p2Visible: !!p2 && p2.offsetParent !== null
                };
            });
            chk('formato impresas vuelve a mostrar v2 en el mismo paso',
                impresas.ready && impresas.panelVisible && impresas.paso2 && impresas.p2Visible,
                JSON.stringify(impresas));

            await page.click('[data-etapa="jardin"]');
            await esperar(450);
            await page.click('#mu-v2-paso2-next');
            await esperar(500);
            await page.click('[data-linea="cuadernos"] [data-mu-v2-mas]');
            await esperar(350);
            const antesAlt = await page.evaluate(() => ({
                etapa: window.MUV2 && window.MUV2.state.etapa,
                paso: window.MUV2 && window.MUV2.state.paso,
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
                paso3: document.body.classList.contains('mu-v2-paso-3'),
                bodyVisible: !!document.getElementById('mu-v2-body') && document.getElementById('mu-v2-body').offsetParent !== null,
                etapa: window.MUV2 && window.MUV2.state.etapa,
                paso: window.MUV2 && window.MUV2.state.paso,
                qty: window.MUV2 && window.MUV2.state.lineas.cuadernos ? window.MUV2.state.lineas.cuadernos.qty : null
            }));
            chk('alternar digitales -> impresas preserva etapa, paso y cantidad',
                antesAlt.etapa === 'jardin' && antesAlt.qty === 2 && antesAlt.paso === 3
                && despuesAlt.ready && despuesAlt.paso3 && despuesAlt.bodyVisible
                && despuesAlt.etapa === 'jardin' && despuesAlt.qty === 2 && despuesAlt.paso === 3,
                JSON.stringify({ antesAlt, despuesAlt }));

            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(700);
            const sinVarPaso3 = await page.evaluate(() => {
                const b = document.body;
                const p2 = document.getElementById('mu-v2-paso-2');
                const aviso = document.getElementById('mu-v2-aviso');
                const body = document.getElementById('mu-v2-body');
                const steps = Array.from(document.querySelectorAll('.mu-v2-steps [data-paso]'));
                return {
                    paso2: b.classList.contains('mu-v2-paso-2'),
                    p2Visible: !!p2 && p2.offsetParent !== null,
                    avisoVisible: !!aviso && !aviso.hidden,
                    bodyVisible: !!body && body.offsetParent !== null,
                    step3Disabled: steps[2] ? steps[2].disabled : false,
                    paso: window.MUV2 && window.MUV2.state.paso
                };
            });
            chk('sin formato desde Paso 3 vuelve a Paso 2 con aviso',
                sinVarPaso3.paso2 && sinVarPaso3.p2Visible && sinVarPaso3.avisoVisible
                && !sinVarPaso3.bodyVisible && sinVarPaso3.step3Disabled && sinVarPaso3.paso === 2,
                JSON.stringify(sinVarPaso3));

            await page.evaluate(() => {
                const sel = document.getElementById('pa_formato');
                if (sel) { sel.value = 'impresas'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await esperar(1500);
            await page.click('#mu-v2-paso2-next');
            await esperar(500);
            const recuperaPaso3 = await page.evaluate(() => ({
                paso3: document.body.classList.contains('mu-v2-paso-3'),
                bodyVisible: !!document.getElementById('mu-v2-body') && document.getElementById('mu-v2-body').offsetParent !== null
            }));
            chk('tras volver a Impresas, Siguiente recupera Paso 3',
                recuperaPaso3.paso3 && recuperaPaso3.bodyVisible, JSON.stringify(recuperaPaso3));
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

    // 7a. Opciones y menús no disparan scroll automático.
    await page.setViewportSize({ width: 390, height: 844 });
    await esperar(300);
    const scrollOpciones = await page.evaluate(async () => {
        const espera = (ms) => new Promise((r) => setTimeout(r, ms));
        const out = { opcion: null, linea: null };
        if (!document.querySelector('[data-linea="cuadernos"]')) {
            const btn = document.querySelector('[data-etapa="jardin"]');
            if (btn) { btn.click(); await espera(400); }
        }
        const chkOpcion = document.querySelector('[data-linea="cuadernos"] [data-mu-v2-corte]');
        if (chkOpcion) {
            const fila = chkOpcion.closest('[data-linea]');
            const resumen = fila ? fila.querySelector('.mu-v2-options-summary') : null;
            if (resumen && !resumen.parentElement.open) { resumen.click(); await espera(250); }
            window.scrollTo(0, fila.getBoundingClientRect().top + window.scrollY - 40);
            const antes = Math.round(window.scrollY);
            chkOpcion.click();
            await espera(350);
            out.opcion = { antes, despues: Math.round(window.scrollY) };
        }
        const chkLinea = document.querySelector('[data-linea="tela"] [data-mu-v2-check]');
        if (chkLinea && !chkLinea.checked) {
            const fila = chkLinea.closest('[data-linea]');
            window.scrollTo(0, fila.getBoundingClientRect().top + window.scrollY - 120);
            const antes = Math.round(window.scrollY);
            chkLinea.click();
            await espera(350);
            out.linea = { antes, despues: Math.round(window.scrollY) };
        }
        return out;
    });
    const scrollOk = (v) => !v || Math.abs(v.despues - v.antes) <= 2;
    chk('opciones y menús no mueven el scroll de la ventana',
        scrollOk(scrollOpciones.opcion) && scrollOk(scrollOpciones.linea),
        JSON.stringify(scrollOpciones));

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
            if (!(el.closest('#mu-v2-panel') || el.closest('.mu-v2-steps') || el.closest('#mu-nombre-container') || el.closest('#mu-v2-volver-wrap'))) {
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
            const steps = document.querySelector('.mu-v2-steps');
            const cta = document.querySelector('form.cart .single_add_to_cart_button');
            return {
                ready: b.classList.contains('mu-v2-ready'),
                panelVisible: !!p && p.offsetParent !== null,
                stepsVisible: !!steps && steps.offsetParent !== null,
                v1Visible: !!v1 && v1.offsetParent !== null,
                ctaVisible: !!cta && cta.offsetParent !== null,
                dataEnabled: !!data && !data.disabled
            };
        });
        chk('si falla JS v2, v1 sigue visible y operativa sin stepper',
            !fallback.ready && !fallback.panelVisible && !fallback.stepsVisible
            && fallback.v1Visible && fallback.ctaVisible && fallback.dataEnabled,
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