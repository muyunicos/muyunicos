/* ============================================
   COUNTRY MODAL - Controlador config-driven
   El HTML cacheado es agnostico: este JS pide el
   pais por IP a un endpoint y decide si inyecta
   el modal. Cache-safe (no depende de IP server-side).
   ============================================ */

(function () {
    'use strict';

    var CFG = (typeof window !== 'undefined' && window.muGeoData) ? window.muGeoData : null;

    var IP_CACHE_KEY = 'muyu_ip_country';
    var IP_CACHE_DURATION = 24 * 60 * 60 * 1000;

    var overlay = null;

    function getStayCookie() {
        var name = (CFG && CFG.stayCookie ? CFG.stayCookie : 'muyu_stay_here') + '=';
        var cookies = document.cookie ? document.cookie.split(';') : [];
        for (var i = 0; i < cookies.length; i++) {
            var c = cookies[i].trim();
            if (c.indexOf(name) === 0) {
                return decodeURIComponent(c.substring(name.length));
            }
        }
        return null;
    }

    function getCachedIpCountry() {
        try {
            var raw = localStorage.getItem(IP_CACHE_KEY);
            if (!raw) { return null; }
            var data = JSON.parse(raw);
            if (Date.now() - data.timestamp < IP_CACHE_DURATION) {
                return data.country;
            }
            localStorage.removeItem(IP_CACHE_KEY);
        } catch (e) { /* localStorage no disponible */ }
        return null;
    }

    function cacheIpCountry(country) {
        try {
            localStorage.setItem(IP_CACHE_KEY, JSON.stringify({
                country: country,
                timestamp: Date.now()
            }));
        } catch (e) { /* noop */ }
    }

    function fetchIpCountry(cb) {
        if (!CFG || !CFG.ajaxUrl) { cb(null); return; }

        var body = 'action=' + encodeURIComponent(CFG.ipEndpoint || 'mu_ip_country');

        var xhr = new XMLHttpRequest();
        xhr.open('POST', CFG.ajaxUrl, true);
        xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
        xhr.onload = function () {
            if (xhr.status !== 200) { cb(null); return; }
            try {
                var res = JSON.parse(xhr.responseText);
                if (res && res.success && res.data && res.data.country) {
                    cacheIpCountry(res.data.country);
                    cb(res.data.country);
                    return;
                }
            } catch (e) { /* respuesta invalida */ }
            cb(null);
        };
        xhr.onerror = function () { cb(null); };
        xhr.send(body);
    }

    function isSafeHref(url) {
        if (!url) { return false; }
        try {
            var parsed = new URL(String(url));
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch (e) {
            return false;
        }
    }

    function buildModal(code, target) {
        var all = (CFG && CFG.i18n) ? CFG.i18n : {};
        var i18n = all[target.lang] || all.es || {};
        var question = (i18n.question || 'Do you want to shop from %s?')
            .replace('%s', target.name);

        var el = document.createElement('div');
        el.id = 'muyu-country-modal-overlay';
        el.className = 'mu-modal-overlay';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-labelledby', 'mu-modal-title');
        el.setAttribute('aria-describedby', 'mu-modal-subtitle');
        el.setAttribute('data-current-domain', CFG.currentHost || '');

        el.innerHTML =
            '<div id="muyu-country-modal" class="mu-modal-container">' +
                '<div class="mu-modal-content">' +
                    '<button id="muyu-country-close" class="mu-modal-close" type="button" aria-label="Cerrar">' +
                        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                            '<line x1="18" y1="6" x2="6" y2="18"></line>' +
                            '<line x1="6" y1="6" x2="18" y2="18"></line>' +
                        '</svg>' +
                    '</button>' +
                    '<div class="mu-modal-header">' +
                        '<h2 id="mu-modal-title"></h2>' +
                        '<p class="mu-modal-subtitle" id="mu-modal-subtitle">' +
                            '<span class="mu-modal-question"></span>' +
                            '<img alt="" />' +
                        '</p>' +
                    '</div>' +
                    '<div>' +
                        '<a rel="nofollow" class="muyu-country-btn" href="#"></a>' +
                    '</div>' +
                    '<button id="muyu-country-stay" class="muyu-country-stay-btn" type="button"></button>' +
                '</div>' +
            '</div>';

        el.querySelector('#mu-modal-title').textContent = i18n.title || 'Hi!';
        el.querySelector('.mu-modal-question').textContent = question;
        el.querySelector('#muyu-country-close').setAttribute('aria-label', i18n.close || 'Cerrar');
        var img = el.querySelector('.mu-modal-subtitle img');
        img.src = 'https://flagcdn.com/w40/' + target.flag + '.png';
        img.alt = target.name;
        var link = el.querySelector('.muyu-country-btn');
        if (link) {
            link.textContent = 'Ir a Muy\u00fanicos ' + target.name;
            if (isSafeHref(target.url)) {
                link.setAttribute('href', target.url);
            }
        }
        el.querySelector('#muyu-country-stay').textContent = i18n.stay || 'Stay on this site';

        return el;
    }

    function hideModal() {
        if (!overlay) { return; }
        overlay.classList.remove('is-visible');
        var toRemove = overlay;
        overlay = null;
        window.setTimeout(function () {
            if (toRemove && toRemove.parentNode) {
                toRemove.parentNode.removeChild(toRemove);
            }
        }, 300);
    }

    function savePreference() {
        if (!CFG || !CFG.currentHost) { return; }
        var d = new Date();
        d.setFullYear(d.getFullYear() + 1);
        document.cookie = (CFG.stayCookie || 'muyu_stay_here') + '=' +
            encodeURIComponent(CFG.currentHost) +
            ';path=/;domain=.muyunicos.com;expires=' + d.toUTCString() + ';SameSite=Lax';
    }

    function bindEvents() {
        var closeBtn = document.getElementById('muyu-country-close');
        var stayBtn = document.getElementById('muyu-country-stay');

        if (closeBtn) {
            closeBtn.addEventListener('click', function (e) {
                e.preventDefault();
                savePreference();
                hideModal();
            });
        }

        if (stayBtn) {
            stayBtn.addEventListener('click', function (e) {
                e.preventDefault();
                savePreference();
                hideModal();
            });
        }

        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) {
                savePreference();
                hideModal();
            }
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && overlay && overlay.classList.contains('is-visible')) {
                savePreference();
                hideModal();
            }
        });
    }

    function maybeShow(country) {
        if (!CFG || !CFG.currentHost || !country || !CFG.countries) { return; }
        if (getStayCookie() === CFG.currentHost) { return; }

        var code = String(country).toUpperCase();
        var target = CFG.countries[code];
        if (!target || target.host === CFG.currentHost) { return; }

        overlay = buildModal(code, target);
        document.body.appendChild(overlay);
        bindEvents();

        void overlay.offsetWidth;
        overlay.classList.add('is-visible');
    }

    function init() {
        if (!CFG) { return; }
        if (getStayCookie() === CFG.currentHost) { return; }

        var cached = getCachedIpCountry();
        if (cached) {
            maybeShow(cached);
            return;
        }

        fetchIpCountry(function (country) {
            if (country) { maybeShow(country); }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
