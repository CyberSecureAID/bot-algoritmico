/* disclaimer.js. Aviso de riesgo y terminos tipo "cookies". Sale a CUALQUIER
   visitante al entrar, una sola vez (se recuerda en localStorage). Archivo
   independiente: no importa ni toca ningun otro modulo; si se quita el <script>,
   desaparece y ya.
   Objetivo: SOBRECUMPLIR lo que Blockaid espera de un producto de trading
   automatizado (sin rendimiento garantizado, software que solo ejecuta los
   parametros del usuario, sin custodia, responsabilidad del usuario, contratos
   verificables en cadena).
   Cuño corporativo (assets/portada/red/disclaimer.webp): en ESCRITORIO va abajo
   a la derecha y el texto lo ENVUELVE; su base se alinea con la base de los
   botones (banner compacto, sin huecos) midiendo en vivo. En MOVIL va centrado
   arriba, como encabezado, con los dos botones al pie. */
(function () {
  'use strict';
  var KEY = 'cc_risk_ack_v5';
  try { if (localStorage.getItem(KEY)) return; } catch (e) {}

  var WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>';
  var SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';
  var SEAL = '/assets/portada/red/disclaimer.webp';
  var SEAL_D = 176;

  var css = '.cc-disc-lbl::after{content:attr(data-t)}.cc-disc{position:relative}.cc-disc-lang{position:absolute;top:12px;right:12px;z-index:6;width:34px;height:34px;border-radius:9px;border:1px solid #3a4250;background:#12161c;color:#E8B84B;font:800 12px ui-monospace,monospace;cursor:pointer;display:grid;place-items:center}.cc-disc-lang:hover{border-color:#C9A84B;background:#1b1407;color:#ffd978}'
    + '.cc-disc{position:fixed;right:92px;bottom:24px;left:auto;z-index:190;'
    + 'width:min(720px,54vw);box-sizing:border-box;padding:18px 20px;border-radius:15px;'
    + 'background:linear-gradient(180deg,rgba(14,16,20,.975),rgba(8,9,12,.975));'
    + 'border:1px solid #5c4a1e;box-shadow:0 22px 60px rgba(0,0,0,.62),inset 0 1px 0 rgba(247,219,141,.12),0 6px 0 #352810;'
    + 'font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#d4dae1;display:flow-root;'
    + 'transform:translateY(18px);opacity:0;transition:transform .34s ease,opacity .34s ease}'
    + '.cc-disc.in{transform:none;opacity:1}'
    + '.cc-disc-top{display:none}'
    + '.cc-disc-push{float:right;width:1px;height:0}'
    + '.cc-disc-fl{float:right;clear:right;width:' + SEAL_D + 'px;height:' + SEAL_D + 'px;margin:0 0 0 20px;shape-outside:margin-box;user-select:none;pointer-events:none}'
    + '.cc-disc-fl img,.cc-disc-top img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}'
    + '.cc-disc-h{display:flex;align-items:center;gap:9px;font-family:"Chakra Petch",system-ui,sans-serif;font-weight:700;font-size:14.5px;color:#E8B84B;margin-bottom:9px}'
    + '.cc-disc-h svg{width:17px;height:17px;flex:none}'
    + '.cc-disc-t{font-size:12.5px;line-height:1.58;color:#c4ccd4;margin:0 0 8px}'
    + '.cc-disc-t.last{margin-bottom:0}'
    + '.cc-disc-a{display:flex;align-items:stretch;justify-content:center;gap:12px;margin-top:16px}'
    + '.cc-disc-btn{flex:1 1 0;max-width:220px;min-width:0;box-sizing:border-box;'
    + 'display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;text-decoration:none;'
    + 'height:44px;padding:0 18px;border-radius:11px;'
    + 'font-family:"Chakra Petch",system-ui,sans-serif;font-weight:700;font-size:13px;letter-spacing:.2px;white-space:nowrap;'
    + 'border:1px solid #c79426;color:#241900;'
    + 'background:linear-gradient(180deg,#f7db8d,#E8B84B 46%,#c79426);'
    + 'box-shadow:0 4px 0 #8f6a1a,inset 0 1px 0 rgba(255,255,255,.5);text-shadow:0 1px 0 rgba(255,255,255,.28)}'
    + '.cc-disc-btn svg{width:15px;height:15px;flex:none}'
    + '.cc-disc-btn:hover{filter:brightness(1.06)}'
    + '.cc-disc-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #8f6a1a,inset 0 1px 0 rgba(255,255,255,.5)}'
    + '@media(max-width:900px){.cc-disc{left:14px;right:14px;width:auto;bottom:88px;padding:16px;'
    + 'max-height:calc(100dvh - 110px);overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}'
    + '.cc-disc-push,.cc-disc-fl{display:none}'
    + '.cc-disc-top{display:block;width:124px;margin:2px auto 14px}'
    + '.cc-disc-a{flex-direction:column;align-items:stretch;gap:10px}.cc-disc-btn{flex:1 1 auto;width:100%;max-width:none}}';

  /* Alinea la base del cuño con la base de los botones midiendo en vivo. El cuño
     se empuja hacia abajo con un "push" invisible; iteramos porque al moverlo el
     texto re-fluye. En movil no hace nada (el cuño va arriba, sin flotar). */
  function place(el) {
    var push = el.querySelector('.cc-disc-push');
    var fl = el.querySelector('.cc-disc-fl');
    var btn = el.querySelector('.cc-disc-a');
    if (!push || !fl || !btn) return;
    if (getComputedStyle(fl).display === 'none') { push.style.height = '0px'; return; }
    push.style.height = '0px';
    var cur = 0, best = 0, bestAbs = 1e9;
    for (var i = 0; i < 16; i++) {
      var d = Math.round(btn.getBoundingClientRect().bottom - fl.getBoundingClientRect().bottom);
      var a = d < 0 ? -d : d;
      if (a < bestAbs) { bestAbs = a; best = cur; }
      if (d === 0) break;
      cur = cur + Math.round(d * 0.55); if (cur < 0) cur = 0;
      push.style.height = cur + 'px';
    }
    if (bestAbs > 0) push.style.height = best + 'px';
  }

  function show() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var el = document.createElement('section');
    el.className = 'cc-disc'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Risk notice and terms');
    var T = {
      en: { h: 'Risk notice', p1: 'This is a decentralized platform, and we never hold or move your funds: you alone control your wallet and your keys.', p2: 'Nothing we offer guarantees a fixed return, a profit, or the safety of your capital, in the short or long term. Crypto is a volatile, variable market and you can lose part or all of what you put in, so use only money you can afford to lose. Our tools only show information and execute the exact operation you sign: they do not predict the market or ensure any result, and past or simulated results never guarantee future ones.', p3: 'This is not financial, investment, legal, or tax advice. You are responsible for your own decisions and for how you use these tools, and we are not liable for your losses or for any misuse. Every contract we run is public and verifiable on BscScan.', ok: 'I understand', tr: 'Transparency' },
      es: { h: 'Aviso de riesgo', p1: 'Esta es una plataforma descentralizada y nunca custodiamos ni movemos tus fondos: solo tú controlas tu wallet y tus llaves.', p2: 'Nada de lo que ofrecemos garantiza un rendimiento fijo, una ganancia ni la seguridad de tu capital, a corto ni a largo plazo. Cripto es un mercado volátil y variable y puedes perder parte o todo lo que pongas, así que usa solo dinero que puedas permitirte perder. Nuestras herramientas solo muestran información y ejecutan la operación exacta que firmas: no predicen el mercado ni aseguran ningún resultado, y los resultados pasados o simulados nunca garantizan los futuros.', p3: 'Esto no es asesoría financiera, de inversión, legal ni fiscal. Eres responsable de tus propias decisiones y de cómo usas estas herramientas, y no respondemos por tus pérdidas ni por ningún mal uso. Todos los contratos que operamos son públicos y verificables en BscScan.', ok: 'Entendido', tr: 'Transparencia' }
    };
    var esActivo = function () { try { return localStorage.getItem('df-disc-lang') === 'es'; } catch (e) { return false; } };
    var pintar = function () {
      var es = esActivo(), X = es ? T.es : T.en;
      el.innerHTML = ''
        + '<button class="cc-disc-lang" type="button" id="cc-disc-lang" title="' + (es ? 'Read this notice in English' : 'Leer este aviso en español') + '">' + (es ? 'EN' : 'ES') + '</button>'
        + '<div class="cc-disc-top"><img src="' + SEAL + '" alt="Disclaimer seal" width="124" height="124"></div>'
        + '<div class="cc-disc-push" aria-hidden="true"></div>'
        + '<div class="cc-disc-fl"><img src="' + SEAL + '" alt="Disclaimer seal" width="' + SEAL_D + '" height="' + SEAL_D + '"></div>'
        + '<div class="cc-disc-h">' + WARN + X.h + '</div>'
        + '<p class="cc-disc-t">' + X.p1 + '</p>'
        + '<p class="cc-disc-t">' + X.p2 + '</p>'
        + '<p class="cc-disc-t last">' + X.p3 + '</p>'
        + '<div class="cc-disc-a">'
        +   '<button class="cc-disc-btn cc-disc-lbl" type="button" id="cc-disc-ok" data-t="' + X.ok + '"></button>'
        +   '<a class="cc-disc-btn cc-disc-lbl" href="/transparency" role="button" data-t="' + X.tr + '">' + SHIELD + '</a>'
        + '</div>';
      el.querySelector('#cc-disc-lang').addEventListener('click', function () { try { localStorage.setItem('df-disc-lang', es ? 'en' : 'es'); } catch (e) {} pintar(); place(el); });
      el.querySelector('#cc-disc-ok').addEventListener('click', function () {
        try { localStorage.setItem(KEY, '1'); } catch (e) {}
        el.classList.remove('in');
        setTimeout(function () { try { el.remove(); } catch (e) {} }, 340);
      });
    };
    pintar();
    document.body.appendChild(el);
    place(el);
    requestAnimationFrame(function () { el.classList.add('in'); place(el); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { place(el); });
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { place(el); }, 150); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
  else show();
})();
