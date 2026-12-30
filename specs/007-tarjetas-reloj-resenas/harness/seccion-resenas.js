/**
 * Arnés de la sección de reseñas: tarjetas, reloj del botón y pausas.
 * Carga js/testimonials.js con un DOM simulado (sin navegador).
 */
const fs = require('fs');
const path = require('path');

const realSetTimeout = setTimeout;
const muTimers = [];
global.setTimeout = ( fn ) => { muTimers.push( fn ); return muTimers.length; };
const flushTimers = () => { let guard = 0; while (muTimers.length && guard++ < 50) { muTimers.splice(0).forEach( fn => fn() ); } };
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'js', 'testimonials.js'), 'utf8');

let ok = 0, fail = 0;
function check(label, cond, extra) {
    if (cond) { ok++; console.log('OK   ' + label); }
    else { fail++; console.log('FAIL ' + label + (extra === undefined ? '' : '  [' + extra + ']')); }
}
const wait = () => new Promise( r => realSetTimeout( () => { flushTimers(); r(); }, 0 ) );

function mkStyle(log) {
    const s = {};
    ['animation', 'display', 'transform', 'opacity'].forEach(function (p) {
        let cur;
        Object.defineProperty(s, p, {
            get() { return cur; },
            set(v) { cur = v; if (log) { log.push(p + '=' + v); } }
        });
    });
    return s;
}

function mkEl(tag, id, log) {
    const el = {
        tagName: tag,
        id: id,
        hidden: false,
        style: mkStyle(log),
        _attrs: {},
        _l: {},
        _cap: {},
        _htmlWrites: 0,
        offsetWidth: 44,
        getAttribute(a) { return this._attrs[a] === undefined ? null : this._attrs[a]; },
        setAttribute(a, v) { this._attrs[a] = String(v); },
        removeAttribute(a) { delete this._attrs[a]; },
        classList: {
            _s: {},
            add(c) { this._s[c] = 1; },
            remove(c) { delete this._s[c]; },
            contains(c) { return !!this._s[c]; }
        },
        addEventListener(t, fn, capture) {
            (this._l[t] = this._l[t] || []).push(fn);
            if (capture) { this._cap[t] = true; }
        },
        fire(t, ev) {
            (this._l[t] || []).slice().forEach(fn => fn.call(this, ev || {
                preventDefault() {}, stopPropagation() {}, target: this
            }));
        },
        querySelector() { return null; },
        querySelectorAll() { return []; }
    };
    Object.defineProperty(el, 'innerHTML', {
        get() { return el._html || ''; },
        set(v) { el._html = v; el._htmlWrites++; }
    });
    return el;
}

const BASE_REVIEWS = [
    { author_name: 'Ana', rating: 5, text: 'Excelente atención y envío rápido', time: 1788393600, purchase_photo_url: 'https://example.com/a.jpg' },
    { author_name: 'Beto', rating: 5, text: 'Muy recomendable, volvería a comprar', time: 1788393600, purchase_photo_url: 'https://example.com/b.jpg' },
    { author_name: 'Ceci', rating: 4, text: 'Buen producto', time: 1788393600, purchase_photo_url: 'https://example.com/c.jpg' },
    { author_name: 'Dani', rating: 5, text: 'Llegó perfecto', time: 1788393600, purchase_photo_url: 'https://example.com/d.jpg' },
    { author_name: 'Eva', rating: 5, text: 'Todo bien', time: 1788393600, purchase_photo_url: 'https://example.com/e.jpg' }
];

function cards(html) {
    return (String(html).match(/class="mu-review-card"/g) || []).length;
}

function authorNames(html) {
    const names = [];
    const re = /class="mu-author-name">([^<]*)</g;
    let m;
    while ((m = re.exec(html))) names.push(m[1]);
    return names;
}

function loadModule(opts) {
    opts = opts || {};
    const log = [];
    const states = [];
    const ioCallbacks = [];
    const scheduled = [];

    const reviews = opts.reviews
        ? opts.reviews
        : (opts.empty ? [] : (typeof opts.reviewCount === 'number' ? BASE_REVIEWS.slice(0, opts.reviewCount) : BASE_REVIEWS));

    const shellCount = opts.shells || 1;
    for (let i = 0; i < shellCount; i++) {
        const shell = mkEl('DIV', 'mu-reviews-shell-' + i, log);
        const container = mkEl('DIV', 'mu-reviews-container-' + i, log);
        const btn = mkEl('BUTTON', 'mu-btn-rotate-' + i, log);
        const arc = mkEl('CIRCLE', 'mu-refresh-ring-arc-' + i, log);
        btn.hidden = true;
        btn.querySelector = sel => (opts.noRing ? null : (sel === '.mu-refresh-ring-arc' ? arc : null));
        const anims = [];
        if (opts.waapi) {
            anims.push({ currentTime: 4000 });
            arc.getAnimations = () => anims;
        }
        shell.querySelector = sel => {
            if (sel === '[data-mu-reviews-grid]' || sel === '.mu-grid-reviews') return container;
            if (sel === '[data-mu-rotate]' || sel === '.mu-nav-btn.refresh') return btn;
            return null;
        };
        shell.contains = node => node === shell || node === container || node === btn || node === arc;
        states.push({ shell, container, btn, arc, anims });
    }

    const doc = {
        hidden: !!opts.hidden,
        _l: {},
        addEventListener(t, fn) { (this._l[t] = this._l[t] || []).push(fn); },
        fire(t, ev) { (this._l[t] || []).slice().forEach(fn => fn(ev || {})); }
    };

    global.window = global;
    global.document = {
        hidden: doc.hidden,
        _l: doc._l,
        addEventListener: doc.addEventListener.bind(doc),
        fire: doc.fire.bind(doc),
        getElementById: () => null,
        querySelectorAll: sel => {
            const s = String(sel);
            if (s.indexOf('data-mu-reviews') !== -1 || s.indexOf('mu-reviews-shell') !== -1) {
                return states.map(st => st.shell);
            }
            return [];
        },
        querySelector: () => null
    };
    global.muTestimonials = {
        reviews: reviews, lang: opts.lang || 'es', isAdmin: !!opts.isAdmin,
        i18n: opts.i18n || {}, ajaxUrl: '/ajax', nonce: 'n'
    };
    global.matchMedia = () => ({ matches: !!opts.reduce });
    global.getComputedStyle = () => ({ getPropertyValue: () => opts.ringDuration || '10s' });
    global.IntersectionObserver = function (cb) { ioCallbacks.push(cb); this.observe = function () {}; };
    global.console.warn = function () {};
    global.setInterval = function (fn, ms) { const h = { fn: fn, ms: ms, cleared: false }; scheduled.push(h); return h; };
    global.clearInterval = function (h) { if (h) { h.cleared = true; } };

    eval(SRC);
    global.document.fire('DOMContentLoaded');

    const first = states[0];
    return {
        container: first.container, btn: first.btn, arc: first.arc, shell: first.shell,
        anims: first.anims, ui: first, shells: states,
        ioCallbacks, scheduled, log, doc: global.document
    };
}

(async function () {
    console.log('--- Escenario 1: marcado y reloj normal ---');
    const h = loadModule({});
    const c = h.container, b = h.btn, arc = h.arc;

    check('renderiza 3 tarjetas al cargar',
        c._htmlWrites === 1 && cards(c.innerHTML) === 3,
        'escrituras=' + c._htmlWrites);
    check('el HTML generado NO incluye el botón de rotación (ya es estático)',
        !/mu-nav-btn/.test(c.innerHTML) && !/mu-btn-rotate/.test(c.innerHTML));
    check('el comentario va dentro de .mu-review-body', /mu-review-body/.test(c.innerHTML));
    check('la foto de compra es miniatura .mu-purchase-photo (sin estilos inline)',
        /mu-purchase-photo/.test(c.innerHTML) && !/max-width:100%/.test(c.innerHTML));
    check('la fecha usa .mu-review-time (sin estilos inline)',
        /mu-review-time/.test(c.innerHTML) && !/margin-top:auto/.test(c.innerHTML));
    check('el recorte por palabras quedó como red de seguridad (45)',
        !/truncate\(reviewText\(review\), 20\)/.test(SRC) && /WORD_LIMIT/.test(SRC));
    check('sin reduced motion no se programa temporizador', h.scheduled.length === 0,
        'timers=' + h.scheduled.length);

    const w1 = c._htmlWrites;
    arc.fire('animationiteration');
    check('al completar una vuelta el icono gira (is-spinning)', b.classList.contains('is-spinning'));
    await wait();
    check('y la vuelta carga otras reseñas', c._htmlWrites === w1 + 1, 'escrituras=' + c._htmlWrites);
    check('el giro y la atenuación se limpian al terminar',
        !b.classList.contains('is-spinning') && !c.classList.contains('is-loading'));

    const w2 = c._htmlWrites;
    b.fire('mouseenter');
    check('cursor sobre el botón: el reloj se pausa (is-paused)', b.classList.contains('is-paused'));
    arc.fire('animationiteration');
    await wait();
    check('con el cursor sobre el botón NO carga más reseñas', c._htmlWrites === w2,
        'escrituras=' + c._htmlWrites);
    b.fire('mouseleave');
    check('al salir el cursor el reloj sigue (sin is-paused)', !b.classList.contains('is-paused'));
    arc.fire('animationiteration');
    await wait();
    check('y vuelve a cargar reseñas', c._htmlWrites === w2 + 1, 'escrituras=' + c._htmlWrites);

    const w3 = c._htmlWrites;
    c.fire('mouseenter');
    check('cursor sobre una reseña: el reloj se pausa', b.classList.contains('is-paused'));
    arc.fire('animationiteration');
    await wait();
    check('posado sobre una reseña NO carga más reseñas', c._htmlWrites === w3,
        'escrituras=' + c._htmlWrites);
    c.fire('mouseleave');
    arc.fire('animationiteration');
    await wait();
    check('al dejar de posarse, vuelve a cargar', c._htmlWrites === w3 + 1, 'escrituras=' + c._htmlWrites);

    const w4 = c._htmlWrites;
    const noneBeforeClick = h.log.filter(l => l === 'animation=none').length;
    b.fire('click');
    arc.fire('animationiteration');
    await wait();
    check('el clic carga otras reseñas en el acto', c._htmlWrites === w4 + 1, 'escrituras=' + c._htmlWrites);
    check('la vuelta rezagada del clic no duplica la carga', c._htmlWrites === w4 + 1,
        'escrituras=' + c._htmlWrites);
    check('el clic reinicia el contador (respaldo por estilos: animation:none)',
        h.log.filter(l => l === 'animation=none').length > noneBeforeClick);

    const noneBefore = h.log.filter(l => l === 'animation=none').length;
    h.doc.hidden = true;
    h.doc.fire('visibilitychange');
    check('pestaña en segundo plano: el reloj se pausa', b.classList.contains('is-paused'));
    h.doc.hidden = false;
    h.doc.fire('visibilitychange');
    check('al volver: reloj reiniciado y en marcha',
        !b.classList.contains('is-paused')
        && h.log.filter(l => l === 'animation=none').length > noneBefore);

    h.ioCallbacks.forEach(cb => cb([{ isIntersecting: false }]));
    check('sección fuera de pantalla: en pausa', b.classList.contains('is-paused'));
    h.ioCallbacks.forEach(cb => cb([{ isIntersecting: true }]));
    check('sección a la vista: en marcha', !b.classList.contains('is-paused'));


    console.log('--- Escenario 2: prefers-reduced-motion ---');
    const h2 = loadModule({ reduce: true });
    check('sin animación no se engancha animationiteration',
        h2.arc._l['animationiteration'] === undefined);
    check('se programa un temporizador con la duración del CSS (10s)',
        h2.scheduled.length === 1 && h2.scheduled[0].ms === 10000 && h2.scheduled[0].cleared === false,
        JSON.stringify(h2.scheduled.map(s => s.ms)));
    const r1 = h2.container._htmlWrites;
    h2.scheduled[0].fn();
    await wait();
    check('el temporizador rota las reseñas igual', h2.container._htmlWrites === r1 + 1);
    h2.btn.fire('mouseenter');
    check('en pausa el temporizador se cancela', h2.scheduled[0].cleared === true);
    h2.btn.fire('mouseleave');
    check('al salir el cursor el temporizador vuelve',
        h2.scheduled.length === 2 && h2.scheduled[1].cleared === false);

    console.log('--- Escenario 3: marcado viejo (botón sin anillo) ---');
    const h4 = loadModule({ noRing: true });
    check('sin anillo no se engancha animationiteration',
        h4.arc._l['animationiteration'] === undefined);
    check('sin anillo el ciclo lo lleva el temporizador (10s)',
        h4.scheduled.length === 1 && h4.scheduled[0].ms === 10000,
        JSON.stringify(h4.scheduled.map(s => s.ms)));
    const q1 = h4.container._htmlWrites;
    h4.btn.fire('click');
    await wait();
    check('el clic sigue rotando sin anillo', h4.container._htmlWrites === q1 + 1);
    h4.btn.fire('mouseenter');
    check('sin anillo, en pausa se cancela el temporizador',
        h4.scheduled[0].cleared === true);

    console.log('--- Escenario 4: sin reseñas ---');
    const h3 = loadModule({ empty: true, reduce: true, i18n: { empty: 'Sin reseñas todavía' } });
    check('sin reseñas el botón de rotación no se muestra', h3.btn.hidden === true,
        'hidden=' + h3.btn.hidden);
    check('sin reseñas muestra el mensaje de vacío i18n',
        /Sin reseñas todavía/.test(h3.container.innerHTML) && !/Cargando opiniones/.test(h3.container.innerHTML));
    check('sin reseñas no programa temporizador', h3.scheduled.length === 0,
        'timers=' + h3.scheduled.length);
    const hHidden = loadModule({
        reviews: [{ author_name: 'Oculta', rating: 5, text: 'Oculta', hidden: true }],
        i18n: { empty: 'Vacío total' }
    });
    check('todas ocultas al visitante: mensaje de vacío y botón oculto',
        /Vacío total/.test(hHidden.container.innerHTML) && hHidden.btn.hidden === true);

    console.log('--- Escenario 5: reinicio del contador con Web Animations ---');
    const h5 = loadModule({ waapi: true });
    check('al arrancar, el contador del anillo vuelve a cero (currentTime = 0)',
        h5.anims[0].currentTime === 0, 'currentTime=' + h5.anims[0].currentTime);
    check('el reinicio usa Web Animations y no toca estilos',
        !h5.log.some(l => l === 'animation=none'));

    h5.anims[0].currentTime = 7000;
    h5.btn.fire('click');
    await wait();
    check('el clic pone el contador en cero', h5.anims[0].currentTime === 0,
        'currentTime=' + h5.anims[0].currentTime);

    console.log('--- Escenario 6: mazo por ronda (5 visibles) ---');
    const h6 = loadModule({});
    const batch1 = authorNames(h6.container.innerHTML);
    check('tanda 1: 3 tarjetas sin repetir',
        batch1.length === 3 && new Set(batch1).size === 3, batch1.join(','));
    h6.arc.fire('animationiteration');
    await wait();
    const batch2 = authorNames(h6.container.innerHTML);
    const all6 = batch1.concat(batch2);
    check('tanda 2: 3 tarjetas sin repetir dentro de la misma tanda',
        batch2.length === 3 && new Set(batch2).size === 3, batch2.join(','));
    check('tanda 2 arranca con las 2 pendientes de la ronda',
        batch2.slice(0, 2).every(n => batch1.indexOf(n) === -1), batch2.join(','));
    check('las primeras 5 cartas agotan las 5 reseñas sin repetir',
        new Set(batch1.concat(batch2.slice(0, 2))).size === 5
        && all6.slice(0, 5).every((n, i, a) => a.indexOf(n) === i),
        all6.join(','));
    check('recién agotadas las 5 se permite el primer repetido',
        new Set(all6).size === 5, all6.join(','));

    console.log('--- Escenario 7: foco y pausas simultáneas ---');
    const h7 = loadModule({});
    const b7 = h7.btn, c7 = h7.container, sh7 = h7.shell;
    sh7.fire('focusin');
    check('focusin en la sección pausa el reloj', b7.classList.contains('is-paused'));
    sh7.fire('focusout', { relatedTarget: c7 });
    check('focusout hacia dentro del shell mantiene la pausa', b7.classList.contains('is-paused'));
    sh7.fire('focusout', { relatedTarget: null });
    check('focusout fuera del shell reanuda', !b7.classList.contains('is-paused'));

    sh7.fire('focusin');
    b7.fire('mouseenter');
    sh7.fire('focusout', { relatedTarget: null });
    check('con hover activo, focusout no reanuda', b7.classList.contains('is-paused'));
    b7.fire('mouseleave');
    check('al liberar focus y hover reanuda', !b7.classList.contains('is-paused'));

    b7.fire('mouseenter');
    h7.ioCallbacks.forEach(cb => cb([{ isIntersecting: false }]));
    b7.fire('mouseleave');
    check('con la sección fuera de pantalla, mouseleave no reanuda',
        b7.classList.contains('is-paused'));
    h7.ioCallbacks.forEach(cb => cb([{ isIntersecting: true }]));
    check('al volver a la vista, sin otros motivos, reanuda',
        !b7.classList.contains('is-paused'));

    b7.fire('mouseenter');
    h7.doc.hidden = true;
    h7.doc.fire('visibilitychange');
    b7.fire('mouseleave');
    check('con la pestaña oculta, mouseleave no reanuda', b7.classList.contains('is-paused'));
    h7.doc.hidden = false;
    h7.doc.fire('visibilitychange');
    check('al volver la pestaña, reanuda', !b7.classList.contains('is-paused'));

    sh7.fire('pointerdown');
    sh7.fire('focusin');
    check('puntero + focusin no pausa el reloj', !b7.classList.contains('is-paused'));
    sh7.fire('focusout', { relatedTarget: null });

    sh7.fire('keydown');
    sh7.fire('focusin');
    check('teclado + focusin sí pausa el reloj', b7.classList.contains('is-paused'));
    sh7.fire('focusout', { relatedTarget: null });
    check('al salir el foco por teclado reanuda', !b7.classList.contains('is-paused'));

    console.log('--- Escenario 8: 3 visibles sin rotación ---');
    const h8 = loadModule({ reviewCount: 3, reduce: true });
    check('con 3 visibles se muestran las 3', cards(h8.container.innerHTML) === 3);
    check('con 3 visibles el botón queda oculto', h8.btn.hidden === true);
    check('con 3 visibles no hay temporizador', h8.scheduled.length === 0,
        'timers=' + h8.scheduled.length);

    console.log('--- Escenario 9: render seguro, URLs y fallback de imagen ---');
    const h9 = loadModule({
        reviews: [
            { author_name: '<b>Eve</b>', rating: 5, text: 'Hola <img src=x onerror="alert(1)"> fin', time: 1788393600, author_url: 'javascript:alert(1)' },
            { author_name: 'Sin URL', rating: 4, text: 'Texto normal', time: 1788393600, author_url: '', profile_url: '' },
            { author_name: 'HTTP', rating: 5, text: 'Enlace válido', time: 1788393600, author_url: 'https://example.com/r' }
        ]
    });
    const html9 = h9.container.innerHTML;
    check('texto con HTML se escapa (no crea nodo <img>)',
        /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/.test(html9) && !/<img src=x/.test(html9));
    check('nombre con HTML se escapa', /&lt;b&gt;Eve&lt;\/b&gt;/.test(html9));
    check('sin URL válida no se genera enlace ni href="#"',
        !/href="#"/.test(html9) && !/javascript:/.test(html9) && cards(html9) === 3
        && (html9.match(/<a\s/g) || []).length === 1
        && (html9.match(/<div class="mu-review-card"/g) || []).length === 2);
    check('URL http(s) válida sí queda como enlace',
        /href="https:\/\/example\.com\/r"/.test(html9));
    check('el avatar no lleva onerror inline y el listener de error es en captura',
        !/onerror="this\.src/.test(html9) && /data-mu-avatar="1"/.test(html9) && h9.container._cap.error === true);
    let fallbackSets = 0;
    const attrs = { 'data-mu-avatar': '1' };
    const broken = {
        tagName: 'IMG',
        src: 'https://bad.example/x.jpg',
        getAttribute: a => (attrs[a] === undefined ? null : attrs[a]),
        setAttribute: (a, v) => { attrs[a] = String(v); if (a === 'data-mu-fallback') fallbackSets++; }
    };
    h9.container.fire('error', { target: broken });
    check('avatar roto aplica fallback y marca la imagen',
        broken.src.indexOf('googleusercontent.com') !== -1 && attrs['data-mu-fallback'] === '1');
    broken.src = 'https://bad.example/otra.jpg';
    h9.container.fire('error', { target: broken });
    check('si el fallback vuelve a fallar no entra en bucle', fallbackSets === 1);

    const adminReviews = [
        { author_name: 'Admin Uno', rating: 5, text: 'Texto', time: 1788393600, author_url: 'https://example.com/1' },
        { author_name: 'Admin Dos', rating: 5, text: 'Texto', time: 1788393600, author_url: 'https://example.com/2' }
    ];
    const hA = loadModule({ reviews: adminReviews, isAdmin: true });
    const htmlA = hA.container.innerHTML;
    check('admin: botón Editar queda fuera del enlace de la tarjeta',
        (htmlA.match(/<\/a><button type="button" class="mu-review-edit-btn"/g) || []).length === 2);
    check('admin: la tarjeta con URL sigue siendo enlace',
        (htmlA.match(/<a href="https:\/\/example\.com\/[12]"/g) || []).length === 2);

    console.log('--- Escenario 10: dos instancias del shortcode ---');
    const hTwo = loadModule({ shells: 2 });
    const s1 = hTwo.shells[0], s2 = hTwo.shells[1];
    check('dos shells montados renderizan ambos',
        cards(s1.container.innerHTML) === 3 && cards(s2.container.innerHTML) === 3
        && s1.container._htmlWrites === 1 && s2.container._htmlWrites === 1);
    check('ambos botones se muestran', s1.btn.hidden === false && s2.btn.hidden === false);
    const tw1 = s1.container._htmlWrites, tw2 = s2.container._htmlWrites;
    s1.btn.fire('click');
    await wait();
    check('el botón 1 rota solo su contenedor',
        s1.container._htmlWrites === tw1 + 1 && s2.container._htmlWrites === tw2);
    const tw3 = s1.container._htmlWrites;
    s2.btn.fire('click');
    await wait();
    check('el botón 2 rota solo su contenedor',
        s2.container._htmlWrites === tw2 + 1 && s1.container._htmlWrites === tw3);

    console.log('--- Escenario 11: pestaña que carga oculta ---');
    const hHid = loadModule({ hidden: true, reduce: true });
    check('pestaña oculta al cargar: arranca en pausa y sin temporizador',
        hHid.btn.classList.contains('is-paused') && hHid.scheduled.length === 0,
        'timers=' + hHid.scheduled.length);
    hHid.doc.hidden = false;
    hHid.doc.fire('visibilitychange');
    check('al mostrarse la pestaña se inicia el temporizador',
        !hHid.btn.classList.contains('is-paused') && hHid.scheduled.length === 1);

    console.log('\n== ' + ok + ' OK / ' + fail + ' FAIL ==');
    process.exit(fail > 0 ? 1 : 0);

}());
