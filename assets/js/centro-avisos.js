/* ══════════════════════════════════════════════════════════════════════════
   Centro de avisos de DecFreedom  (campanita del lobby)
   ---------------------------------------------------------------------------
   - Novedades para TODOS en una columna vertical a la izquierda (window.DF_EVENTOS,
     avisos-eventos.js). A la derecha, los servicios en una fila horizontal arriba
     y, al tocar uno, su detalle en una ventana vertical.
   - Signals: alertas que el usuario YA puede ver (feed escrito por signals.html).
   - Analysis: vencimiento de la suscripcion leido on-chain (a prueba de fallos).
   - Idioma: df-disc-lang (como los disclaimers), INGLES por defecto, un solo
     cuadradito. El panel lleva data-no-i18n para que el traductor global del lobby
     (idioma.js) no lo retraduzca, asi cambiar idioma NO recarga ni cierra la ventana.
   - Boton "como funciona" con el MISMO tutorial de Analisis (tutor.js, descartable).
   - Sin backend. "Visto" en localStorage. Classic script. No toca fetch/WebSocket.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  if (window.__dfAvisos) return; window.__dfAvisos = true;

  var LS_VISTOS = 'df-avisos-vistos';     // ids de eventos ya vistos
  var LS_SIG_V  = 'df-avisos-sig-vistos'; // ids de señales ya vistas
  var LS_SIG_DESC = 'df-avisos-sig-descartados'; // ids descartados con "Limpiar" (persiste; una señal NUEVA del analista reaparece)
  var LS_FEED_S = 'df-feed-signals';      // lo escribe signals.html (ya filtrado por pago)
  var LS_ANA_V  = 'df-avisos-ana-visto';  // ultimo aviso de Analysis visto
  var LS_LANG   = 'df-disc-lang';         // idioma compartido con los disclaimers
  var UMBRAL_ANA = 3 * 86400;             // avisar cuando queden 3 dias o menos de Analysis
  var ORO = '#E8B84B';

  /* ---- datos ---- */
  function eventos()      { return Array.isArray(window.DF_EVENTOS) ? window.DF_EVENTOS.slice() : []; }
  function vistos()       { try { return JSON.parse(localStorage.getItem(LS_VISTOS) || '[]'); } catch (_) { return []; } }
  function guardarVistos(a){ try { localStorage.setItem(LS_VISTOS, JSON.stringify(a)); } catch (_) {} }
  function noVistos()     { var v = vistos(); return eventos().filter(function (e) { return v.indexOf(e.id) < 0; }); }

  /* Idioma propio (df-disc-lang), ingles por defecto. El panel lleva data-no-i18n: idioma.js lo
     salta, asi este cuadradito manda y cambiar idioma solo repinta (nunca recarga ni cierra). */
  function lang()    { try { var l = localStorage.getItem(LS_LANG); if (l === 'es' || l === 'en') return l; } catch (_) {} return 'en'; }
  function setLang(l){ try { localStorage.setItem(LS_LANG, l); } catch (_) {} }

  var T = {
    es: { titulo:'Avisos', eventos:'Novedades', tus:'Tus avisos', cerrar:'Cerrar', pick:'Toca un servicio para ver sus avisos',
          sinEventos:'No hay novedades por ahora.',
          vacioSig:'Aqui apareceran tus alertas de Signals de los analistas que sigues.',
          vacioAna:'Aqui te avisaremos cuando tu plan de Analysis este por vencer.',
          vacioShield:'Aqui te avisaremos de amenazas detectadas en tu wallet (Shield).' },
    en: { titulo:'Notifications', eventos:'News', tus:'Your alerts', cerrar:'Close', pick:'Tap a service to see its alerts',
          sinEventos:'No news right now.',
          vacioSig:'Your Signals alerts from the analysts you follow will appear here.',
          vacioAna:'We will let you know here when your Analysis plan is about to expire.',
          vacioShield:'We will alert you here about threats detected in your wallet (Shield).' }
  };
  // Categorias de eventos, bilingues (lo que escribas en avisos-eventos.js se traduce aqui)
  var CAT = { novedad:{es:'Novedad',en:'News'}, mercado:{es:'Mercado',en:'Market'}, mantenimiento:{es:'Mantenimiento',en:'Maintenance'}, aviso:{es:'Aviso',en:'Notice'} };
  function catTxt(c, L) { if (!c) return ''; var k = String(c).toLowerCase(); return (CAT[k] && CAT[k][L]) || c; }

  var SERVICIOS = [
    { id:'signals',  nom:'Signals',  vacio:'vacioSig'    },
    { id:'analysis', nom:'Analysis', vacio:'vacioAna'    },
    { id:'shield',   nom:'Shield',   vacio:'vacioShield' }
  ];

  /* ---- feed de Signals (lo escribe signals.html, ya filtrado por lo que el usuario paga) ----
     UNA sola señal por analista: la mas reciente. Una señal de ayer se anula cuando llega la de hoy,
     asi el feed no crece al infinito (maximo: una por analista). */
  function feedSignalsRaw() {
    try {
      var f = JSON.parse(localStorage.getItem(LS_FEED_S) || 'null');
      var lista = (f && Array.isArray(f.lista)) ? f.lista : [];
      var porAn = {};
      lista.forEach(function (s) { var k = s.an || s.id; if (!porAn[k] || (s.t || 0) > (porAn[k].t || 0)) porAn[k] = s; });
      return Object.keys(porAn).map(function (k) { return porAn[k]; }).sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
    } catch (_) { return []; }
  }
  function sigDescartados() { try { return JSON.parse(localStorage.getItem(LS_SIG_DESC) || '[]'); } catch (_) { return []; } }
  /* Feed visible = una por analista MENOS las descartadas con "Limpiar". Una señal nueva (otro id) reaparece sola. */
  function feedSignals() { var d = sigDescartados(); return feedSignalsRaw().filter(function (s) { return d.indexOf(s.id) < 0; }); }
  /* "Limpiar": descarta exactamente las señales que se ven ahora. Reescribe la lista (no crece: maximo una por analista). */
  function limpiarSignals() { try { localStorage.setItem(LS_SIG_DESC, JSON.stringify(feedSignalsRaw().map(function (s) { return s.id; }))); } catch (_) {} }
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
  function hayNuevo(id) { return id === 'signals' ? sigNoVistos().length > 0 : id === 'analysis' ? anaNoVisto() : avisosDe(id).length > 0; }

  /* ---- estilos ---- */
  var CSS = ''
    // campanita: cuadradito identico al boton de perfil (36x36, radio 9, borde --line2).
    // Va con #pt para ganar al "#pt button{border:0}" del lobby (si no, saldria sin caja).
    + '#pt .dfav-bell{position:relative;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;margin-right:6px;border:1px solid #29313b;border-radius:9px;background:none;color:#cfd6df;cursor:pointer;flex:0 0 auto;transition:background .15s,border-color .15s,transform .12s}'
    + '#pt .dfav-bell:hover{background:rgba(232,184,75,.08);border-color:#C9A84B;color:' + ORO + '}'
    + '#pt .dfav-bell:active{transform:scale(.94)}'
    + '#pt .dfav-bell svg{width:18px;height:18px}'
    + '#pt .dfav-dot{position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;background:#ff3b3b;border:2px solid #0b0e12;box-shadow:0 0 0 0 rgba(255,59,59,.6);display:none}'
    + '#pt .dfav-bell.on .dfav-dot{display:block;animation:dfav-pulse 1.5s infinite}'
    + '@keyframes dfav-pulse{0%{box-shadow:0 0 0 0 rgba(255,59,59,.6)}70%{box-shadow:0 0 0 7px rgba(255,59,59,0)}100%{box-shadow:0 0 0 0 rgba(255,59,59,0)}}'
    // backdrop en z 99000 para que el tutorial (z 100000) salga por encima
    + '.dfav-back{position:fixed;inset:0;z-index:99000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,6,10,.74);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);opacity:0;transition:opacity .2s ease}'
    + '.dfav-back.on{opacity:1}'
    + '.dfav-panel{position:relative;width:min(94vw,980px);aspect-ratio:16/9;max-height:88vh;border-radius:18px;padding:1.6px;background:linear-gradient(155deg,rgba(232,184,75,.65),rgba(232,184,75,.12) 32%,rgba(0,0,0,.5) 66%,rgba(232,184,75,.4));box-shadow:0 30px 80px rgba(0,0,0,.75);transform:scale(.95) translateY(8px);opacity:0;transition:transform .22s cubic-bezier(.22,.85,.3,1),opacity .22s ease}'
    + '.dfav-back.on .dfav-panel{transform:none;opacity:1}'
    + '.dfav-in{position:relative;height:100%;display:flex;flex-direction:column;border-radius:16.5px;background:linear-gradient(180deg,rgba(16,20,26,.99),rgba(7,9,13,.995));overflow:hidden;box-shadow:inset 0 1px 0 rgba(247,219,141,.1)}'
    + '.dfav-hd{display:flex;align-items:center;gap:9px;padding:15px 16px;border-bottom:1px solid rgba(232,184,75,.18);flex:0 0 auto}'
    + '.dfav-hd h2{margin:0;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:700;font-size:16.5px;letter-spacing:.3px;color:' + ORO + ';text-shadow:0 1px 4px rgba(0,0,0,.9)}'
    + '.dfav-hd .dfav-sp{flex:1 1 auto}'
    // tres botones del header IGUALES (34x34): como funciona, idioma, cerrar
    + '.dfav-btn{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;cursor:pointer;flex:0 0 auto;box-shadow:0 4px 14px rgba(0,0,0,.35)}'
    + '.dfav-hb{border:1px solid rgba(255,255,255,.14);background:none;color:#9aa4b2}'
    + '.dfav-hb:hover{border-color:#C9A84B;color:' + ORO + '}'
    + '.dfav-hb svg{width:18px;height:18px}'
    + '.dfav-lang{border:1px solid #3a4250;background:#12161c;color:' + ORO + ';font:800 12px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.04em}'
    + '.dfav-lang:hover{border-color:#C9A84B;background:#1b1407;color:#ffd978}'
    + '.dfav-x{border:1px solid #3a424c;background:rgba(255,255,255,.06);color:#b7bdc6;font-size:17px;line-height:1}'
    + '.dfav-x:hover{background:rgba(255,255,255,.12);color:#fff}'
    // cuerpo: dos columnas. Izquierda = Novedades (vertical). Derecha = servicios (fila) + detalle (vertical)
    + '.dfav-body{flex:1 1 auto;display:flex;min-height:0}'
    + '.dfav-nov{width:38%;max-width:330px;min-width:220px;flex:0 0 auto;padding:14px 14px 16px;border-right:1px solid rgba(232,184,75,.14);overflow-y:auto;background:rgba(0,0,0,.18)}'
    + '.dfav-right{flex:1 1 auto;display:flex;flex-direction:column;min-width:0;padding:14px 16px 16px;overflow:hidden}'
    + '.dfav-lbl{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:' + ORO + ';opacity:.9;margin:2px 0 11px}'
    + '.dfav-lbl .dfav-n{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;margin-left:7px;border-radius:8px;background:rgba(232,184,75,.18);font-size:10px}'
    // tarjeta con bisel (sombra 3D): resalte arriba + sombra abajo
    + '.dfav-ev{position:relative;border:1px solid rgba(232,184,75,.16);border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));padding:12px 14px;margin:0 0 10px;box-shadow:0 8px 20px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07)}'
    + '.dfav-ev.nuevo{border-color:rgba(232,184,75,.5);box-shadow:0 8px 22px rgba(0,0,0,.5),inset 0 1px 0 rgba(247,219,141,.18),0 0 0 1px rgba(232,184,75,.12)}'
    + '.dfav-ev .m{display:flex;align-items:center;gap:8px;margin-bottom:5px}'
    + '.dfav-ev .cat{font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:#05070b;background:' + ORO + ';border-radius:5px;padding:2px 6px;font-weight:700;box-shadow:0 2px 6px rgba(232,184,75,.35)}'
    + '.dfav-ev .fe{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:#8b94a1}'
    + '.dfav-ev h3{margin:0 0 3px;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-weight:700;font-size:14px;color:#eef2f7;text-shadow:0 1px 3px rgba(0,0,0,.7)}'
    + '.dfav-ev p{margin:0;font-family:Inter,system-ui,sans-serif;font-size:12.5px;line-height:1.5;color:#c3ccd7}'
    + '.dfav-barra{display:flex;justify-content:flex-end;margin:0 0 10px}'
    + '.dfav-limpiar{height:30px;padding:0 14px;border-radius:9px;border:1px solid rgba(232,184,75,.32);background:rgba(232,184,75,.08);color:' + ORO + ';font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-weight:700;font-size:12.5px;cursor:pointer;transition:background .15s}'
    + '.dfav-limpiar:hover{background:rgba(232,184,75,.16)}'
    // fila de servicios (rectangulos redondeados con bisel)
    + '.dfav-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;flex:0 0 auto}'
    + '.dfav-chip{position:relative;display:inline-flex;align-items:center;gap:7px;border:1px solid rgba(232,184,75,.3);border-radius:10px;background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015));color:#cfd6df;padding:8px 14px;cursor:pointer;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:600;font-size:12.5px;letter-spacing:.2px;box-shadow:0 5px 14px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.07);transition:background .15s,color .15s,border-color .15s,transform .1s}'
    + '.dfav-chip:hover{background:rgba(232,184,75,.12);transform:translateY(-1px)}'
    + '.dfav-chip.sel{background:rgba(232,184,75,.18);border-color:' + ORO + ';color:' + ORO + '}'
    + '.dfav-cn{display:inline-flex;align-items:center;justify-content:center;min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:rgba(232,184,75,.22);color:' + ORO + ';font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:10.5px;font-weight:700}'
    + '.dfav-cn.nuevo{background:#ff3b3b;color:#fff;box-shadow:0 0 7px rgba(255,59,59,.7)}'
    // ventana vertical de detalle del servicio
    + '.dfav-det{flex:1 1 auto;border:1px solid rgba(232,184,75,.16);border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(0,0,0,.12));padding:14px;overflow-y:auto;box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 10px 26px rgba(0,0,0,.4)}'
    + '.dfav-vacio{display:flex;align-items:flex-start;gap:11px;color:#9aa4b2;font-family:Inter,system-ui,sans-serif;font-size:13px;line-height:1.5}'
    + '.dfav-vacio svg{flex:0 0 auto;width:22px;height:22px;color:' + ORO + ';opacity:.7}'
    + '@media (max-width:640px){.dfav-panel{width:96vw;aspect-ratio:auto;height:88vh}.dfav-body{flex-direction:column}.dfav-nov{width:auto;max-width:none;border-right:0;border-bottom:1px solid rgba(232,184,75,.14);max-height:40%}}'
    + '@media (prefers-reduced-motion:reduce){.dfav-back,.dfav-panel,.dfav-chip,#pt .dfav-bell{transition:none}#pt .dfav-bell.on .dfav-dot{animation:none}}';

  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  /* ---- campanita ---- */
  var BELL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
  var HELP_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>';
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
  setTimeout(refrescarAnalysis, 2500); // lectura inicial del vencimiento, para encender el punto sin abrir

  /* ---- "como funciona": panel de explicacion (mismo sistema de Analisis: tutor.js, descartable).
     Usamos mostrarLeyenda (panel centrado) y no guiar (el tour con foco se comprime sobre el modal). ---- */
  function abrirTutorial() {
    try {
      import(new URL('assets/js/tutor/tutor.js?v=3', document.baseURI).href).then(function (m) {
        if (!m || !m.mostrarLeyenda) return;
        m.mostrarLeyenda({
          id: 'avisos', idioma: lang(),
          titulo: { en: 'How notifications work', es: 'Cómo funcionan los avisos' },
          filas: [
            { color: '#ff3b3b', en: 'A red dot on the bell means something new: a signal from an analyst you follow, or a plan about to expire.',
                                 es: 'Un punto rojo en la campanita significa algo nuevo: una señal de un analista que sigues, o un plan por vencer.' },
            { color: '#E8B84B', en: 'News (left column): platform announcements for everyone.',
                                 es: 'Novedades (columna izquierda): anuncios de la plataforma para todos.' },
            { color: '#2ebd85', en: 'Your alerts: tap a service (Signals, Analysis, Shield) to see its details. The number shows how many you have; only the latest per analyst is kept.',
                                 es: 'Tus avisos: toca un servicio (Signals, Analysis, Shield) para ver su detalle. El número indica cuántos tienes; solo se guarda la última por analista.' }
          ]
        });
      }, function () {});
    } catch (_) {}
  }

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
      +   '<button class="dfav-btn dfav-hb" type="button" title="How it works" aria-label="How it works">' + HELP_SVG + '</button>'
      +   '<button class="dfav-btn dfav-lang" type="button" title="' + (L === 'es' ? 'Read in English' : 'Leer en español') + '">' + (L === 'es' ? 'EN' : 'ES') + '</button>'
      +   '<button class="dfav-btn dfav-x" type="button" aria-label="' + t.cerrar + '">&times;</button>'
      + '</div>'
      + '<div class="dfav-body">';

    // Columna izquierda: Novedades (vertical)
    html += '<div class="dfav-nov"><div class="dfav-lbl">' + t.eventos + (evs.length ? '<span class="dfav-n">' + evs.length + '</span>' : '') + '</div>';
    if (!evs.length) {
      html += '<div class="dfav-vacio">' + icoInfo() + '<span>' + t.sinEventos + '</span></div>';
    } else {
      evs.forEach(function (e) {
        var c = (e[L] || e.es || e.en || {});
        var nuevo = nuevos.indexOf(e.id) >= 0;
        html += '<div class="dfav-ev' + (nuevo ? ' nuevo' : '') + '">'
          + '<div class="m">' + (e.cat ? '<span class="cat">' + esc(catTxt(e.cat, L)) + '</span>' : '') + '<span class="fe">' + esc(e.fecha || '') + '</span></div>'
          + '<h3>' + esc(c.t || '') + '</h3><p>' + esc(c.b || '') + '</p></div>';
      });
    }
    html += '</div>';

    // Columna derecha: servicios (fila horizontal arriba) + detalle (vertical)
    html += '<div class="dfav-right"><div class="dfav-lbl">' + t.tus + '</div><div class="dfav-chips">';
    SERVICIOS.forEach(function (s) {
      var n = avisosDe(s.id).length;          // cuantos avisos hay (se ve sin tener que tocar)
      var nuevo = hayNuevo(s.id);             // hay alguno sin ver -> contador en rojo
      html += '<button class="dfav-chip' + (selServicio === s.id ? ' sel' : '') + '" type="button" data-s="' + s.id + '">'
        + esc(s.nom) + (n ? '<span class="dfav-cn' + (nuevo ? ' nuevo' : '') + '">' + n + '</span>' : '') + '</button>';
    });
    html += '</div><div class="dfav-det" id="dfav-det"></div></div>';

    html += '</div></div></div>';
    back.innerHTML = html;

    pintarDetalle();

    // eventos de UI
    back.querySelector('.dfav-x').onclick = cerrar;
    back.querySelector('.dfav-hb').onclick = abrirTutorial;
    back.querySelector('.dfav-lang').onclick = function () { setLang(L === 'es' ? 'en' : 'es'); pintar(); };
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

  function pintarDetalle() {
    var det = back && back.querySelector('#dfav-det'); if (!det) return;
    var L = lang(), t = T[L];
    if (!selServicio) {
      det.innerHTML = '<div class="dfav-vacio">' + icoInfo() + '<span>' + t.pick + '</span></div>';
      return;
    }
    var s = SERVICIOS.filter(function (x) { return x.id === selServicio; })[0] || SERVICIOS[0];
    var lista = avisosDe(s.id);
    if (!lista.length) {
      det.innerHTML = '<div class="dfav-vacio">' + icoInfo() + '<span>' + t[s.vacio] + '</span></div>';
      return;
    }
    var limpiar = (s.id === 'signals')
      ? '<div class="dfav-barra"><button type="button" class="dfav-limpiar" data-no-i18n>' + (L === 'es' ? 'Limpiar' : 'Clear') + '</button></div>'
      : '';
    det.innerHTML = limpiar + lista.map(function (a) {
      return '<div class="dfav-ev"><div class="m"><span class="fe">' + esc(a.fecha || '') + '</span></div>'
        + '<h3>' + esc(a.t || '') + '</h3><p>' + esc(a.b || '') + '</p></div>';
    }).join('');
    if (s.id === 'signals') { var bl = det.querySelector('.dfav-limpiar'); if (bl) bl.onclick = function () { limpiarSignals(); marcarSigVistos(); pintar(); refrescarDot(); }; }
  }

  function abrir() {
    if (back) return;
    // al abrir, se despliega solo el primer servicio CON avisos (asi nunca sale vacio)
    selServicio = null;
    for (var i = 0; i < SERVICIOS.length; i++) { if (avisosDe(SERVICIOS[i].id).length) { selServicio = SERVICIOS[i].id; break; } }
    back = document.createElement('div'); back.className = 'dfav-back';
    back.setAttribute('data-no-i18n', ''); // el traductor global del lobby no toca esta ventana
    document.body.appendChild(back);
    pintar();
    back.onclick = function (e) { if (e.target === back) cerrar(); };
    void back.offsetWidth; back.classList.add('on');
    document.addEventListener('keydown', escCerrar);
    // marcar eventos y señales como vistos al abrir la bandeja
    guardarVistos(eventos().map(function (e) { return e.id; })); marcarSigVistos();
    refrescarAnalysis(); // relee el vencimiento on-chain; su aviso se marca visto al abrir su chip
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

  window.addEventListener('storage', function (e) {
    if (e.key === LS_LANG && back) pintar();
    if (e.key === LS_FEED_S) { refrescarDot(); if (back) pintar(); }
  });
})();
