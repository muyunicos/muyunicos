(function () {
    'use strict';

    var cfg = window.muOneTap;
    if (!cfg || !cfg.clientId) {
        return;
    }

    var htmlNonce = cfg.nonce || '';
    var noncePromise = null;

    function parseJson(text) {
        try {
            return JSON.parse(text);
        } catch (e) {
            return null;
        }
    }

    function obtenerNonce() {
        if (noncePromise) {
            return noncePromise;
        }

        var body = new URLSearchParams();
        body.set('action', 'mu_onetap_nonce');

        noncePromise = fetch(cfg.ajaxUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: body.toString()
        })
            .then(function (r) {
                if (!r.ok) {
                    throw new Error('http ' + r.status);
                }
                return r.text();
            })
            .then(function (text) {
                var res = parseJson(text);
                if (res && res.success && res.data && res.data.nonce) {
                    cfg.nonce = res.data.nonce;
                    return cfg.nonce;
                }
                throw new Error('respuesta invalida');
            })
            .catch(function () {
                return htmlNonce;
            });

        return noncePromise;
    }

    function intentarLogin(nonce, credential) {
        var body = new URLSearchParams();
        body.set('action', 'nmu_onetap_login');
        body.set('nonce', nonce);
        body.set('credential', credential);
        body.set('redirect', cfg.redirect || window.location.href);

        return fetch(cfg.ajaxUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: body.toString()
        })
            .then(function (r) {
                return r.text();
            })
            .then(function (text) {
                var res = parseJson(text);
                if (res && res.success && res.data && res.data.redirect) {
                    return { ok: true, redirect: res.data.redirect, res: res };
                }
                return { ok: false, res: res };
            })
            .catch(function (err) {
                return { ok: false, res: null, error: err };
            });
    }

    function enviar(credential) {
        obtenerNonce()
            .then(function (nonce) {
                return intentarLogin(nonce, credential);
            })
            .then(function (first) {
                if (first && first.ok) {
                    window.location.href = first.redirect;
                    return null;
                }

                noncePromise = null;
                return obtenerNonce().then(function (nonce) {
                    return intentarLogin(nonce, credential);
                });
            })
            .then(function (second) {
                if (!second) {
                    return;
                }
                if (second.ok) {
                    window.location.href = second.redirect;
                    return;
                }
                window.console && console.warn('[muOneTap] login rechazado', second.res && second.res.data);
            })
            .catch(function (err) {
                window.console && console.warn('[muOneTap] error de red', err);
            });
    }

    function iniciar() {
        if (!(window.google && window.google.accounts && window.google.accounts.id)) {
            return false;
        }

        window.google.accounts.id.initialize({
            client_id: cfg.clientId,
            callback: function (resp) {
                if (resp && resp.credential) {
                    enviar(resp.credential);
                }
            },
            auto_select: false
        });

        window.google.accounts.id.prompt();
        return true;
    }

    if (!iniciar()) {
        var intentos = 0;
        var t = window.setInterval(function () {
            intentos++;
            if (iniciar() || intentos > 25) {
                window.clearInterval(t);
            }
        }, 300);
    }
})();
