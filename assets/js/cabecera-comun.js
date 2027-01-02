/* assets/js/cabecera-comun.js — La MISMA esquina derecha de la cinta en todos los servicios (referencia: Signals).
   De izquierda a derecha: [perfil con foto] [capsula de wallet: Connect | logo + ultimos 4 (· dias de suscripcion) (Renew)]
   [How it works de la seccion] [Contracts]. Cada seccion la monta con SU modulo de wallet (las selladas de Launchpad,
   Terminal, Swap y Shield, o la compartida): asi no hay dos instancias de wallet en la misma pagina.
   Incluye el vigilante de regreso (si te reconectas desde la extension tras desconectar a mano, la pagina se entera)
   y los textos en el idioma del perfil (cco-idioma).

   montarCabecera(host, {
     wallet,                       // modulo con cuentaActual, conectar, desconectar, alCambiar, walletInfo, walletsDisponibles?, conectarCon?
     nombre: 'Launchpad',          // nombre de la seccion
     como: { en: { t, ps: [] }, es: { t, ps: [] } } | () => void,   // How it works (textos o una funcion propia)
     suscripcion: async (cuenta) => ({ texto: '12d', boton: 'Renew', onBoton, clase: 'ok|warn|off' }) | null,
     contratos: '/transparency',   // null para no mostrar
     raiz: '/'                     // base de la plataforma (para perfil y wallet compartida)
   }) -> { actualizar() } */

import { iniciarTutorial, tutorialVisto } from './tutorial.js?v=128';
import { TUTORIALES, PASOS_CINTA } from './tutoriales.js?v=3';

const KEY_IDIOMA = 'cco-idioma';
const idioma = () => { try { return localStorage.getItem(KEY_IDIOMA) === 'es' ? 'es' : 'en'; } catch (_) { return 'en'; } };
const fijarIdioma = (id) => { try { localStorage.setItem(KEY_IDIOMA, id); localStorage.setItem(KEY_IDIOMA + '-elegido', '1'); } catch (_) {} };
const esc = (t) => String(t ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const T = {
  en: { connect: 'Connect wallet', contracts: 'Contracts', how: 'How it works', profile: 'My profile', switch: 'Switch wallet', disconnect: 'Disconnect', connected: 'Connected', ok: 'Got it', wallets: 'Your wallets', renew: 'Renew', qr: 'Other wallet (QR)', verTut: 'Watch the guided tour again', queHace: 'What each button does', sinWallets: 'No wallets in this browser. Use the option above to connect from your phone.' },
  es: { connect: 'Conectar wallet', contracts: 'Contratos', how: 'Cómo funciona', profile: 'Mi perfil', switch: 'Cambiar de wallet', disconnect: 'Desconectar', connected: 'Conectada', ok: 'Entendido', wallets: 'Tus wallets', renew: 'Renovar', qr: 'Otra wallet (QR)', verTut: 'Ver otra vez el recorrido guiado', queHace: 'Qué hace cada botón', sinWallets: 'No hay wallets en este navegador. Usa la opción de arriba para conectar desde tu teléfono.' }
};
const I = {
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c.6-3.4 3.2-5 6.5-5s5.9 1.6 6.5 5"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>'
};

const CSS_MODAL = `
  .cc-modal{position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.74);backdrop-filter:blur(6px)}
  .cc-modal .card{position:relative;width:min(760px,100%);max-height:86vh;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.45) transparent;border:1px solid rgba(255,255,255,.12);border-radius:16px;background:#0b0e13;padding:22px 22px 16px;box-shadow:0 30px 80px rgba(0,0,0,.7);color:#f3f5f7;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .cc-modal .card::-webkit-scrollbar{width:8px}.cc-modal .card::-webkit-scrollbar-track{background:transparent;margin:14px 0}.cc-modal .card::-webkit-scrollbar-thumb{background:rgba(232,184,75,.4);border-radius:8px;border:2px solid #0b0e13}.cc-modal .card::-webkit-scrollbar-thumb:hover{background:rgba(232,184,75,.7)}
  .cc-modal h4{margin:0 0 10px;font-family:'Chakra Petch',system-ui,sans-serif;font-size:19px;padding-right:80px}
  .cc-modal p{margin:0 0 11px;font-size:13.5px;line-height:1.6;color:#c4cad3}
  .cc-modal button.x,.cc-modal button.lg{position:absolute;top:12px;width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:none;color:#8a93a0;cursor:pointer;padding:0}
  .cc-modal button.x{right:12px}.cc-modal .x svg{width:14px;height:14px}
  .cc-modal button.lg{right:50px;color:#E8B84B;font:700 11px 'IBM Plex Mono',ui-monospace,monospace}
  .cc-modal button.lg:hover,.cc-modal button.x:hover{border-color:rgba(232,184,75,.45)}
  .cc-modal h5{margin:14px 0 8px;font:700 10.5px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.9px;text-transform:uppercase;color:#E8B84B}
  .cc-modal ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;grid-template-columns:1fr 1fr}
  @media(max-width:640px){.cc-modal ul{grid-template-columns:1fr}}
  .cc-modal li{display:grid;gap:2px;padding:9px 11px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.025)}
  .cc-modal li b{font-size:13px;color:#f3f5f7}.cc-modal li span{font-size:12.5px;line-height:1.5;color:#aab2bd}
  .cc-modal .pie{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:14px;flex-wrap:wrap}
.salirc{margin-right:auto;height:38px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:none;color:#9aa4af;font:700 12.5px 'Chakra Petch',system-ui,sans-serif;cursor:pointer;transition:color .12s,border-color .12s}
.salirc:hover{color:#eaecef;border-color:rgba(255,255,255,.3)}
  .cc-modal button.tut{height:38px;padding:0 14px;border-radius:10px;border:1px solid rgba(232,184,75,.5);background:rgba(232,184,75,.08);color:#E8B84B;font:700 12.5px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  .cc-modal .ok::after{content:attr(data-t)}
  .cc-modal button.ok{margin-top:0;height:38px;padding:0 16px;border-radius:10px;border:0;background:linear-gradient(180deg,#f3cd6a,#d9a63a);color:#141004;font:700 13px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
`;
let _css = false;
function css() {
  if (_css) return; _css = true;
  const s = document.createElement('style'); s.id = 'cc-hdr-css';
  s.textContent = `
  #cc-hdr.cc-hdr{display:flex;align-items:center;gap:8px;margin-left:auto;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  #cc-hdr button.cc-ico.cc-ico{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;box-sizing:border-box;border:1px solid rgba(255,255,255,.16);border-radius:9px;color:#c4cad3;background:rgba(255,255,255,.03);padding:0;margin:0;overflow:hidden;cursor:pointer;flex:0 0 auto;font:inherit;box-shadow:none;text-shadow:none}
  #cc-hdr .cc-ico svg{width:16px;height:16px;display:block}
  #cc-hdr .cc-ico img{width:100%;height:100%;object-fit:cover;display:block}
  #cc-hdr button.cc-ico.cc-ico:hover{color:#E8B84B;border-color:rgba(232,184,75,.45);background:rgba(232,184,75,.07)}
  #cc-hdr button.cc-dir.cc-dir{display:inline-flex;align-items:center;gap:7px;height:36px;box-sizing:border-box;white-space:nowrap;font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:12px;font-weight:600;color:#f3f5f7;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.16);border-radius:9px;padding:0 12px;margin:0;cursor:pointer;box-shadow:none;text-shadow:none;position:relative}
  #cc-hdr button.cc-dir.cc-dir:hover{border-color:rgba(232,184,75,.45);color:#E8B84B}
  #cc-hdr button.cc-dir.cc-dir.con{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-weight:700;font-size:13px;border-color:rgba(232,184,75,.55);background:rgba(232,184,75,.08)}
  #cc-hdr .cc-dir .dir-logo,#cc-hdr .cc-dir .lg{width:15px;height:15px;flex:0 0 auto;border-radius:4px;display:block;object-fit:contain}
  #cc-hdr .cc-dir .pt{width:8px;height:8px;border-radius:50%;background:#2ebd85;box-shadow:0 0 8px #2ebd85}
  #cc-hdr .cc-dir .tx{letter-spacing:.5px;line-height:1}
  #cc-hdr .cc-dir .sep{opacity:.45}
  #cc-hdr .cc-dir .sub{font-weight:700;color:#2ebd85}
  #cc-hdr .cc-dir .sub.warn{color:#E8B84B}#cc-hdr .cc-dir .sub.off{color:#f6465d}
  #cc-hdr .cc-dir button.ren.ren{height:22px;padding:0 8px;margin-left:2px;border-radius:6px;border:1px solid rgba(232,184,75,.5);background:rgba(232,184,75,.1);color:#E8B84B;font:700 10.5px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  #cc-hdr .cc-dir .ch{width:7px;height:7px;margin-left:3px;opacity:.65;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-2px) rotate(45deg);flex:0 0 auto}
  #cc-hdr a.cc-con.cc-con{display:inline-flex;align-items:center;height:36px;padding:0 15px;border:1px solid #E8B84B;border-radius:9px;color:#E8B84B;background:rgba(232,184,75,.08);font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:12.5px;letter-spacing:.3px;white-space:nowrap;text-decoration:none;text-shadow:0 1px 4px rgba(0,0,0,.9)}
  #cc-hdr a.cc-con.cc-con:hover{background:rgba(232,184,75,.16)}
  #cc-wsel{position:fixed;inset:0;z-index:2147483550}
  #cc-wsel .bg{position:absolute;inset:0}
  #cc-wsel .p{position:absolute;width:250px;max-width:calc(100vw - 20px);background:linear-gradient(180deg,#161b22,#0b0e12);border:1px solid rgba(232,184,75,.45);border-radius:16px;padding:9px;box-shadow:0 22px 60px rgba(0,0,0,.72);animation:ccWselIn .14s ease both;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  @keyframes ccWselIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  #cc-wsel .t{font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:9.5px;color:#8a93a0;text-transform:uppercase;letter-spacing:.9px;padding:6px 9px 10px}
  #cc-wsel button.b{width:100%;display:flex;align-items:center;gap:10px;padding:11px;margin:0 0 6px;border-radius:11px;border:1px solid transparent;background:transparent;color:#f3f5f7;font:700 14px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;text-align:left;min-height:46px;box-shadow:none}
  #cc-wsel button.b:last-child{margin-bottom:0}
  #cc-wsel button.b:hover{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.12)}
  #cc-wsel button.b.on{background:rgba(232,184,75,.1);border-color:rgba(232,184,75,.4)}
  #cc-wsel .b img,#cc-wsel .i{width:26px;height:26px;border-radius:7px;flex:0 0 auto;object-fit:contain;background:rgba(255,255,255,.06);display:grid;place-items:center}
  #cc-wsel .i.wc{background:rgba(59,153,252,.16);color:#3b99fc}
  #cc-wsel .i.off{background:rgba(239,68,68,.16);color:#ef4444}
  #cc-wsel .b b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #cc-wsel .ok{font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:8.5px;color:#2ee86a;background:rgba(46,232,106,.14);border:1px solid rgba(46,232,106,.4);border-radius:7px;padding:2px 7px;flex:0 0 auto}
  #cc-wsel .v{font-size:12px;color:#8a93a0;line-height:1.55;padding:10px}
  @media(max-width:760px){#cc-hdr.cc-hdr{gap:5px}#cc-hdr a.cc-con.cc-con,#cc-hdr .cc-dir .ch{display:none}#cc-hdr button.cc-dir.cc-dir{height:32px;padding:0 8px;gap:6px;font-size:11px}#cc-hdr button.cc-dir.cc-dir.con{font-size:12px}#cc-hdr button.cc-ico.cc-ico{width:32px;height:32px}}
  @media(max-width:400px){#cc-hdr .cc-dir.con span{display:none}}`;
  document.head.appendChild(s);
}

/* Logos oficiales de las wallets: los MISMOS del lobby (gridbot/config.js). Nada dibujado a mano aqui. */
let LOGOS = null;
async function cargarLogos(raiz) { if (LOGOS) return; try { ({ LOGOS_WALLET: LOGOS } = await import(new URL('assets/js/gridbot/config.js?v=1', new URL(raiz, location.href)).href)); } catch (_) { LOGOS = {}; } }
const QR_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 19h3v2h-3z"/></svg>';
function iconoWallet(wallet) {
  try {
    const info = wallet.walletInfo ? wallet.walletInfo() : null;
    if (info && info.icon) return '<img class="lg" src="' + esc(info.icon) + '" alt="">';
    if (info && info.clave && LOGOS && LOGOS[info.clave]) return LOGOS[info.clave];
    const p = window.ethereum;
    if (p && LOGOS) { const k = p.isTrust || p.isTrustWallet ? 'trust' : p.isPhantom ? 'phantom' : p.isCoinbaseWallet ? 'coinbase' : p.isBinance ? 'binance' : p.isRabby ? 'rabby' : p.isMetaMask ? 'metamask' : null; if (k && LOGOS[k]) return LOGOS[k]; }
  } catch (_) {}
  return '<span class="pt"></span>';
}

function cerrarFlotantes() { const d = document.getElementById('cc-wsel'); if (d) d.remove(); }

/* Perfil completo de la plataforma (assets/js/perfil.js, que usa la wallet compartida: se le pide reconectar antes). */
async function abrirPerfil(raiz) {
  try {
    const w = await import(new URL('assets/js/wallet.js?v=130', new URL(raiz, location.href)).href);
    try { await w.reconectarSiProcede(); } catch (_) {}
    const m = await import(new URL('assets/js/perfil.js?v=151', new URL(raiz, location.href)).href);
    await m.abrirPerfil();
  } catch (e) { console.warn('[cabecera] perfil:', e); }
}
async function fotoDe(cuenta, raiz) {
  let f = ''; try { f = localStorage.getItem('aurex-foto:' + String(cuenta).toLowerCase()) || ''; } catch (_) {}
  if (f) return f;
  try { const fp = await import(new URL('assets/js/firebase-perfil.js?v=5', new URL(raiz, location.href)).href); const p = await fp.leerPerfil(cuenta); return p.foto || ''; } catch (_) { return ''; }
}

function modalComo(nombre, como, tut, lanzarTut) {
  const old = document.querySelector('.cc-modal-host'); if (old) old.remove();
  cerrarFlotantes();
  const hostM = document.createElement('div'); hostM.className = 'cc-modal-host';
  const sh = hostM.attachShadow({ mode: 'open' }); const st = document.createElement('style'); st.textContent = CSS_MODAL; sh.appendChild(st);
  const m = document.createElement('div'); m.className = 'cc-modal'; sh.appendChild(m);
  const pintar = () => {
    const L = idioma(), t = T[L];
    const intro = (tut && tut.intro && (tut.intro[L] || tut.intro.en)) || (como && (como[L] || como.en) && (como[L] || como.en).ps) || [];
    const titulo = (como && (como[L] || como.en) && (como[L] || como.en).t) || (t.how + ' · ' + nombre);
    const pasos = tut ? PASOS_CINTA.concat(tut.pasos || []) : [];
    m.innerHTML = `<div class="card"><button class="x" type="button" aria-label="Close">${I.x}</button><button class="lg" type="button">${L === 'es' ? 'EN' : 'ES'}</button><h4>${esc(titulo)}</h4>${intro.map((p) => `<p>${p}</p>`).join('')}`
      + (pasos.length ? `<h5>${t.queHace}</h5><ul>${pasos.map((p) => { const x = p[L] || p.en; return `<li><b>${esc(x.t)}</b><span>${esc(x.p)}</span></li>`; }).join('')}</ul>` : '')
      + `<div class="pie"><button class="salirc" type="button">${L === 'es' ? 'Salir' : 'Exit'}</button>${lanzarTut ? `<button class="tut" type="button">${t.verTut}</button>` : ''}<button class="ok" type="button" data-t="${t.ok}"></button></div></div>`;
    m.querySelector('.x').onclick = () => hostM.remove(); m.querySelector('.ok').onclick = () => hostM.remove(); m.querySelector('.salirc').onclick = () => hostM.remove();
    m.querySelector('.lg').onclick = () => { fijarIdioma(L === 'es' ? 'en' : 'es'); pintar(); };
    const bt = m.querySelector('.tut'); if (bt) bt.onclick = () => { hostM.remove(); lanzarTut(); };
  };
  pintar(); m.onclick = (e) => { if (e.target === m) hostM.remove(); };
  document.body.appendChild(hostM);
}

/* Construye los pasos del recorrido con una BIENVENIDA centrada al inicio (vende la seccion con su
   intro), antes del preambulo comun (perfil/wallet/contracts) y de los pasos de la seccion. */
function pasosTut(tut) {
  const intro = tut && tut.intro;
  const bienv = intro ? [{ centro: true,
    en: { t: 'Welcome to DecFreedom', p: (intro.en || []).join(' ') },
    es: { t: 'Bienvenido a DecFreedom', p: (intro.es || []).join(' ') } }] : [];
  return bienv.concat(PASOS_CINTA, tut.pasos || []);
}

/* Dispara el recorrido guiado (resalta cada elemento y explica que es) SIN depender de que la
   cabecera este montada: sirve para los botones How-it-Works del lobby, donde aun no hay wallet. */
export function lanzarTutorial(clave) {
  const tut = TUTORIALES[clave];
  if (!tut) return false;
  iniciarTutorial({ clave, pasos: pasosTut(tut) });
  return true;
}
if (typeof window !== 'undefined') window.lanzarTutorial = lanzarTutorial;

export async function montarCabecera(host, opts = {}) {
  if (!host) return null;
  if (host._ccCab) { host._ccCab.actualizar(); return host._ccCab; }
  css();
  const wallet = opts.wallet; const raiz = opts.raiz || '/'; const nombre = opts.nombre || '';
  const box = document.createElement('div'); box.className = 'cc-hdr'; box.id = 'cc-hdr'; host.innerHTML = ''; host.appendChild(box);
  await cargarLogos(raiz);
  let ultimaCuenta = null, fotoCache = {};

  async function render() {
    const L = idioma(), t = T[L]; const cta = wallet && wallet.cuentaActual ? wallet.cuentaActual() : null;
    const how = ((opts.como || opts.tutorial) && !opts.howInline) ? `<button class="cc-ico cc-how" type="button" title="${t.how}">${I.help}</button>` : '';
    const con = opts.contratos === null ? '' : `<a class="cc-con" href="${esc(opts.contratos || (raiz + 'transparency'))}">${t.contracts}</a>`;
    if (!cta) {
      box.innerHTML = `<button class="cc-dir con" type="button">${I.user.replace('<svg', '<svg style="width:15px;height:15px"')}<span>${t.connect}</span></button>${how}${con}`;
      box.querySelector('.cc-dir').onclick = () => { if (wallet && wallet.conectar) wallet.conectar().then(render).catch(() => {}); };
    } else {
      box.innerHTML = `<button class="cc-ico cc-perfil" type="button" title="${t.profile}">${I.user}</button><button class="cc-dir" type="button" title="${t.switch}">${iconoWallet(wallet)}<span class="tx">${esc(String(cta).slice(-4))}</span><span class="cc-sub"></span><span class="ch"></span></button>${how}${con}`;
      box.querySelector('.cc-perfil').onclick = () => abrirPerfil(raiz);
      [200, 700, 1500, 3000].forEach((ms) => setTimeout(() => { const dir = box.querySelector('.cc-dir'); if (!dir || dir.classList.contains('con')) return; const viejo = dir.firstElementChild; const tmp = document.createElement('span'); tmp.innerHTML = iconoWallet(wallet); const nuevo = tmp.firstElementChild; if (viejo && nuevo && nuevo.outerHTML !== viejo.outerHTML) viejo.replaceWith(nuevo); }, ms));
      box.querySelector('.cc-dir').onclick = (e) => { e.stopPropagation(); menuWallet(e.currentTarget); };
      const cp = box.querySelector('.cc-perfil');
      (async () => { const f = fotoCache[cta] ?? (fotoCache[cta] = await fotoDe(cta, raiz)); if (f && cp && cp.isConnected) cp.innerHTML = `<img src="${esc(f)}" alt="">`; })();
      if (opts.suscripcion) {
        (async () => { try { const s = await opts.suscripcion(cta); const el = box.querySelector('.cc-sub'); if (!el || !s) return; el.innerHTML = (s.texto ? `<span class="sep">·</span><span class="sub ${esc(s.clase || '')}">${esc(s.texto)}</span>` : '') + (s.boton ? `<button class="ren" type="button">${esc(s.boton)}</button>` : ''); const rb = el.querySelector('.ren'); if (rb) rb.onclick = (ev) => { ev.stopPropagation(); try { s.onBoton && s.onBoton(); } catch (_) {} }; } catch (_) {} })();
      }
    }
    const h = box.querySelector('.cc-how'); if (h) h.onclick = () => abrirAyuda();
    ultimaCuenta = cta;
  }

  const tut = typeof opts.tutorial === 'string' ? TUTORIALES[opts.tutorial] : opts.tutorial;
  const clave = typeof opts.tutorial === 'string' ? opts.tutorial : (nombre || 'seccion').toLowerCase();
  const lanzarTut = tut ? () => { cerrarFlotantes(); iniciarTutorial({ clave, pasos: pasosTut(tut) }); } : null;
  function abrirAyuda() {
    if (tut) return lanzarTut();                                   // SIEMPRE el recorrido guiado (resalta cada elemento y explica que es); nunca el rectangulo
    if (typeof opts.como === 'function') return opts.como();
    modalComo(nombre, opts.como, tut, lanzarTut);
  }
  function menuWallet(ancla) {
    const L = idioma(), t = T[L];
    const prev = document.getElementById('cc-wsel'); if (prev) { prev.remove(); return; }
    let lista = []; try { lista = (wallet.walletsDisponibles && wallet.walletsDisponibles()) || []; } catch (_) {}
    const d = document.createElement('div'); d.id = 'cc-wsel';
    d.innerHTML = '<div class="bg"></div><div class="p"><div class="t">' + t.wallets + '</div>'
      + lista.map((x) => '<button class="b ' + (x.activa ? 'on' : '') + '" type="button" data-w="' + esc(x.id) + '">' + (x.icono ? '<img src="' + esc(x.icono) + '" alt="">' : '<span class="i"></span>') + '<b>' + esc(x.nombre) + '</b>' + (x.activa ? '<span class="ok">' + t.connected + '</span>' : '') + '</button>').join('')
      + (wallet.conectarWalletConnect ? '<button class="b" type="button" data-wc="1"><span class="i wc">' + QR_SVG + '</span><b>' + t.qr + '</b></button>' : '')
      + '<button class="b" type="button" data-off="1"><span class="i off">' + I.x + '</span><b>' + t.disconnect + '</b></button>'
      + (lista.length === 0 ? '<div class="v">' + t.sinWallets + '</div>' : '') + '</div>';
    document.body.appendChild(d);
    const r = ancla.getBoundingClientRect(); const p = d.querySelector('.p'); p.style.top = (r.bottom + 8) + 'px'; p.style.right = Math.max(10, innerWidth - r.right) + 'px';
    const cerrar = () => d.remove(); d.querySelector('.bg').onclick = cerrar;
    const wc = d.querySelector('[data-wc]'); if (wc) wc.onclick = () => { cerrar(); wallet.conectarWalletConnect().then(render).catch(() => {}); };
    d.querySelector('[data-off]').onclick = () => { cerrar(); Promise.resolve(wallet.desconectar && wallet.desconectar()).then(render).catch(() => render()); };
    d.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => { const id = b.getAttribute('data-w'); cerrar(); Promise.resolve().then(() => wallet.conectarCon(id)).then(render).catch((e) => console.warn('[cabecera] wallet:', e)); });
  }
  /* Vigilante de regreso: tras una desconexion manual, si la extension vuelve a autorizar el sitio, se reconecta sin prompt. */
  let vig = setInterval(async () => {
    try {
      if (wallet.cuentaActual && wallet.cuentaActual()) return;
      const p = window.ethereum; if (!p || !p.request) return;
      const cs = await Promise.race([p.request({ method: 'eth_accounts' }), new Promise((_, no) => setTimeout(() => no(new Error('t')), 4000))]);
      if (cs && cs.length && !(wallet.cuentaActual && wallet.cuentaActual())) { await wallet.conectar(); render(); }
    } catch (_) {}
  }, 3000);
  let idiomaPrev = idioma();
  setInterval(() => { const id = idioma(); if (id !== idiomaPrev) { idiomaPrev = id; render(); } }, 1500);
  try { wallet.alCambiar && wallet.alCambiar(() => render()); } catch (_) {}
  render();
  const api = { actualizar: render, ayuda: abrirAyuda, destruir() { clearInterval(vig); } };
  host._ccCab = api;
  return api;
}
