/**
 * Checkout JS - Muy Únicos
 * Migrado desde snippet "Checkout Híbrido Optimizado"
 * Vars PHP recibidas via wp_localize_script como `muCheckout`
 *
 * Incluye: Checkout Login Gate
 * Carga: is_checkout() && ! is_order_received_page()
 */
jQuery(document).ready(function ($) {
    'use strict';

    // --- CONFIG (PHP → JS via wp_localize_script) ---
    const isLoggedIn  = muCheckout.isLoggedIn;
    const ajaxUrl     = muCheckout.ajaxUrl;
    const ajaxNonce   = muCheckout.nonce;
    const myAccountUrl = muCheckout.myAccountUrl;

    // --- INYECCIONES DOM INICIALES ---
    if ($('#wa-status-msg').length === 0) {
        $('label[for="billing_phone"]').append('<span id="wa-status-msg"></span>');
    }
    if ($('#mu_wa_valid').length === 0) {
        $('form.checkout').append('<input type="hidden" name="mu_wa_valid" id="mu_wa_valid" value="1">');
    }

    // --- REFERENCIAS ---
    const $phoneInput   = $('#billing_phone');
    const $countryInput = $('#billing_country');
    const $phoneWrapper = $('#billing_phone_field');
    let valTimer;

    // ================================================
    // LÓGICA WHATSAPP
    // ================================================

    function validarWhatsApp() {
        if (typeof libphonenumber === 'undefined') {
            setTimeout(validarWhatsApp, 500);
            return;
        }
        const rawVal      = $phoneInput.val();
        const countryCode = $countryInput.val();
        const cleanDigits = rawVal.replace(/\D/g, '');

        if (rawVal.trim().length === 0) {
            $phoneWrapper.removeClass('hide-optional');
            setVisualState('reset');
            $('#mu_wa_valid').val('1');
            return;
        }
        $phoneWrapper.addClass('hide-optional');
        if (cleanDigits.length <= 6) {
            setVisualState('reset');
            $('#mu_wa_valid').val('0');
            return;
        }
        try {
            const pn = libphonenumber.parsePhoneNumber(rawVal, countryCode);
            if (pn && pn.isValid()) {
                setVisualState('valid', '\u2713 ' + pn.formatInternational());
                $('#mu_wa_valid').val('1');
            } else {
                setVisualState('error', 'Revis\u00e1 el n\u00famero');
                $('#mu_wa_valid').val('0');
            }
        } catch (e) {
            setVisualState('error', 'Revis\u00e1 el n\u00famero');
            $('#mu_wa_valid').val('0');
        }
    }

    function setVisualState(state, text) {
        text = text || '';
        $phoneInput.parent().removeClass('mu-field-valid mu-field-error');
        const $status = $('#wa-status-msg');
        if (state === 'valid') {
            $phoneInput.parent().addClass('mu-field-valid');
            $status.html('<span class="wa-ok">' + text + '</span>');
        } else if (state === 'error') {
            $phoneInput.parent().addClass('mu-field-error');
            $status.html('<span class="wa-err">' + text + '</span>');
        } else {
            $status.text('');
        }
    }

    function autoPrefix() {
        if (typeof libphonenumber === 'undefined') return;
        if ($phoneInput.val() === '') {
            try {
                const code = libphonenumber.getCountryCallingCode($countryInput.val());
                $phoneInput.val('+' + code + ' ');
            } catch (e) {}
        }
    }

    $phoneInput.on('input keyup', function () {
        clearTimeout(valTimer);
        valTimer = setTimeout(validarWhatsApp, 800);
    });
    $phoneInput.on('blur', validarWhatsApp);
    $countryInput.on('change', function () {
        autoPrefix();
        setTimeout(validarWhatsApp, 100);

        // ================================================
        // REDIRECCIÓN AL SUBDOMINIO AL CAMBIAR DE PAÍS
        // Si el cliente selecciona un país distinto al actual,
        // redirigir al subdominio correspondiente para que
        // WCPBC actualice moneda/precios automáticamente.
        // ================================================
        var newCountry = $(this).val();
        if (!newCountry || !muCheckout.countries || !muCheckout.currentCountry) return;
        if (newCountry === muCheckout.currentCountry) return;

        var country = muCheckout.countries[newCountry];
        if (!country || !country.host) return;

        // Construir path actual (pathname + search)
        var path = window.location.pathname + window.location.search;

        // Agregar prefijo de idioma si corresponde (BR→/pt, US→/en).
        // La raíz ('/' o '') no se prefija: /pt/ duplicaría la home del subdominio.
        var isRoot = (path === '' || path === '/');
        if (!isRoot && country.prefix && path.indexOf(country.prefix) !== 0) {
            path = country.prefix + path;
        }

        // Redirigir al subdominio del país seleccionado
        window.location.href = 'https://' + country.host + path;
    });
    $(window).on('load', function () {
        setTimeout(function () { autoPrefix(); validarWhatsApp(); }, 1000);
    });

    // ================================================
    // LÓGICA NOMBRE: sincroniza campos nativos ocultos
    // ================================================
    $('#billing_full_name').on('input change', function () {
        const val   = $(this).val().trim();
        const space = val.indexOf(' ');
        if (space !== -1) {
            $('#billing_first_name').val(val.substring(0, space));
            $('#billing_last_name').val(val.substring(space + 1));
        } else {
            $('#billing_first_name').val(val);
            $('#billing_last_name').val('.');
        }
    });

    // ================================================
    // TOGGLE FÍSICO: mostrar/ocultar campos dirección
    // El check existente es el ÚNICO interruptor de obligatoriedad:
    // desmarcado = ningún campo de dirección obligatorio.
    // ================================================
    const $addrFields = $('.mu-physical-address-field');

    function sincronizarDireccion() {
        if ($('#mu-toggle-shipping').is(':checked')) {
            return;
        }
        $addrFields.removeClass('validate-required woocommerce-invalid woocommerce-invalid-required-field');
        $addrFields.find('label .required').remove();
    }

    function reordenarCamposContacto() {
        const $wrapper = $('.woocommerce-billing-fields__field-wrapper');
        if (!$wrapper.length) return;

        const orden = {
            billing_full_name_field: 10,
            billing_country_field: 20,
            mu_header_row: 25,
            billing_email_field: 30,
            billing_phone_field: 40,
            mu_toggle_row: 45,
            billing_address_1_field: 50,
            billing_address_2_field: 60,
            billing_city_field: 70,
            billing_postcode_field: 80,
            billing_state_field: 90
        };

        const $rows = $wrapper.children('.form-row').detach();
        $rows.sort(function (a, b) {
            const pa = orden[$(a).attr('id')] || 999;
            const pb = orden[$(b).attr('id')] || 999;
            return pa - pb;
        }).appendTo($wrapper);
    }

    function restaurarEtiquetaTelefono() {
        const $label = $('label[for="billing_phone"]');
        if (!$label.length) return;

        const $textNodes = $label.contents().filter(function () { return this.nodeType === 3; });
        if ($textNodes.length) {
            $textNodes.first().replaceWith('WhatsApp ');
        } else {
            $label.prepend('WhatsApp ');
        }

        if (!$('#wa-status-msg').length) {
            $label.append('<span id="wa-status-msg"></span>');
        }
    }

    function restaurarEtiquetasAR() {
        const etiquetas = {
            billing_address_1_field: 'Dirección',
            billing_address_2_field: 'Piso / Depto',
            billing_city_field: 'Localidad',
            billing_postcode_field: 'Código Postal',
            billing_state_field: 'Provincia'
        };

        Object.keys(etiquetas).forEach(function (id) {
            const $label = $('#' + id + ' label');
            if (!$label.length) return;

            const $textNodes = $label.contents().filter(function () { return this.nodeType === 3; });
            if ($textNodes.length) {
                $textNodes.first().replaceWith(etiquetas[id] + ' ');
            }
        });
    }

    function restaurarDireccion() {
        if (!$('#mu-toggle-shipping').is(':checked')) {
            return;
        }
        $(document.body).trigger('country_to_state_changing', [
            $('#billing_country').val(),
            $('#billing_country').closest('.woocommerce-billing-fields')
        ]);
        setTimeout(function () {
            reordenarCamposContacto();
            restaurarEtiquetaTelefono();
            restaurarEtiquetasAR();
        }, 0);
    }

    $('#mu-toggle-shipping').on('change', function () {
        if ($(this).is(':checked')) {
            $addrFields.removeClass('mu-hidden').hide().slideDown();
            setTimeout(restaurarDireccion, 0);
        } else {
            $addrFields.slideUp(function () { $(this).addClass('mu-hidden'); });
            sincronizarDireccion();
            setTimeout(function () {
                reordenarCamposContacto();
                restaurarEtiquetaTelefono();
                restaurarEtiquetasAR();
            }, 0);
        }
    });
    if ($('#mu-toggle-shipping').is(':checked')) {
        $addrFields.removeClass('mu-hidden');
    }

    // address-i18n vuelve a marcar y reordenar los campos al cambiar país/estado.
    $(document.body).on('country_to_state_changing updated_checkout', function () {
        setTimeout(function () {
            sincronizarDireccion();
            reordenarCamposContacto();
            restaurarEtiquetaTelefono();
            restaurarEtiquetasAR();
        }, 0);
    });
    setTimeout(function () {
        sincronizarDireccion();
        reordenarCamposContacto();
        restaurarEtiquetaTelefono();
        restaurarEtiquetasAR();
    }, 0);

    // ================================================
    // AJAX EMAIL — solo para guests
    // ================================================
    if (!isLoggedIn) {
        let emailTimer;
        $('#billing_email').on('keyup change', function () {
            const email = $(this).val();
            const $wrap = $(this).parent();
            clearTimeout(emailTimer);
            if (/^.+@.+\..+$/.test(email)) {
                $wrap.addClass('mu-field-valid');
                emailTimer = setTimeout(function () {
                    $.post(ajaxUrl, {
                        action:   'mu_check_email',
                        email:    email,
                        security: ajaxNonce
                    }, function (res) {
                        if (res.exists) {
                            $('#mu-email-exists-notice')
                                .html('\uD83D\uDC4B Ya ten\u00e9s cuenta. <a href="#" class="mu-open-modal">Inici\u00e1 sesi\u00f3n</a>.')
                                .slideDown();
                        } else {
                            $('#mu-email-exists-notice').slideUp();
                        }
                    });
                }, 1000);
            } else {
                $wrap.removeClass('mu-field-valid');
                $('#mu-email-exists-notice').slideUp();
            }
        });
    }

    // Aceptar términos automáticamente
    $('input[name="terms"]').prop('checked', true);

    // ================================================
    // CHECKOUT LOGIN GATE
    // ================================================
    (function () {
        'use strict';

        const guestBtn  = document.getElementById('mu-continue-guest-btn');
        const loginBtn  = document.getElementById('mu-checkout-open-modal');
        const notice    = document.getElementById('mu-checkout-notice');

        if (!notice) return; // Gate no presente (usuario logueado o page order-received)

        var activateGuestMode = function () {
            document.body.classList.add('mu-guest-checkout');
            notice.classList.add('mu-hidden');
            try { sessionStorage.setItem('mu_guest_active', 'true'); } catch (e) {}
            setTimeout(function () {
                var billing = document.querySelector('.woocommerce-billing-fields');
                if (billing) {
                    billing.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    var firstInput = billing.querySelector('input:not([type="hidden"])');
                    if (firstInput) firstInput.focus();
                }
            }, 300);
        };

        if (guestBtn) {
            guestBtn.addEventListener('click', function (e) {
                e.preventDefault();
                activateGuestMode();
            });
        }

        if (loginBtn) {
            loginBtn.addEventListener('click', function (e) {
                e.preventDefault();
                var trigger = document.querySelector('.mu-open-auth-modal, .login-btn, [href="#login"]');
                if (trigger && trigger !== loginBtn) {
                    trigger.click();
                } else {
                    window.location.href = myAccountUrl;
                }
            });
        }

        // Restaurar estado de sesión previa
        try {
            if (sessionStorage.getItem('mu_guest_active') === 'true') {
                document.body.classList.add('mu-guest-checkout');
                notice.classList.add('mu-hidden');
            }
        } catch (e) {}
    }());

});
