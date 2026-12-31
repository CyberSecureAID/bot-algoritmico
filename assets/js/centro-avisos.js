/* ══════════════════════════════════════════════════════════════════════════
   Centro de avisos de DecFreedom  (campanita del lobby)
   ---------------------------------------------------------------------------
   - Eventos/novedades para TODOS, desde window.DF_EVENTOS (avisos-eventos.js).
   - Marco de avisos por servicio (Signals, Analysis, Sale): por ahora dicen
     DONDE apareceran; se cablean luego leyendo el estado real (sin inventar).
   - Sin backend. "Visto" se guarda solo en el navegador (localStorage).
   - Classic script (no modulo). NO toca fetch/WebSocket: respeta el feed-shim.
   - Clases con prefijo .dfav- para no chocar con el CSS del sitio.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  if (window.__dfAvisos) return; window.__dfAvisos = true;

  var LS_VISTOS = 'df-avisos-vistos';     // ids de eventos ya vistos
  var LS_SIG_V  = 'df-avisos-sig-vistos'; // ids de señales ya vistas
  var LS_FEED_S = 'df-feed-signals';      // lo escribe signals.html (ya filtrado por pago)
  var LS_ANA_V  = 'df-avisos-ana-visto';  // ultimo aviso de Analysis visto
  var UMBRAL_ANA = 3 * 86400;             // avisar cuando queden 3 dias o menos de Analysis
  var ORO = '#E8B84B';

  /* ---- datos ---- */
  function eventos()      { return Array.isArray(window.DF_EVENTOS) ? window.DF_EVENTOS.slice() : []; }
  function vistos()       { try { return JSON.parse(localStorage.getItem(LS_VISTOS) || '[]'); } catch (_) { return []; } }
  function guardarVistos(a){ try { localStorage.setItem(LS_VISTOS, JSON.stringify(a)); } catch (_) {} }
  function noVistos()     { var v = vistos(); return eventos().filter(function (e) { return v.indexOf(e.id) < 0; }); }

  /* Idioma: lo manda el sistema global del lobby (idioma.js), INGLES por defecto. Renderizamos
     SIEMPRE en el idioma activo, asi el traductor global nunca retraduce la ventana (si pintaramos
     español con el lobby en ingles, idioma.js cambiaria "Eventos" por "Events"). El cuadradito
     unico cambia el idioma global, igual que el boton del lobby (volver a español recarga, como en
     toda la web). No inventamos idioma propio ni tocamos idioma.js. */
  var IDI = null;
  function cargarIdi() {
    if (IDI) return Promise.resolve(IDI);
    try { return import(new URL('assets/js/idioma.js?v=180', document.baseURI).href).then(function (m) { IDI = m; return m; }, function () { return null; }); }
    catch (_) { return Promise.resolve(null); }
  }
  function lang()          { try { return (IDI && IDI.idiomaActual && IDI.idiomaActual() === 'es') ? 'es' : 'en'; } catch (_) { return 'en'; } }
  function cambiarIdioma() { try { if (IDI && IDI.cambiarIdioma) IDI.cambiarIdioma(lang() === 'es' ? 'en' : 'es'); } catch (_) {} }

  var T = {
    es: { titulo:'Avisos', eventos:'Eventos', tus:'Tus avisos', cerrar:'Cerrar', idioma:'ES',
          sinEventos:'No hay novedades por ahora.',
          vacioSig:'Aqui apareceran tus alertas de Signals de los analistas que sigues.',
          vacioAna:'Aqui te avisaremos cuando tu plan de Analysis este por vencer.',
          vacioSale:'Aqui te avisaremos cuando termine el periodo de garantia de tu token.' },
    en: { titulo:'Notifications', eventos:'Events', tus:'Your alerts', cerrar:'Close', idioma:'EN',
          sinEventos:'No news right now.',
          vacioSig:'Your Signals alerts from the analysts you follow will appear here.',
          vacioAna:'We will let you know here when your Analysis plan is about to expire.',
          vacioSale:'We will let you know here when your token guarantee period ends.' }
  };

  var SERVICIOS = [
    { id:'signals',  nom:'Signals',  vacio:'vacioSig'  },
    { id:'analysis', nom:'Analysis', vacio:'vacioAna'  },
    { id:'sale',     nom:'Sale',     vacio:'vacioSale' }
  ];
  /* ---- feed de Signals (lo escribe signals.html, ya filtrado por lo que el usuario paga) ---- */
  function feedSignals() { try { var f = JSON.parse(localStorage.getItem(LS_FEED_S) || 'null'); return (f && Array.isArray(f.lista)) ? f.lista : []; } catch (_) { return []; } }
  function sigVistos()   { try { return JSON.parse(localStorage.getItem(LS_SIG_V) || '[]'); } catch (_) { return []; } }
  function sigNoVistos() { var v = sigVistos(); return feedSignals().filter(function (s) { return v.indexOf(s.id) < 0; }); }
  function marcarSigVistos() { try { localStorage.setItem(LS_SIG_V, JSON.stringify(feedSignals().map(function (s) { return s.id; }))); } catch (_) {} }

  function fechaCorta(ms) { try { return new Date(ms).toISOString().slice(0, 10); } catch (_) { return ''; } }

  /* ---- Analysis: vencimiento de la suscripcion (on-chain, reutiliza la funcion probada del
     modulo; a prueba de fallos: cualquier error -> 0 -> sin aviso, el lobby nunca se rompe) ---- */
  var anaSeg = null; // null = sin leer; number = segundos restantes
  async function leerSegAnalysis() {
    try {
      if (!window.ethereum) return 0; // sin wallet no hay nada que leer
      var base = document.baseURI;
      var mods = await Promise.all([
        import(new URL('assets/js/wallet.js?v=130', base).href),            // misma version que el lobby (singleton)
        import(new URL('assets/js/vendor/ethers-6.13.4.min.js?v=129', base).href),
        import(new URL('modules/analysis/analisis-pro.js', base).href)
      ]);
      var wallet = mods[0], ethers = mods[1], ana = mods[2];
      var cta = wallet.cuentaActual && wallet.cuentaActual();
      if (!cta) return 0;
      return await ana.segundosAnalisis(wallet, ethers);
    } catch (_) { return 0; }
  }
  function anaNotif() {
    if (typeof anaSeg !== 'number' || anaSeg <= 0 || anaSeg > UMBRAL_ANA) return null;
    var dias = Math.max(1, Math.ceil(anaSeg / 86400));
    return { id: 'ana-exp-' + dias, dias: dias };
  }
  function anaVisto()      { try { return localStorage.getItem(LS_ANA_V) || ''; } catch (_) { return ''; } }
  function anaNoVisto()    { var n = anaNotif(); return !!(n && n.id !== anaVisto()); }
  function marcarAnaVisto(){ var n = anaNotif(); if (n) { try { localStorage.setItem(LS_ANA_V, n.id); } catch (_) {} } }
  function refrescarAnalysis() { leerSegAnalysis().then(function (seg) { anaSeg = seg; if (back) pintar(); refrescarDot(); }); }

  /* Avisos reales por servicio. Signals y Analysis cableados; Sale espera metodo on-chain. */
  function avisosDe(id) {
    if (id === 'signals') {
      var L = lang();
      return feedSignals().slice(0, 12).map(function (s) {
        var dir = (s.lado === 'Long') ? 'LONG' : 'SHORT';
        var t = (s.an || '') + '  ·  ' + (s.a || '') + '  ' + dir;
        var b = (L === 'es' ? 'Señal de ' : 'Signal from ') + (s.an || '') + (L === 'es' ? ' en ' : ' on ') + (s.a || '') + ' (' + dir + ').';
        return { id: s.id, t: t, b: b, fecha: fechaCorta(s.t) };
      });
    }
    if (id === 'analysis') {
      var n = anaNotif(); if (!n) return [];
      var es = lang() === 'es';
      var tx = es ? 'Tu plan de Analysis vence pronto' : 'Your Analysis plan expires soon';
      var dd = es ? (n.dias === 1 ? '1 día' : n.dias + ' días') : (n.dias === 1 ? '1 day' : n.dias + ' days');
      var bx = es ? ('Te quedan ' + dd + ' de Analysis. Renueva para no perder el acceso.')
                  : (dd + ' of Analysis left. Renew to keep your access.');
      return [{ id: n.id, t: tx, b: bx, fecha: fechaCorta(Date.now()) }];
    }
    return [];
  }

  /* ---- estilos ---- */
  var CSS = ''
    + '.dfav-bell{position:relative;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;margin-right:4px;border:1px solid ' + ORO + ';border-radius:9px;background:rgba(232,184,75,.08);color:' + ORO + ';cursor:pointer;flex:0 0 auto;transition:background .15s,transform .12s}'
    + '.dfav-bell:hover{background:rgba(232,184,75,.16)}'
    + '.dfav-bell:active{transform:scale(.94)}'
    + '.dfav-bell svg{width:18px;height:18px}'
    + '.dfav-dot{position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;background:#ff3b3b;border:2px solid #0b0e12;box-shadow:0 0 0 0 rgba(255,59,59,.6);display:none}'
    + '.dfav-bell.on .dfav-dot{display:block;animation:dfav-pulse 1.5s infinite}'
    + '@keyframes dfav-pulse{0%{box-shadow:0 0 0 0 rgba(255,59,59,.6)}70%{box-shadow:0 0 0 7px rgba(255,59,59,0)}100%{box-shadow:0 0 0 0 rgba(255,59,59,0)}}'
    + '.dfav-back{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,6,10,.72);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);opacity:0;transition:opacity .2s ease}'
    + '.dfav-back.on{opacity:1}'
    + '.dfav-panel{position:relative;width:min(94vw,960px);aspect-ratio:16/9;max-height:88vh;border-radius:18px;padding:1.6px;background:linear-gradient(155deg,rgba(232,184,75,.65),rgba(232,184,75,.12) 32%,rgba(0,0,0,.5) 66%,rgba(232,184,75,.4));box-shadow:0 30px 70px rgba(0,0,0,.72);transform:scale(.95) translateY(8px);opacity:0;transition:transform .22s cubic-bezier(.22,.85,.3,1),opacity .22s ease}'
    + '.dfav-back.on .dfav-panel{transform:none;opacity:1}'
    + '.dfav-in{position:relative;height:100%;display:flex;flex-direction:column;border-radius:16.5px;background:linear-gradient(180deg,rgba(14,17,22,.99),rgba(6,8,11,.995));overflow:hidden}'
    + '.dfav-hd{display:flex;align-items:center;gap:12px;padding:16px 18px;border-bottom:1px solid rgba(232,184,75,.18);flex:0 0 auto}'
    + '.dfav-hd h2{margin:0;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:700;font-size:17px;letter-spacing:.3px;color:' + ORO + ';text-shadow:0 1px 4px rgba(0,0,0,.9)}'
    + '.dfav-hd .dfav-sp{flex:1 1 auto}'
    + '.dfav-lang{width:34px;height:34px;border-radius:9px;border:1px solid #3a4250;background:#12161c;color:' + ORO + ';font:800 12px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.04em;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}'
    + '.dfav-lang:hover{border-color:#C9A84B;background:#1b1407;color:#ffd978}'
    + '.dfav-x{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:0;border-radius:8px;background:rgba(255,255,255,.06);color:#cfd6df;cursor:pointer;font-size:18px;line-height:1}'
    + '.dfav-x:hover{background:rgba(255,255,255,.12);color:#fff}'
    + '.dfav-body{flex:1 1 auto;overflow-y:auto;padding:16px 18px 20px}'
    + '.dfav-lbl{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:' + ORO + ';opacity:.9;margin:4px 0 10px}'
    + '.dfav-lbl .dfav-n{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;margin-left:7px;border-radius:8px;background:rgba(232,184,75,.18);font-size:10px}'
    + '.dfav-ev{position:relative;border:1px solid rgba(232,184,75,.16);border-radius:12px;background:rgba(255,255,255,.025);padding:12px 14px;margin:0 0 10px}'
    + '.dfav-ev.nuevo{border-color:rgba(232,184,75,.5)}'
    + '.dfav-ev .m{display:flex;align-items:center;gap:8px;margin-bottom:5px}'
    + '.dfav-ev .cat{font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:#05070b;background:' + ORO + ';border-radius:5px;padding:2px 6px;font-weight:700}'
    + '.dfav-ev .fe{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:#8b94a1}'
    + '.dfav-ev h3{margin:0 0 3px;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-weight:700;font-size:14.5px;color:#eef2f7}'
    + '.dfav-ev p{margin:0;font-family:Inter,system-ui,sans-serif;font-size:13px;line-height:1.5;color:#c3ccd7}'
    + '.dfav-sep{height:1px;background:rgba(232,184,75,.14);margin:16px 0}'
    + '.dfav-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}'
    + '.dfav-chip{position:relative;display:inline-flex;align-items:center;gap:7px;border:1px solid rgba(232,184,75,.3);border-radius:10px;background:rgba(255,255,255,.03);color:#cfd6df;padding:8px 14px;cursor:pointer;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:600;font-size:12.5px;letter-spacing:.2px;transition:background .15s,color .15s,border-color .15s}'
    + '.dfav-chip:hover{background:rgba(232,184,75,.1)}'
    + '.dfav-chip.sel{background:rgba(232,184,75,.16);border-color:' + ORO + ';color:' + ORO + '}'
    + '.dfav-chip .cdot{width:7px;height:7px;border-radius:50%;background:#ff3b3b;display:none}'
    + '.dfav-chip.hay .cdot{display:inline-block}'
    + '.dfav-pane{border:1px solid rgba(232,184,75,.16);border-radius:12px;background:rgba(255,255,255,.02);padding:16px}'
    + '.dfav-vacio{display:flex;align-items:center;gap:11px;color:#9aa4b2;font-family:Inter,system-ui,sans-serif;font-size:13px;line-height:1.5}'
    + '.dfav-vacio svg{flex:0 0 auto;width:22px;height:22px;color:' + ORO + ';opacity:.7}'
    + '@media (max-width:620px){.dfav-panel{width:96vw;aspect-ratio:auto;height:86vh}}'
    + '@media (prefers-reduced-motion:reduce){.dfav-back,.dfav-panel,.dfav-bell:active{transition:none}.dfav-bell.on .dfav-dot{animation:none}}';

  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  /* ---- campanita ---- */
  var BELL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
  var bell = document.createElement('button');
  bell.className = 'dfav-bell'; bell.type = 'button';
  bell.setAttribute('aria-label', 'Avisos');
  bell.innerHTML = BELL_SVG + '<span class="dfav-dot"></span>';

  function colocarBell() {
    var cont = document.querySelector('.pt-hdr__a');
    if (!cont) return false;
    cont.insertBefore(bell, cont.firstChild);
    return true;
  }
  if (!colocarBell()) {
    var ti = setInterval(function () { if (colocarBell()) clearInterval(ti); }, 300);
    setTimeout(function () { clearInterval(ti); }, 6000);
  }

  function refrescarDot() {
    var hay = noVistos().length > 0 || sigNoVistos().length > 0 || anaNoVisto();
    bell.classList.toggle('on', hay);
  }
  refrescarDot();
  cargarIdi(); // tener listo el idioma global del lobby para pintar en el idioma correcto
  // lectura inicial del vencimiento de Analysis (on-chain) para que el punto pueda encenderse
  // sin abrir el centro; si no hay wallet o falla, devuelve 0 y no pasa nada.
  setTimeout(refrescarAnalysis, 2500);

  /* ---- ventana ---- */
  var back = null, selServicio = null;

  function pintar() {
    var L = lang(), t = T[L];
    var evs = eventos();
    var nuevos = noVistos().map(function (e) { return e.id; });

    var html = ''
      + '<div class="dfav-panel" role="dialog" aria-modal="true" aria-label="' + t.titulo + '"><div class="dfav-in">'
      + '<div class="dfav-hd">'
      +   '<h2>' + t.titulo + '</h2><span class="dfav-sp"></span>'
      +   '<button class="dfav-lang" type="button" title="' + (L === 'es' ? 'Read in English' : 'Leer en español') + '">' + (L === 'es' ? 'EN' : 'ES') + '</button>'
      +   '<button class="dfav-x" type="button" aria-label="' + t.cerrar + '">&times;</button>'
      + '</div>'
      + '<div class="dfav-body">';

    // Eventos (perpetuo)
    html += '<div class="dfav-lbl">' + t.eventos + (evs.length ? '<span class="dfav-n">' + evs.length + '</span>' : '') + '</div>';
    if (!evs.length) {
      html += '<div class="dfav-vacio">' + icoInfo() + '<span>' + t.sinEventos + '</span></div>';
    } else {
      evs.forEach(function (e) {
        var c = (e[L] || e.es || e.en || {});
        var nuevo = nuevos.indexOf(e.id) >= 0;
        html += '<div class="dfav-ev' + (nuevo ? ' nuevo' : '') + '">'
          + '<div class="m">' + (e.cat ? '<span class="cat">' + esc(e.cat) + '</span>' : '') + '<span class="fe">' + esc(e.fecha || '') + '</span></div>'
          + '<h3>' + esc(c.t || '') + '</h3><p>' + esc(c.b || '') + '</p></div>';
      });
    }

    // Avisos por servicio
    html += '<div class="dfav-sep"></div><div class="dfav-lbl">' + t.tus + '</div><div class="dfav-chips">';
    SERVICIOS.forEach(function (s) {
      var hay = (s.id === 'signals') ? (sigNoVistos().length > 0) : (s.id === 'analysis') ? anaNoVisto() : (avisosDe(s.id).length > 0);
      html += '<button class="dfav-chip' + (hay ? ' hay' : '') + (selServicio === s.id ? ' sel' : '') + '" type="button" data-s="' + s.id + '">'
        + esc(s.nom) + '<span class="cdot"></span></button>';
    });
    html += '</div><div class="dfav-pane" id="dfav-pane"></div>';

    html += '</div></div>';
    back.innerHTML = html;

    // pane del servicio seleccionado
    pintarPane();

    // eventos de UI
    back.querySelector('.dfav-x').onclick = cerrar;
    back.querySelector('.dfav-lang').onclick = function () { cambiarIdioma(); pintar(); };
    back.querySelectorAll('.dfav-chip').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-s');
        selServicio = (selServicio === id) ? null : id;
        if (selServicio === 'signals') marcarSigVistos();
        if (selServicio === 'analysis') marcarAnaVisto();
        pintar(); refrescarDot();
      };
    });
  }

  function pintarPane() {
    var pane = back && back.querySelector('#dfav-pane'); if (!pane) return;
    var L = lang(), t = T[L];
    if (!selServicio) {
      var s0 = SERVICIOS[0];
      pane.innerHTML = '<div class="dfav-vacio">' + icoInfo() + '<span>' + t[s0.vacio] + '</span></div>';
      return;
    }
    var s = SERVICIOS.filter(function (x) { return x.id === selServicio; })[0] || SERVICIOS[0];
    var lista = avisosDe(s.id);
    if (!lista.length) {
      pane.innerHTML = '<div class="dfav-vacio">' + icoInfo() + '<span>' + t[s.vacio] + '</span></div>';
      return;
    }
    pane.innerHTML = lista.map(function (a) {
      return '<div class="dfav-ev"><div class="m"><span class="fe">' + esc(a.fecha || '') + '</span></div>'
        + '<h3>' + esc(a.t || '') + '</h3><p>' + esc(a.b || '') + '</p></div>';
    }).join('');
  }

  function abrir() {
    if (back) return;
    // servicio con avisos se auto-despliega
    selServicio = null;
    for (var i = 0; i < SERVICIOS.length; i++) {
      var sid = SERVICIOS[i].id;
      var nuevo = (sid === 'signals') ? sigNoVistos().length : (sid === 'analysis') ? (anaNoVisto() ? 1 : 0) : avisosDe(sid).length;
      if (nuevo) { selServicio = sid; break; }
    }
    back = document.createElement('div'); back.className = 'dfav-back';
    document.body.appendChild(back);
    pintar();
    cargarIdi().then(function () { if (back) pintar(); }); // repinta en el idioma global si llego tarde
    back.onclick = function (e) { if (e.target === back) cerrar(); };
    void back.offsetWidth; back.classList.add('on');
    document.addEventListener('keydown', escCerrar);
    // marcar eventos y señales como vistos (como al abrir cualquier bandeja)
    var ids = eventos().map(function (e) { return e.id; });
    guardarVistos(ids); marcarSigVistos();
    refrescarAnalysis(); // lee el vencimiento on-chain; su aviso se marca visto al abrir su chip
    setTimeout(refrescarDot, 60);
  }
  function cerrar() {
    if (!back) return;
    var b = back; back = null;
    b.classList.remove('on');
    document.removeEventListener('keydown', escCerrar);
    setTimeout(function () { if (b && b.parentNode) b.parentNode.removeChild(b); }, 220);
  }
  function escCerrar(e) { if (e.key === 'Escape') cerrar(); }

  bell.onclick = function () { back ? cerrar() : abrir(); };

  /* ---- util ---- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }
  function icoInfo() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.6" r="0.9" fill="currentColor" stroke="none"/></svg>'; }

  // por si el usuario cambia el idioma global del sitio
  window.addEventListener('storage', function (e) {
    if (e.key === LS_FEED_S) { refrescarDot(); if (back) pintar(); }
  });
})();
