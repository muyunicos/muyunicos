(function($) {
    'use strict';
    if ( 'undefined' === typeof $ || ! $.fn ) return;

    $(document).ready(function() {
        var $form = $('form.variations_form');
        if ( ! $form.length ) return;

        var didAutoSelect = false;
        var targetSlug = (window.muDigitalVariation && window.muDigitalVariation.targetSlug) || 'digitales';

        function autoSelectFormatVariation() {
            if ( didAutoSelect ) return;

            var $select = $form.find('select[name^="attribute_pa_formato"], select[name^="attribute_formato"]');
            if ( ! $select.length ) return;

            if ( $select.val() !== targetSlug ) {
                $select.val(targetSlug);
            }

            didAutoSelect = true;

            $select.trigger('change');
            $form.trigger('check_variations');

            hideRowAndTable($select, $form);
        }

        function hideRowAndTable($select, $form) {
            var $row = $select.closest('tr');
            $row.hide();

            if ( $form.find('table.variations tr:visible').length === 0 ) {
                $form.find('.variations').fadeOut(200);
            }
            $form.find('.reset_variations').hide();
        }

        $form.on('wc_variation_form', function() {
            setTimeout(autoSelectFormatVariation, 100);
        });

        setTimeout(autoSelectFormatVariation, 400);
    });
})(jQuery);
