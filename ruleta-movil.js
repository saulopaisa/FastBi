// ruleta-movil.js - Navegación y UI móvil (Supabase)

var pestanaActual = 'config';
var intervaloCronometroVisual = null;
var intervaloCronometroRuleta = null;
var cronometroModoActual = null;

// Configuración de pausa: cada cuántos números se hace la pausa automática
var PAUSA_CADA = 15;

// Deduplicación de mensajes del chat (para no duplicar si Realtime también entrega el INSERT)
var idsMensajesChatVistos = new Set();

// ============ NAVEGACIÓN ============
function navegarA(seccion) {
    document.querySelectorAll('.nav-item').forEach(function(n) { n.classList.remove('activo'); });

    var navId = 'navConfig';
    if (seccion === 'ruleta') navId = 'navRuleta';
    else if (seccion === 'verificar') navId = 'navVerificar';
    else if (seccion === 'chat') navId = 'navChat';

    var navEl = document.getElementById(navId);
    if (navEl) navEl.classList.add('activo');

    document.querySelectorAll('.section-config, .section-ruleta').forEach(function(s) { s.classList.remove('activo'); });

    if (seccion === 'config') {
        document.getElementById('sectionConfig').classList.add('activo');
    } else if (seccion === 'ruleta') {
        if (window.etapaActual >= 3) {
            document.getElementById('sectionRuleta').classList.add('activo');
        } else {
            mostrarToast('⚠️ Configura la partida primero', 'error');
            document.getElementById('sectionConfig').classList.add('activo');
            document.getElementById('navConfig').classList.add('activo');
            return;
        }
    }
    pestanaActual = seccion;
}

// ============ GENERAR LINK DE SALA ============
function generarLinkSala() {
    var salaId = localStorage.getItem('salaActiva') || 'bingo-default';
    var base = location.origin + location.pathname.replace(/[^\/]*$/, '');
    var link = base + 'jugador.html?sala=' + encodeURIComponent(salaId) + '&jugador=NOMBRE';
    navigator.clipboard.writeText(link).then(function() {
        alert('✅ Link de sala copiado:\n\n' + link + '\n\nReemplaza NOMBRE por el nombre del jugador antes de enviarlo.');
    }).catch(function() {
        prompt('📋 Copia este link y reemplaza NOMBRE:', link);
    });
}

// ============ VERIFICAR PARTIDA VIGENTE ============
function verificarPartidaVigente() {
    var aviso = document.getElementById('partidaVigente');
    var btnComenzar = document.getElementById('btnComenzarPartida');
    var btnReiniciarConfig = document.getElementById('btnReiniciarPartida');

    if (window.partidaIniciada) {
        if (aviso) aviso.style.display = 'block';
        if (btnComenzar) {
            btnComenzar.disabled = true;
            btnComenzar.textContent = '✅ PARTIDA INICIADA';
            btnComenzar.style.animation = 'none';
            btnComenzar.style.boxShadow = 'none';
        }
        if (btnReiniciarConfig) btnReiniciarConfig.style.display = 'block';
    } else {
        if (aviso) aviso.style.display = 'none';
        if (btnComenzar) {
            btnComenzar.disabled = (window.etapaActual < 3);
            btnComenzar.textContent = '🚀 INICIAR PARTIDA';
            btnComenzar.style.animation = 'glowComenzar 2s infinite';
            btnComenzar.style.boxShadow = '0 4px 20px rgba(16, 185, 129, 0.4)';
        }
        if (btnReiniciarConfig) btnReiniciarConfig.style.display = 'none';
    }
}

// ============ COMENZAR PARTIDA (solo cronómetro 60s → luego AUTO) ============
function comenzarPartida() {
    if (window.etapaActual < 3) { alert('⚠️ Primero configura jugadores y patrón.'); return; }
    if (window.partidaIniciada) { mostrarToast('⚠️ La partida ya está iniciada', 'error'); return; }

    window.partidaIniciada = true;
    window.enPausa = false;
    window.cronometroRestante = 60;
    cronometroModoActual = 'inicio';

    var btnComenzar = document.getElementById('btnComenzarPartida');
    if (btnComenzar) {
        btnComenzar.disabled = true;
        btnComenzar.textContent = '✅ PARTIDA INICIADA';
        btnComenzar.style.animation = 'none';
        btnComenzar.style.boxShadow = 'none';
    }

    var btnReiniciar = document.getElementById('btnReiniciarRuleta');
    if (btnReiniciar) btnReiniciar.style.display = 'block';

    var btnReiniciarConfig = document.getElementById('btnReiniciarPartida');
    if (btnReiniciarConfig) btnReiniciarConfig.style.display = 'block';

    var cronVisual = document.getElementById('cronometroVisual');
    var cronVisualRuleta = document.getElementById('cronometroVisualRuleta');
    if (cronVisual) cronVisual.style.display = 'block';
    if (cronVisualRuleta) cronVisualRuleta.style.display = 'block';

    var btnAuto = document.getElementById('btnAutoMobile');
    var btnManual = document.getElementById('drawBtnMobile');
    if (btnAuto) { btnAuto.disabled = true; btnAuto.textContent = '🤖 AUTO'; btnAuto.style.background = 'linear-gradient(135deg, #8b5cf6, #7c3aed)'; btnAuto.onclick = function() { window.iniciarBingoAutomatico(); }; }
    if (btnManual) { btnManual.disabled = true; btnManual.style.opacity = '0.5'; btnManual.style.pointerEvents = 'none'; }

    var payload = {
        sala_id: SALA_ID,
        estado: 'jugando',
        cantados: window.cantados || [],
        patron: window.patronBingo || [],
        patron_nombre: window.patronNombre || (typeof analizarPatron === 'function' ? analizarPatron(window.patronBingo) : null),
        jugadores_activos: window.jugadoresActivos || [],
        partida_iniciada: true,
        cronometro: 60,
        pausa: false,
        timestamp: Date.now()
    };
    supabaseClient.from('partidas').select('sala_id').eq('sala_id', SALA_ID).limit(1).then(async function(res) {
        if (res.error) { console.error('Error SELECT partidas (comenzar):', res.error); return; }
        if (res.data && res.data.length > 0) {
            var { error: errUpd } = await supabaseClient.from('partidas').update(payload).eq('sala_id', SALA_ID);
            if (errUpd) console.error('Error UPDATE partidas (comenzar):', errUpd);
        } else {
            var { error: errIns } = await supabaseClient.from('partidas').insert(payload);
            if (errIns) console.error('Error INSERT partidas (comenzar):', errIns);
        }
    });

    iniciarCronometroInicio(60, function() {
        mostrarToast('🎲 ¡Comienza el juego!', 'success');
        if ('speechSynthesis' in window) {
            var m = new SpeechSynthesisUtterance('¡Comienza el juego!');
            m.lang = 'es-ES'; m.rate = 0.9;
            window.speechSynthesis.speak(m);
        }
        if (window.iniciarBingoAutomatico) window.iniciarBingoAutomatico();
    });

    if (typeof actualizarEtapas === 'function') actualizarEtapas();
    verificarPartidaVigente();
    navegarA('ruleta');
    mostrarToast('⏳ Espera 60s. El juego empezará automáticamente.', 'success');
}

// ============ CRONÓMETRO DE INICIO ============
function iniciarCronometroInicio(segundos, alTerminar) {
    if (window.intervaloCronometroVisual) clearInterval(window.intervaloCronometroVisual);
    var tiempo = segundos;
    cronometroModoActual = 'inicio';

    function tick() {
        actualizarCronometroConfig(tiempo, segundos);
        actualizarCronometroRuleta(tiempo, segundos);
        supabaseClient.from('partidas').update({ cronometro: tiempo }).eq('sala_id', SALA_ID).then(function(){});
        if (tiempo <= 0) {
            clearInterval(window.intervaloCronometroVisual);
            window.intervaloCronometroVisual = null;
            var c1 = document.getElementById('cronometroVisual');
            var c2 = document.getElementById('cronometroVisualRuleta');
            if (c1) c1.style.display = 'none';
            if (c2) c2.style.display = 'none';
            cronometroModoActual = null;
            if (typeof alTerminar === 'function') alTerminar();
            return;
        }
        tiempo--;
    }
    tick();
    window.intervaloCronometroVisual = setInterval(tick, 1000);
}

// ============ PAUSA DEL ADMIN ============
function activarPausaAdmin(segundos) {
    window.enPausa = true;
    cronometroModoActual = 'pausa';
    supabaseClient.from('partidas').update({ pausa: true }).eq('sala_id', SALA_ID).then(function(){});

    var btnAuto = document.getElementById('btnAutoMobile');
    var btnManual = document.getElementById('drawBtnMobile');
    if (btnAuto) {
        btnAuto.disabled = false;
        btnAuto.textContent = '🤖 AUTO';
        btnAuto.style.background = 'linear-gradient(135deg, #8b5cf6, #7c3aed)';
        btnAuto.onclick = function() { window.iniciarBingoAutomatico(); };
    }
    if (btnManual) {
        btnManual.disabled = false;
        btnManual.style.opacity = '1';
        btnManual.style.pointerEvents = 'all';
    }

    setTimeout(function() {
        window.enPausa = false;
        cronometroModoActual = null;
        supabaseClient.from('partidas').update({ pausa: false }).eq('sala_id', SALA_ID).then(function(){});
        actualizarUIMovil();
        mostrarToast('▶️ Pausa terminada. Elige MANUAL o AUTO.', 'success');
    }, segundos * 1000);
}

// ============ REINICIAR PARTIDA ============
function reiniciarPartida() {
    if (!confirm('⚠️ ¿Reiniciar la partida?\n\nSe limpiarán TODOS los números cantados y el patrón. Los jugadores verán un aviso.')) return;

    if (window.reiniciarPartidaGlobal) window.reiniciarPartidaGlobal();

    if (window.intervaloCronometroVisual) { clearInterval(window.intervaloCronometroVisual); window.intervaloCronometroVisual = null; }
    if (window.intervaloCronometroRuleta) { clearInterval(window.intervaloCronometroRuleta); window.intervaloCronometroRuleta = null; }
    cronometroModoActual = null;
    var c1 = document.getElementById('cronometroVisual'); if (c1) c1.style.display = 'none';
    var c2 = document.getElementById('cronometroVisualRuleta'); if (c2) c2.style.display = 'none';

    var btnProg = document.getElementById('btnProgramarMobile');
    if (btnProg) { btnProg.textContent = '⏰ PROGRAMAR'; btnProg.disabled = true; }

    var btnAuto = document.getElementById('btnAutoMobile');
    if (btnAuto) {
        btnAuto.textContent = '🤖 AUTO';
        btnAuto.style.background = 'linear-gradient(135deg, #8b5cf6, #7c3aed)';
        btnAuto.onclick = function() { window.iniciarBingoAutomatico(); };
        btnAuto.disabled = true;
    }

    var btnManual = document.getElementById('drawBtnMobile');
    if (btnManual) { btnManual.disabled = true; btnManual.style.opacity = '0.5'; }

    var btnReiniciarRuleta = document.getElementById('btnReiniciarRuleta');
    if (btnReiniciarRuleta) btnReiniciarRuleta.style.display = 'none';

    var btnReiniciarConfig = document.getElementById('btnReiniciarPartida');
    if (btnReiniciarConfig) btnReiniciarConfig.style.display = 'none';

    verificarPartidaVigente();
    actualizarUIMovil();
    navegarA('config');
    mostrarToast('🔄 Partida reiniciada', 'success');
}

// ============ CRONÓMETRO VISUAL ============
function actualizarCronometroConfig(tiempo, tiempoTotal) {
    var mins = Math.floor(tiempo / 60), segs = tiempo % 60;
    var el = document.getElementById('cronometroVisualTiempo');
    if (el) el.textContent = String(mins).padStart(2, '0') + ':' + String(segs).padStart(2, '0');
    var prog = document.getElementById('cronometroVisualProgreso');
    if (prog) prog.style.width = ((tiempoTotal - tiempo) / tiempoTotal) * 100 + '%';
}

function actualizarCronometroRuleta(tiempo, tiempoTotal) {
    var mins = Math.floor(tiempo / 60), segs = tiempo % 60;
    var el = document.getElementById('cronometroVisualRuletaTiempo');
    if (el) el.textContent = String(mins).padStart(2, '0') + ':' + String(segs).padStart(2, '0');
    var prog = document.getElementById('cronometroVisualRuletaProgreso');
    if (prog) prog.style.width = ((tiempoTotal - tiempo) / tiempoTotal) * 100 + '%';
}

// ============ PROGRAMAR JUEGO (manual) ============
function programarJuegoMobile() {
    if (!window.partidaIniciada) { alert('⚠️ Primero inicia la partida'); return; }
    if (window.modoAutomatico && window.detenerBingoAutomatico) { window.detenerBingoAutomatico(); }

    var inputEl = document.getElementById('minutosInicioMobile');
    var valor = inputEl.value.trim();
    var tiempoTotal;

    if (valor.includes(':')) {
        var partes = valor.split(':');
        tiempoTotal = (parseInt(partes[0]) || 0) * 60 + (parseInt(partes[1]) || 0);
    } else {
        var num = parseFloat(valor);
        if (isNaN(num) || num <= 0) { alert('Ingresa un tiempo válido\nEj: 2:30 o 5'); return; }
        tiempoTotal = Math.round(num * 60);
    }

    if (tiempoTotal <= 0) { alert('El tiempo debe ser mayor a 0'); return; }

    var mins = Math.floor(tiempoTotal / 60), segs = tiempoTotal % 60;
    var tiempoStr = mins > 0 ? mins + ' min ' + segs + ' seg' : segs + ' seg';

    var cronVisual = document.getElementById('cronometroVisual');
    var cronVisualRuleta = document.getElementById('cronometroVisualRuleta');
    if (cronVisual) cronVisual.style.display = 'block';
    if (cronVisualRuleta) cronVisualRuleta.style.display = 'block';

    var btnProg = document.getElementById('btnProgramarMobile');
    if (btnProg) { btnProg.textContent = '⏳ ESPERANDO...'; btnProg.disabled = true; }

    var btnAuto = document.getElementById('btnAutoMobile');
    var btnManual = document.getElementById('drawBtnMobile');
    if (btnAuto) btnAuto.disabled = true;
    if (btnManual) { btnManual.disabled = true; btnManual.style.opacity = '0.5'; }

    iniciarCronometroInicio(tiempoTotal, function() {
        if (btnProg) { btnProg.textContent = '⏰ PROGRAMAR'; btnProg.disabled = false; }
        if (btnAuto) { btnAuto.disabled = false; btnAuto.onclick = function() { window.iniciarBingoAutomatico(); }; }
        if (btnManual) { btnManual.disabled = false; btnManual.style.opacity = '1'; btnManual.style.pointerEvents = 'all'; }
        if ('speechSynthesis' in window) { var msg = new SpeechSynthesisUtterance('¡Es hora!'); msg.lang = 'es-ES'; window.speechSynthesis.speak(msg); }
        mostrarToast('▶️ ¡Juego iniciado!', 'success');
    });

    mostrarToast('⏰ Cronómetro: ' + tiempoStr, 'success');
}

// ============ INICIAR AUTO ============
function iniciarAutoMobile() {
    if (!window.partidaIniciada) { alert('⚠️ Inicia la partida primero'); return; }
    if (window.modoAutomatico) { if (window.detenerBingoAutomatico) window.detenerBingoAutomatico(); return; }
    if (window.iniciarBingoAutomatico) window.iniciarBingoAutomatico();
}

// ============ SORTEO MANUAL ============
function sortearManualMobile() {
    if (!window.partidaIniciada) { alert('⚠️ Inicia la partida primero'); return; }
    if (window.modoAutomatico || window.enPausa) return;
    if (window.cantados.length >= 75) { mostrarToast('🎉 Fin del juego', 'success'); return; }
    var b;
    do { b = Math.floor(Math.random() * 75) + 1; } while (window.cantados.indexOf(b) !== -1);
    if (typeof cantarBola === 'function') cantarBola(b);
}

// ============ MODAL VERIFICADOR ============
function abrirModalVerificador() {
    if (window.etapaActual < 3) { mostrarToast('⚠️ Configura la partida primero', 'error'); return; }
    document.getElementById('modalVerificador').classList.add('activo');
}

function cerrarModalVerificador() {
    document.getElementById('modalVerificador').classList.remove('activo');
}

function buscarCartonMobile() {
    var id = document.getElementById('idABuscarMobile').value.trim();
    if (!id) { alert('Ingresa un ID'); return; }
    if (window.revisarCartonManual) window.revisarCartonManual();
}

// ============ CHAT ============
function toggleChat() {
    var panel = document.getElementById('chatPanel');
    panel.classList.toggle('activo');
    if (panel.classList.contains('activo')) {
        document.getElementById('chatBadge').style.display = 'none';
        document.getElementById('chatInput').focus();
    }
}

function enviarChat() {
    var input = document.getElementById('chatInput');
    var mensaje = input.value.trim();
    if (!mensaje) return;

    escribirMensajeAdmin(mensaje).then(function(res) {
        if (res.error) {
            console.error('Error enviando chat (admin):', res.error);
            mostrarToast('❌ No se pudo enviar: ' + (res.error.message || 'error'), 'error');
            return;
        }

        // Refresco inmediato en el DOM (no esperar a Realtime)
        agregarMensajeAdminAlDOM('📢 ' + mensaje, new Date().toLocaleTimeString());

        input.value = '';
        input.style.height = 'auto';
    });
}

function escribirMensajeAdmin(mensaje, jugador) {
    var payload = {
        sala_id: SALA_ID,
        mensaje: '📢 ' + mensaje,
        admin: true,
        sistema: false,
        timestamp: Date.now()
    };
    if (jugador) payload.jugador = jugador;
    return supabaseClient.from('chat').insert(payload);
}

function agregarMensajeAdminAlDOM(texto, hora) {
    var contenedor = document.getElementById('chatMensajes');
    if (!contenedor) return;
    var vacio = contenedor.querySelector('.chat-vacio');
    if (vacio) vacio.remove();
    var div = document.createElement('div');
    div.className = 'msg-item msg-admin';
    div.textContent = texto;
    var ts = document.createElement('div');
    ts.className = 'msg-timestamp';
    ts.textContent = hora;
    div.appendChild(ts);
    contenedor.appendChild(div);
    contenedor.scrollTop = contenedor.scrollHeight;
}

function limpiarChat() {
    if (confirm('¿Borrar toda la conversación del chat?')) {
        supabaseClient.from('chat').delete().eq('sala_id', SALA_ID).then(function() {
            document.getElementById('chatMensajes').innerHTML = '<p class="chat-vacio">Chat limpio</p>';
            idsMensajesChatVistos.clear();
            mostrarToast('🗑️ Chat borrado', 'success');
        });
    }
}

function escucharChat() {
    supabaseClient.from('chat').select('*').eq('sala_id', SALA_ID).order('id', { ascending: false }).limit(50).then(function(result) {
        var contenedor = document.getElementById('chatMensajes');
        if (!contenedor) return;
        if (!result.data || result.data.length === 0) {
            contenedor.innerHTML = '<p class="chat-vacio">No hay mensajes</p>';
            return;
        }
        contenedor.innerHTML = '';
        idsMensajesChatVistos.clear();
        result.data.reverse().forEach(function(msg) { agregarMensajeAlChat(contenedor, msg); });
        contenedor.scrollTop = contenedor.scrollHeight;
    });

    supabaseClient.channel('chat-ruleta-' + SALA_ID)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat', filter: 'sala_id=eq.' + SALA_ID }, function(payload) {
            var msg = payload.new;
            var contenedor = document.getElementById('chatMensajes');
            if (!contenedor) return;
            if (idsMensajesChatVistos.has(String(msg.id))) return;
            agregarMensajeAlChat(contenedor, msg);
            contenedor.scrollTop = contenedor.scrollHeight;
        })
        .subscribe();
}

function agregarMensajeAlChat(contenedor, msg) {
    idsMensajesChatVistos.add(String(msg.id));
    var div = document.createElement('div');
    if (msg.sistema) { div.className = 'msg-item msg-sistema'; }
    else if (msg.admin) { div.className = 'msg-item msg-admin'; }
    else { div.className = 'msg-item msg-jugador'; }
    div.textContent = msg.mensaje;
    var ts = document.createElement('div');
    ts.className = 'msg-timestamp';
    ts.textContent = new Date(msg.timestamp).toLocaleTimeString();
    div.appendChild(ts);
    contenedor.appendChild(div);
}

// ============ COPIAR SALA ============
function copiarSalaId() {
    var salaId = localStorage.getItem('salaActiva') || 'bingo-default';
    navigator.clipboard.writeText(salaId).then(function() {
        alert('✅ ID de sala: ' + salaId);
    });
}

// ============ ACTUALIZAR UI ============
function actualizarUIMovil() {
    var juegoListo = window.etapaActual >= 3;
    var enPausa = window.enPausa || false;
    var partidaIniciada = window.partidaIniciada || false;

    if (window.jugadoresActivos && window.jugadoresActivos.length > 0) {
        var txt = document.getElementById('statusJugadoresTexto');
        var check = document.getElementById('statusJugadoresCheck');
        var card = document.getElementById('statusJugadoresCard');
        if (txt) txt.textContent = window.jugadoresActivos.length + ' jugadores';
        if (check) check.textContent = '✅';
        if (card) card.classList.add('completado');
    }

    if (window.patronBingo && window.patronBingo.some(function(x) { return x; })) {
        var txt2 = document.getElementById('statusPatronTexto');
        var check2 = document.getElementById('statusPatronCheck');
        var card2 = document.getElementById('statusPatronCard');
        if (txt2) txt2.textContent = 'Configurado';
        if (check2) check2.textContent = '✅';
        if (card2) card2.classList.add('completado');
    }

    setDisabled('btnEtapa2Mobile', !(window.etapaActual >= 2));
    setDisabled('btnProgramarMobile', !juegoListo || enPausa || !partidaIniciada);
    setDisabled('btnAutoMobile', !juegoListo || enPausa || !partidaIniciada);
    setDisabled('drawBtnMobile', !juegoListo || enPausa || !partidaIniciada);

    var navRuleta = document.getElementById('navRuleta');
    if (navRuleta) { navRuleta.style.opacity = juegoListo ? '1' : '0.5'; navRuleta.style.pointerEvents = juegoListo ? 'all' : 'none'; }

    verificarPartidaVigente();
}

function setDisabled(id, state) {
    var el = document.getElementById(id);
    if (el) el.disabled = state;
}

// ============ TABLERO ============
function inicializarTableroMovil() {
    var grid = document.getElementById('historyGridMobile');
    if (!grid) return;
    grid.innerHTML = '';
    for (var i = 1; i <= 75; i++) {
        var div = document.createElement('div');
        div.className = 'celda-movil';
        div.textContent = i;
        if (window.cantados && window.cantados.indexOf(i) !== -1) div.classList.add('cantada');
        grid.appendChild(div);
    }
}

function actualizarTableroMovil() {
    var grid = document.getElementById('historyGridMobile');
    if (!grid) return;
    if (grid.children.length !== 75) { inicializarTableroMovil(); return; }
    for (var i = 1; i <= 75; i++) {
        var celda = grid.children[i - 1];
        var debeEstar = window.cantados && window.cantados.indexOf(i) !== -1;
        if (debeEstar !== celda.classList.contains('cantada')) celda.classList.toggle('cantada', debeEstar);
    }
}

// ============ AUTO-AJUSTAR TEXTAREA ============
function autoAjustarTextarea() {
    var textarea = document.getElementById('chatInput');
    if (!textarea) return;
    textarea.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 100) + 'px';
    });
}

// ============ INICIAR ============
document.addEventListener('DOMContentLoaded', function() {
    escucharChat();
    inicializarTableroMovil();
    verificarPartidaVigente();
    autoAjustarTextarea();

    var cronVisual = document.getElementById('cronometroVisual');
    var cronVisualRuleta = document.getElementById('cronometroVisualRuleta');
    if (cronVisual) cronVisual.style.display = 'none';
    if (cronVisualRuleta) cronVisualRuleta.style.display = 'none';

    setInterval(function() {
        actualizarUIMovil();
        actualizarTableroMovil();

        var total = window.cantados ? window.cantados.length : 0;
        var el = document.getElementById('totalCantadosMobile');
        if (el) el.textContent = total + '/75';

        var oc = document.getElementById('onlineCountMobile');
        if (oc && window.jugadoresActivos) oc.textContent = '👥 ' + window.jugadoresActivos.length;

        var alertaPC = document.getElementById('alertaBingo');
        var alertaMobile = document.getElementById('alertaBingoMobile');
        if (alertaPC && alertaMobile && alertaPC.style.display === 'block') {
            alertaMobile.style.display = 'block';
            var ajPC = document.getElementById('alertaJugador');
            var acPC = document.getElementById('alertaCarton');
            if (ajPC) document.getElementById('alertaJugadorMobile').textContent = ajPC.textContent;
            if (acPC) document.getElementById('alertaCartonMobile').textContent = acPC.textContent;
        }
    }, 1000);
});
