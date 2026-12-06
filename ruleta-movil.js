var PAUSA_CADA = 15; // debe coincidir con ruleta-movil.js

function verificarPausa() {
    if (window.cantados.length > 0
        && window.cantados.length % PAUSA_CADA === 0
        && window.cantados.length < 75
        && !window.enPausa) {
        window.enPausa = true;
        guardarPartidaEnSupabase();
        if (window.modoAutomatico) window.detenerBingoAutomatico();
        actualizarEtapas();
        mostrarToast('⏸️ PAUSA (' + PAUSA_CADA + ' números). Elige MANUAL o AUTO.', 'error');
        if (typeof activarPausaAdmin === 'function') activarPausaAdmin(60);
        else {
            // Fallback si ruleta-movil.js no cargó
            window.pausaTimeout = setTimeout(function() {
                window.enPausa = false;
                guardarPartidaEnSupabase();
                actualizarEtapas();
                mostrarToast('✅ Pausa terminada', 'success');
            }, 60000);
        }
    }
}
