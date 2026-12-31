/* ══════════════════════════════════════════════════════════════════════════
   Acuerdo por servicio (gate "Estoy de acuerdo con todo lo estipulado")
   ---------------------------------------------------------------------------
   Modal BLOQUEANTE y reutilizable: no se cierra tocando fuera ni con Escape;
   solo con el boton de aceptar (o "Volver", que no deja usar el servicio).
   Sale una sola vez por servicio y por navegador (localStorage df-acuerdo:<id>).
   Exonera a DecFreedom (no custodial, sin garantias, sin reembolsos) y enlaza a
   /legal. Bilingue, con nuestro estilo (sello dorado). Sin guiones largos.

   USO desde cualquier servicio (clasico o modulo):
     await window.DFAcuerdo.pedir('spot', { nombre:'Spot' });   // sigue si acepta
     window.DFAcuerdo.pedir('swap', { nombre:'Swap', onOK:fn, onCancel:fn });
   Si ya acepto antes, resuelve al instante sin mostrar nada.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  if (window.DFAcuerdo) return;

  var PREFIX = 'df-acuerdo:';
  var LS_LANG = 'df-disc-lang';     // mismo idioma que los disclaimers de la plataforma
  var ORO = '#E8B84B';
  var SEAL = '/assets/portada/red/disclaimer.webp';

  function aceptado(id) { try { return !!localStorage.getItem(PREFIX + id); } catch (_) { return false; } }
  function guardar(id)  { try { localStorage.setItem(PREFIX + id, String(Date.now())); } catch (_) {} }
  function lang()       { try { var l = localStorage.getItem(LS_LANG); if (l === 'es' || l === 'en') return l; } catch (_) {} return 'en'; } // ingles por defecto
  function setLang(l)   { try { localStorage.setItem(LS_LANG, l); } catch (_) {} }

  var T = {
    es: {
      h: 'Antes de usar ', sub: 'Lee y acepta para continuar',
      p: [
        'DecFreedom es no custodial: tus fondos nunca salen de tu wallet y tu firmas cada operacion. El software solo ejecuta los parametros que tu defines.',
        'No se garantiza ningun resultado ni rendimiento. Operar con criptomonedas tiene riesgo de perdida total y tu eres el unico responsable de tus decisiones.',
        'Los servicios se consumen de forma inmediata y on-chain: no hay reembolsos.'
      ],
      pie: 'Al continuar aceptas los Terminos, la Politica de privacidad y el aviso de riesgo.',
      leer: 'Leer los terminos completos', ok: 'Estoy de acuerdo con todo lo estipulado', volver: 'Volver'
    },
    en: {
      h: 'Before using ', sub: 'Read and accept to continue',
      p: [
        'DecFreedom is non custodial: your funds never leave your wallet and you sign every operation. The software only runs the parameters you set.',
        'No result or performance is guaranteed. Trading crypto carries the risk of total loss and you are solely responsible for your decisions.',
        'Services are consumed immediately and on-chain: there are no refunds.'
      ],
      pie: 'By continuing you accept the Terms, the Privacy Policy and the risk notice.',
      leer: 'Read the full terms', ok: 'I agree to everything stated', volver: 'Back'
    }
  };

  var WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>';

  var CSS = ''
    + '.ccac-ov{position:fixed;inset:0;z-index:100050;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);opacity:0;transition:opacity .25s ease}'
    + '.ccac-ov.in{opacity:1}'
    + '.ccac-card{position:relative;width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),inset 0 1px 0 rgba(247,219,141,.12),0 6px 0 #352810;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#d4dae1;scrollbar-width:thin;transform:translateY(14px);transition:transform .25s ease}'
    + '.ccac-ov.in .ccac-card{transform:none}'
    + '.ccac-fl{float:right;width:118px;height:118px;margin:34px 0 8px 18px;shape-outside:margin-box;user-select:none;pointer-events:none}'
    + '.ccac-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}'
    + '.ccac-lang{position:absolute;top:12px;right:12px;width:34px;height:34px;display:grid;place-items:center;border:1px solid #3a4250;border-radius:9px;background:#12161c;color:' + ORO + ';font:800 12px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.04em;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)}'
    + '.ccac-lang:hover{border-color:#C9A84B;background:#1b1407;color:#ffd978}'
    + '.ccac-h{display:flex;align-items:center;gap:9px;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:700;font-size:16px;color:' + ORO + ';margin:2px 40px 2px 0}'
    + '.ccac-h svg{width:20px;height:20px;flex:0 0 auto}'
    + '.ccac-sub{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#8b94a1;margin:0 0 12px}'
    + '.ccac-p{margin:0 0 9px;font-size:13px;line-height:1.55;color:#c8d0da}'
    + '.ccac-leer{display:inline-block;margin:2px 0 14px;font-size:12.5px;color:' + ORO + ';text-decoration:none;border-bottom:1px solid rgba(232,184,75,.4)}'
    + '.ccac-leer:hover{color:#ffd978}'
    + '.ccac-acts{display:flex;gap:10px;align-items:center;flex-wrap:wrap;clear:both;padding-top:4px}'
    + '.ccac-ok{flex:1 1 auto;min-width:220px;height:46px;border:0;border-radius:11px;background:linear-gradient(180deg,#f3cf6a,#d6a53a);color:#1a1205;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:700;font-size:14px;letter-spacing:.2px;cursor:pointer;box-shadow:0 8px 20px rgba(214,165,58,.3)}'
    + '.ccac-ok:hover{filter:brightness(1.05)}'
    + '.ccac-ok:active{transform:translateY(1px)}'
    + '.ccac-no{height:46px;padding:0 16px;border:1px solid #3a4250;border-radius:11px;background:transparent;color:#aeb6c1;font-family:inherit;font-size:13px;cursor:pointer}'
    + '.ccac-no:hover{border-color:#5a6473;color:#e6edf3}'
    + '@media (max-width:520px){.ccac-fl{float:none;width:92px;height:92px;margin:0 auto 8px;display:block}.ccac-h{margin-right:40px}.ccac-ok{min-width:0;width:100%}}'
    + '@media (prefers-reduced-motion:reduce){.ccac-ov,.ccac-card{transition:none}}';

  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }

  function pedir(id, opts) {
    opts = opts || {};
    var nombre = opts.nombre || id;
    return new Promise(function (resolve) {
      if (aceptado(id)) { if (opts.onOK) opts.onOK(); resolve(true); return; }

      var ov = document.createElement('div'); ov.className = 'ccac-ov';
      function render() {
        var L = lang(), t = T[L];
        ov.innerHTML = '<div class="ccac-card" role="dialog" aria-modal="true">'
          + '<button class="ccac-lang" type="button" title="' + (L === 'es' ? 'Read in English' : 'Leer en español') + '" aria-label="Cambiar idioma">' + (L === 'es' ? 'EN' : 'ES') + '</button>'
          + '<span class="ccac-fl"><img src="' + SEAL + '" alt="" onerror="this.parentNode.style.display=\'none\'"></span>'
          + '<div class="ccac-h">' + WARN + '<span>' + esc(t.h) + esc(nombre) + '</span></div>'
          + '<div class="ccac-sub">' + esc(t.sub) + '</div>'
          + t.p.map(function (x) { return '<p class="ccac-p">' + esc(x) + '</p>'; }).join('')
          + '<p class="ccac-p">' + esc(t.pie) + '</p>'
          + '<a class="ccac-leer" href="/legal" target="_blank" rel="noopener">' + esc(t.leer) + '</a>'
          + '<div class="ccac-acts"><button class="ccac-ok" type="button">' + esc(t.ok) + '</button>'
          + '<button class="ccac-no" type="button">' + esc(t.volver) + '</button></div>'
          + '</div>';
        ov.querySelector('.ccac-lang').onclick = function () { setLang(L === 'es' ? 'en' : 'es'); render(); };
        ov.querySelector('.ccac-ok').onclick = function () { guardar(id); cerrar(); if (opts.onOK) opts.onOK(); resolve(true); };
        ov.querySelector('.ccac-no').onclick = function () { cerrar(); if (opts.onCancel) opts.onCancel(); else { try { history.length > 1 ? history.back() : (location.href = '/'); } catch (_) { location.href = '/'; } } resolve(false); };
      }
      function cerrar() { ov.classList.remove('in'); setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 240); }
      // bloqueante: no cerrar por fuera ni con Escape
      ov.addEventListener('click', function (e) { if (e.target === ov) e.stopPropagation(); });

      render();
      document.body.appendChild(ov);
      void ov.offsetWidth; ov.classList.add('in');
    });
  }

  window.DFAcuerdo = {
    pedir: pedir,
    aceptado: aceptado,
    reset: function (id) { try { localStorage.removeItem(PREFIX + id); } catch (_) {} }
  };
})();
