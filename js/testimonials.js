/**
 * Muy Únicos — Testimonios / Reseñas Google
 * Carga: shortcode mu_testimonios_section
 * Datos PHP→JS: muTestimonials (wp_localize_script)
 *   reviews  → listado de reseñas (option mu_reviews_master_db)
 *   lang     → idioma de la URL actual ('es' | 'pt' | 'en')
 *   i18n     → cadenas fijas de la sección ya resueltas por idioma
 *   isAdmin  → muestra los controles de edición
 *
 * Traducción por reseña: review.text_pt / review.text_en. Vacío = sin
 * traducción, se muestra el comentario en español (text).
 *
 * @package GeneratePress_Child
 */
(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {

        var data = (typeof muTestimonials !== 'undefined') ? muTestimonials : {};
        var allReviews = Array.isArray(data.reviews) ? data.reviews : [];
        var i18n       = data.i18n || {};
        var lang       = data.lang || 'es';
        var isAdmin    = typeof muTestimonials !== 'undefined' && muTestimonials.isAdmin;

        function t(key, fallback) {
            return i18n[key] || fallback;
        }

        function reviewText(review) {
            if (lang !== 'es') {
                var translated = review['text_' + lang];
                if (translated) return translated;
            }
            return review.text || '';
        }

        function esc(value) {
            return String(value == null ? '' : value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function safeUrl(url) {
            if (typeof url !== 'string') return '';
            var value = url.trim();
            if (!value || !/^https?:\/\//i.test(value) || /\s/.test(value)) return '';
            return value;
        }

        var WORD_LIMIT = 45;
        var RING_MS_FALLBACK = 10000;
        var defaultAvatar = 'https://lh3.googleusercontent.com/a/default-user';
        var reduceMotion = !!(window.matchMedia
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        function fisherYatesShuffle(arr) {
            var a = arr.slice();
            for (var i = a.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var tmp = a[i];
                a[i] = a[j];
                a[j] = tmp;
            }
            return a;
        }

        function truncate(str, maxWords) {
            str = String(str == null ? '' : str);
            var words = str.split(' ');
            if (words.length <= maxWords) return str;
            return words.slice(0, maxWords).join(' ') + '…';
        }

        function getStars(rating) {
            var n = Math.floor(Number(rating));
            if (!isFinite(n) || n <= 0) return '';
            if (n > 5) n = 5;
            return '★'.repeat(n);
        }

        function getRelativeTime(review) {
            var timestamp = review.time;
            if (!timestamp) return '';

            var seconds = Math.round((Date.now() - new Date(timestamp * 1000).getTime()) / 1000);
            if (!isFinite(seconds)) return String(review.relative_time_description || '');
            if (seconds < 60) return t('justNow', 'hace un momento');

            var locale = 'es' === lang ? 'es-AR' : ('pt' === lang ? 'pt-BR' : 'en-US');
            var units  = [
                ['year', 31536000],
                ['month', 2629800],
                ['week', 604800],
                ['day', 86400],
                ['hour', 3600],
                ['minute', 60]
            ];

            try {
                var formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
                for (var i = 0; i < units.length; i++) {
                    var amount = Math.floor(seconds / units[i][1]);
                    if (amount >= 1) return formatter.format(-amount, units[i][0]);
                }
            } catch (e) {
            }

            return String(review.relative_time_description || '');
        }

        function visibleReviews() {
            if (isAdmin) return allReviews.slice();
            return allReviews.filter(function (review) {
                return !review.hidden && !review.posible_duplicado;
            });
        }

        function initSection(shell) {
            var container = shell.querySelector('[data-mu-reviews-grid]')
                || shell.querySelector('.mu-grid-reviews');
            if (!container) return;

            var rotateBtn = shell.querySelector('[data-mu-rotate]')
                || shell.querySelector('.mu-nav-btn.refresh');
            var ringArc = rotateBtn ? rotateBtn.querySelector('.mu-refresh-ring-arc') : null;

            var deck = [];
            var lastBatch = [];
            var canRotate = false;
            var rotateTimer = null;
            var lastManualRotation = 0;
            var loading = false;
            var pauseReasons = {};
            var hoverSources = { button: false, grid: false };

            function isPaused() {
                for (var reason in pauseReasons) {
                    if (Object.prototype.hasOwnProperty.call(pauseReasons, reason)) return true;
                }
                return false;
            }

            function needsFallbackTimer() {
                return reduceMotion || !ringArc;
            }

            function stopFallbackTimer() {
                if (!rotateTimer) return;
                clearInterval(rotateTimer);
                rotateTimer = null;
            }

            function startFallbackTimer() {
                if (!needsFallbackTimer() || rotateTimer || isPaused() || !canRotate) return;
                rotateTimer = setInterval(rotateReviews, ringDurationMs());
            }

            function syncClock() {
                var paused = isPaused();
                if (rotateBtn) {
                    if (paused) rotateBtn.classList.add('is-paused');
                    else rotateBtn.classList.remove('is-paused');
                }
                if (paused || !canRotate) stopFallbackTimer();
                else startFallbackTimer();
            }

            function addPause(reason) {
                if (pauseReasons[reason]) return;
                pauseReasons[reason] = true;
                syncClock();
            }

            function removePause(reason) {
                if (!pauseReasons[reason]) return;
                delete pauseReasons[reason];
                syncClock();
            }

            function setHover(source, active) {
                hoverSources[source] = !!active;
                if (hoverSources.button || hoverSources.grid) addPause('hover');
                else removePause('hover');
            }

            function ringDurationMs() {
                if (!rotateBtn) return RING_MS_FALLBACK;

                var raw = '';
                try {
                    raw = window.getComputedStyle(rotateBtn).getPropertyValue('--mu-ring-duration').trim();
                } catch (e) {
                    raw = '';
                }

                var match = /^([\d.]+)(ms|s)$/.exec(raw);
                if (!match) return RING_MS_FALLBACK;

                var value = parseFloat(match[1]);
                return 'ms' === match[2] ? value : value * 1000;
            }

            function restartRing() {
                if (!ringArc) return;

                if (typeof ringArc.getAnimations === 'function') {
                    var animations = ringArc.getAnimations();
                    if (animations && animations.length) {
                        for (var i = 0; i < animations.length; i++) {
                            animations[i].currentTime = 0;
                        }
                        return;
                    }
                }

                ringArc.style.animation = 'none';
                void ringArc.offsetWidth;
                ringArc.style.animation = '';
            }

            function drawReviews(visible, count) {
                var picked = [];
                var prev = lastBatch.slice();

                deck = deck.filter(function (review) {
                    return visible.indexOf(review) !== -1;
                });

                function skipped() {
                    var ids = prev.slice();
                    for (var i = 0; i < picked.length; i++) {
                        if (ids.indexOf(picked[i]) === -1) ids.push(picked[i]);
                    }
                    return ids;
                }

                function take(ids) {
                    for (var i = 0; i < deck.length; i++) {
                        if (ids.indexOf(deck[i]) === -1) {
                            picked.push(deck.splice(i, 1)[0]);
                            return true;
                        }
                    }
                    return false;
                }

                var guard = 0;
                while (picked.length < count && guard++ < count + visible.length + 5) {
                    if (!deck.length) deck = fisherYatesShuffle(visible);
                    if (!take(skipped())) {
                        if (!take(picked)) break;
                    }
                }

                lastBatch = picked.slice();
                return picked;
            }

            function renderCards(selection) {
                var html = '';

                for (var i = 0; i < selection.length; i++) {
                    var review = selection[i] || {};
                    var delay = i * 100;
                    var reviewIndex = allReviews.indexOf(review);
                    var photoUrl = safeUrl(review.profile_photo_url) || defaultAvatar;
                    var purchaseUrl = safeUrl(review.purchase_photo_url);
                    var authorUrl = safeUrl(review.author_url) || safeUrl(review.profile_url);
                    var authorName = review.author_name == null ? '' : String(review.author_name);
                    var rating = Number(review.rating);
                    if (!isFinite(rating)) rating = 0;

                    var purchasePhotoHtml = '';
                    if (purchaseUrl) {
                        purchasePhotoHtml = '<div class="mu-purchase-photo"><img src="'
                            + esc(purchaseUrl) + '" alt="' + esc(t('purchasePhotoAlt', 'Foto de la compra'))
                            + '" loading="lazy"></div>';
                    }

                    var editBtn = isAdmin
                        ? '<button type="button" class="mu-review-edit-btn" data-review-index="' + esc(reviewIndex) + '">Editar</button>'
                        : '';
                    var timeDisplay = getRelativeTime(review);
                    var dupBadge = (isAdmin && review.posible_duplicado)
                        ? '<span class="mu-review-dup-badge" title="Se importó otra reseña con el mismo nombre">posible duplicado</span>'
                        : '';
                    var cardClass = 'mu-review-wrapper mu-review-fade' + (isAdmin ? ' is-admin' : '');
                    var cardOpen;
                    var cardClose;

                    if (authorUrl) {
                        cardOpen = '<a href="' + esc(authorUrl) + '" target="_blank" rel="noopener noreferrer" class="mu-review-card" title="Ver en Google">';
                        cardClose = '</a>';
                    } else {
                        cardOpen = '<div class="mu-review-card">';
                        cardClose = '</div>';
                    }

                    html +=
                        '<div class="' + cardClass + '" style="animation-delay:' + delay + 'ms">' +
                            cardOpen +
                                '<div class="mu-review-meta">' +
                                    '<img src="' + esc(photoUrl) + '" alt="' + esc('Foto de ' + authorName) + '" width="45" height="45" loading="lazy" class="mu-review-avatar" data-mu-avatar="1">' +
                                    '<div>' +
                                        '<div class="mu-author-name">' + esc(authorName) + dupBadge + '</div>' +
                                        '<div class="mu-stars" aria-label="' + esc(rating + ' estrellas') + '">' + esc(getStars(rating)) + '</div>' +
                                    '</div>' +
                                '</div>' +
                                '<div class="mu-review-body">' +
                                    purchasePhotoHtml +
                                    '<p class="mu-review-text">“' + esc(truncate(reviewText(review), WORD_LIMIT)) + '”</p>' +
                                '</div>' +
                                '<small class="mu-review-time">' + esc(timeDisplay) + '</small>' +
                            cardClose +
                            editBtn +
                        '</div>';
                }

                container.innerHTML = html;
            }

            function renderReviews() {
                var visible = visibleReviews();
                var count = visible.length;

                if (!count) {
                    canRotate = false;
                    deck = [];
                    lastBatch = [];
                    if (rotateBtn) rotateBtn.hidden = true;
                    container.innerHTML = '<p class="mu-reviews-empty">' + esc(t('empty', 'No hay opiniones para mostrar.')) + '</p>';
                    syncClock();
                    return;
                }

                if (count <= 3) {
                    canRotate = false;
                    deck = [];
                    lastBatch = [];
                    if (rotateBtn) rotateBtn.hidden = true;
                    renderCards(visible.slice());
                    syncClock();
                    return;
                }

                canRotate = true;
                if (rotateBtn) rotateBtn.hidden = false;
                renderCards(drawReviews(visible, 3));
                syncClock();
            }

            function rotateReviews() {
                if (!canRotate || loading) return;
                loading = true;

                if (rotateBtn) rotateBtn.classList.add('is-spinning');
                container.classList.add('is-loading');

                setTimeout(function () {
                    renderReviews();
                    container.classList.remove('is-loading');
                    if (rotateBtn) rotateBtn.classList.remove('is-spinning');
                    loading = false;
                }, 200);
            }

            function onImageError(e) {
                var img = e && e.target;
                if (!img) return;
                if (img.tagName && String(img.tagName).toUpperCase() !== 'IMG') return;

                var applied = (typeof img.getAttribute === 'function') ? img.getAttribute('data-mu-fallback') : null;
                if (applied === '1') return;

                if (typeof img.setAttribute === 'function') {
                    img.setAttribute('data-mu-fallback', '1');
                }

                var isAvatar = (typeof img.getAttribute === 'function') && img.getAttribute('data-mu-avatar') === '1';
                if (isAvatar) {
                    img.src = defaultAvatar;
                    return;
                }

                var photo = img.closest ? img.closest('.mu-purchase-photo') : null;
                if (photo && photo.parentNode) {
                    photo.parentNode.removeChild(photo);
                } else if (img.style) {
                    img.style.display = 'none';
                }
            }

            function initClock() {
                restartRing();

                if (rotateBtn) {
                    rotateBtn.addEventListener('click', function (e) {
                        if (e && typeof e.preventDefault === 'function') e.preventDefault();
                        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
                        if (!canRotate) return;

                        lastManualRotation = Date.now();
                        rotateReviews();
                        restartRing();
                    });

                    rotateBtn.addEventListener('mouseenter', function () { setHover('button', true); });
                    rotateBtn.addEventListener('mouseleave', function () { setHover('button', false); });
                }

                container.addEventListener('mouseenter', function () { setHover('grid', true); });
                container.addEventListener('mouseleave', function () { setHover('grid', false); });

                var pointerFocus = false;
                shell.addEventListener('pointerdown', function () { pointerFocus = true; }, true);
                shell.addEventListener('keydown', function () { pointerFocus = false; }, true);

                shell.addEventListener('focusin', function () {
                    if (pointerFocus) {
                        pointerFocus = false;
                        return;
                    }
                    addPause('focus');
                });
                shell.addEventListener('focusout', function (e) {
                    var next = e && e.relatedTarget;
                    if (next && typeof shell.contains === 'function' && shell.contains(next)) return;
                    removePause('focus');
                });

                if (ringArc && !reduceMotion) {
                    ringArc.addEventListener('animationiteration', function () {
                        if (isPaused() || !canRotate) return;
                        if (Date.now() - lastManualRotation < 250) return;
                        rotateReviews();
                    });
                }

                document.addEventListener('visibilitychange', function () {
                    if (document.hidden) {
                        addPause('hidden');
                    } else {
                        restartRing();
                        removePause('hidden');
                    }
                });

                if (typeof IntersectionObserver === 'function') {
                    var observer = new IntersectionObserver(function (entries) {
                        entries.forEach(function (entry) {
                            if (entry.isIntersecting) removePause('offscreen');
                            else addPause('offscreen');
                        });
                    });
                    observer.observe(container);
                }

                if (document.hidden) addPause('hidden');
            }

            container.addEventListener('error', onImageError, true);

            container.addEventListener('click', function (e) {
                var target = e && e.target;
                var btn = target && target.closest ? target.closest('.mu-review-edit-btn') : null;
                if (!btn) return;

                e.preventDefault();
                e.stopPropagation();

                var index = parseInt(btn.getAttribute('data-review-index'), 10);
                if (!isNaN(index) && typeof window.openReviewModal === 'function') {
                    window.openReviewModal(index);
                }
            });

            initClock();
            renderReviews();
        }

        var shells = document.querySelectorAll('[data-mu-reviews], .mu-reviews-shell');
        for (var s = 0; s < shells.length; s++) {
            initSection(shells[s]);
        }
    });

    window.openReviewModal = function (index) {
        if (typeof window.muReviewModal !== 'undefined') {
            window.muReviewModal.open(index);
        }
    };

    window.closeReviewModal = function () {
        if (typeof window.muReviewModal !== 'undefined') {
            window.muReviewModal.close();
        }
    };
}());
