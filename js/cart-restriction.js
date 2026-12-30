(function($) {
    "use strict";
    if (typeof $ !== "function") return;

    $(document).on("click", ".mu-cart-restriction-remove", function(e) {
        e.preventDefault();
        var $btn = $(this);
        if ($btn.hasClass("is-loading")) return;

        $btn.addClass("is-loading").prop("disabled", true);
        var nonce = $btn.data("nonce");
        var ajaxUrl = (window.muCartRestriction && window.muCartRestriction.ajaxUrl) || "";

        if (!ajaxUrl) {
            $btn.removeClass("is-loading").prop("disabled", false);
            alert("No se pudo procesar la solicitud. Recargá la página e intentá de nuevo.");
            return;
        }

        $.ajax({
            url: ajaxUrl,
            type: "POST",
            data: {
                action: "mu_remove_physical_products",
                nonce: nonce
            },
            success: function(response) {
                if (response && response.success) {
                    window.location.reload();
                } else {
                    $btn.removeClass("is-loading").prop("disabled", false);
                    alert(response && response.data && response.data.message ? response.data.message : "Error al remover productos.");
                }
            },
            error: function() {
                $btn.removeClass("is-loading").prop("disabled", false);
                alert("Error de conexión. Intenta de nuevo.");
            }
        });
    });
})(jQuery);
