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

const KEY_IDIOMA = 'cco-idioma';
const idioma = () => { try { return localStorage.getItem(KEY_IDIOMA) === 'es' ? 'es' : 'en'; } catch (_) { return 'en'; } };
const fijarIdioma = (id) => { try { localStorage.setItem(KEY_IDIOMA, id); localStorage.setItem(KEY_IDIOMA + '-elegido', '1'); } catch (_) {} };
const esc = (t) => String(t ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const T = {
  en: { connect: 'Connect wallet', contracts: 'Contracts', how: 'How it works', profile: 'My profile', switch: 'Switch wallet', disconnect: 'Disconnect', connected: 'Connected', ok: 'Got it', wallets: 'Your wallets', renew: 'Renew' },
  es: { connect: 'Conectar wallet', contracts: 'Contratos', how: 'Cómo funciona', profile: 'Mi perfil', switch: 'Cambiar de wallet', disconnect: 'Desconectar', connected: 'Conectada', ok: 'Entendido', wallets: 'Tus wallets', renew: 'Renovar' }
};
const I = {
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c.6-3.4 3.2-5 6.5-5s5.9 1.6 6.5 5"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>'
};

let _css = false;
function css() {
  if (_css) return; _css = true;
  const s = document.createElement('style'); s.id = 'cc-hdr-css';
  s.textContent = `
  .cc-hdr{display:flex;align-items:center;gap:8px;margin-left:auto;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .cc-hdr .cc-ico{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:1px solid rgba(255,255,255,.12);border-radius:9px;color:#c4cad3;background:rgba(255,255,255,.03);padding:0;overflow:hidden;cursor:pointer;flex:0 0 auto}
  .cc-hdr .cc-ico svg{width:16px;height:16px}
  .cc-hdr .cc-ico img{width:100%;height:100%;object-fit:cover;display:block}
  .cc-hdr .cc-ico:hover{color:#E8B84B;border-color:rgba(232,184,75,.45);background:rgba(232,184,75,.07)}
  .cc-hdr .cc-dir{display:inline-flex;align-items:center;gap:7px;height:36px;white-space:nowrap;font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:12px;font-weight:600;color:#c4cad3;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:9px;padding:0 12px;margin:0;cursor:pointer;position:relative}
  .cc-hdr .cc-dir:hover{border-color:rgba(232,184,75,.45);color:#E8B84B}
  .cc-hdr .cc-dir.con{font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-weight:700;font-size:13px;color:#f3f5f7;border-color:rgba(232,184,75,.55);background:rgba(232,184,75,.08)}
  .cc-hdr .cc-dir .lg{width:16px;height:16px;border-radius:4px;object-fit:contain;display:block}
  .cc-hdr .cc-dir .pt{width:8px;height:8px;border-radius:50%;background:#2ebd85;box-shadow:0 0 8px #2ebd85}
  .cc-hdr .cc-dir .tx{letter-spacing:.5px;font-weight:700;line-height:1}
  .cc-hdr .cc-dir .sep{opacity:.45}
  .cc-hdr .cc-dir .sub{font-weight:700;color:#2ebd85}
  .cc-hdr .cc-dir .sub.warn{color:#E8B84B}.cc-hdr .cc-dir .sub.off{color:#f6465d}
  .cc-hdr .cc-dir .ren{height:22px;padding:0 8px;margin-left:2px;border-radius:6px;border:1px solid rgba(232,184,75,.5);background:rgba(232,184,75,.1);color:#E8B84B;font:700 10.5px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  .cc-hdr .cc-dir .ch{width:7px;height:7px;margin-left:1px;opacity:.65;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-2px) rotate(45deg)}
  .cc-hdr .cc-con{display:inline-flex;align-items:center;height:36px;padding:0 15px;border:1px solid #E8B84B;border-radius:9px;color:#E8B84B;background:rgba(232,184,75,.08);font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:12.5px;letter-spacing:.3px;white-space:nowrap;text-decoration:none;text-shadow:0 1px 4px rgba(0,0,0,.9)}
  .cc-hdr .cc-con:hover{background:rgba(232,184,75,.16)}
  .cc-menu{position:fixed;z-index:9800;width:250px;max-width:calc(100vw - 20px);background:linear-gradient(180deg,#161b22,#0b0e12);border:1px solid rgba(232,184,75,.45);border-radius:16px;padding:9px;box-shadow:0 22px 60px rgba(0,0,0,.72)}
  .cc-menu .t{font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:9.5px;color:#8a93a0;text-transform:uppercase;letter-spacing:.9px;padding:6px 9px 10px}
  .cc-menu button{width:100%;display:flex;align-items:center;gap:10px;padding:11px;margin-bottom:6px;border-radius:11px;border:1px solid transparent;background:transparent;color:#f3f5f7;font:700 14px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;text-align:left;min-height:46px}
  .cc-menu button:last-child{margin-bottom:0}
  .cc-menu button:hover{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.12)}
  .cc-menu button.on{background:rgba(232,184,75,.1);border-color:rgba(232,184,75,.4)}
  .cc-menu button img,.cc-menu button .i{width:22px;height:22px;border-radius:6px;flex:0 0 auto;display:grid;place-items:center;background:rgba(255,255,255,.06);color:#c4cad3}
  .cc-menu button .i svg{width:14px;height:14px}
  .cc-menu button .ok{margin-left:auto;font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:9.5px;letter-spacing:.8px;text-transform:uppercase;color:#2ebd85}
  .cc-menu button.off{color:#f6465d}
  .cc-modal{position:fixed;inset:0;z-index:9700;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.74);backdrop-filter:blur(6px)}
  .cc-modal .card{position:relative;width:min(560px,100%);max-height:90vh;overflow:auto;border:1px solid rgba(255,255,255,.12);border-radius:16px;background:#0b0e13;padding:22px 20px 16px;box-shadow:0 30px 80px rgba(0,0,0,.7);color:#f3f5f7;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .cc-modal h4{margin:0 0 10px;font-family:'Chakra Petch',system-ui,sans-serif;font-size:19px;padding-right:80px}
  .cc-modal p{margin:0 0 11px;font-size:13.5px;line-height:1.6;color:#c4cad3}
  .cc-modal .x,.cc-modal .lg{position:absolute;top:12px;width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:none;color:#8a93a0;cursor:pointer}
  .cc-modal .x{right:12px}.cc-modal .x svg{width:14px;height:14px}
  .cc-modal .lg{right:50px;color:#E8B84B;font:700 11px 'IBM Plex Mono',ui-monospace,monospace}
  .cc-modal .lg:hover,.cc-modal .x:hover{border-color:rgba(232,184,75,.45)}
  .cc-modal .ok::after{content:attr(data-t)}
  .cc-modal .ok{margin-top:6px;height:38px;padding:0 16px;border-radius:10px;border:0;background:linear-gradient(180deg,#f3cd6a,#d9a63a);color:#141004;font:700 13px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  @media(max-width:760px){.cc-hdr{gap:5px}.cc-hdr .cc-con,.cc-hdr .cc-dir .ch{display:none}.cc-hdr .cc-dir{height:32px;padding:0 8px;gap:6px;font-size:11px}.cc-hdr .cc-dir.con{font-size:12px}.cc-hdr .cc-ico{width:32px;height:32px}}
  @media(max-width:400px){.cc-hdr .cc-dir.con span{display:none}}`;
  document.head.appendChild(s);
}

const LOGOS = {
  metamask: '<svg class="lg" viewBox="0 0 32 32"><path fill="#E17726" d="M28.6 3.4 17.8 11.4l2-4.7z"/><path fill="#E27625" d="m3.4 3.4 10.7 8.1-1.9-4.8zM24.4 21.7l-2.9 4.4 6.2 1.7 1.8-6zM2.5 21.8l1.8 6 6.2-1.7-2.9-4.4z"/><path fill="#E27625" d="m10.2 14.2-1.7 2.6 6.1.3-.2-6.6zM21.8 14.2l-4.3-3.8-.1 6.7 6.1-.3z"/><path fill="#D5BFB2" d="m10.5 26.1 3.7-1.8-3.2-2.5zM17.8 24.3l3.7 1.8-.5-4.3z"/></svg>',
  trust: '<svg class="lg" viewBox="0 0 32 32"><path fill="#3375BB" d="M16 2 5 6.3v8.4c0 6.9 4.6 13.3 11 15.3 6.4-2 11-8.4 11-15.3V6.3z"/><path fill="#fff" d="M16 6.6v18.8c-4.4-1.8-7-6.4-7-10.7V9.6z"/></svg>',
  binance: '<svg class="lg" viewBox="0 0 32 32"><path fill="#F0B90B" d="m16 4 3 3-6 6-3-3zM22 10l3 3-9 9-3-3zM10 10l3 3-3 3-3-3zM16 19l3 3-3 3-3-3z"/></svg>',
  coinbase: '<svg class="lg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#0052FF"/><rect x="11" y="11" width="10" height="10" rx="2" fill="#fff"/></svg>'
};
function iconoWallet(wallet) {
  try {
    const info = wallet.walletInfo ? wallet.walletInfo() : null;
    if (info && info.icon) return '<img class="lg" src="' + esc(info.icon) + '" alt="">';
    if (info && info.clave && LOGOS[info.clave]) return LOGOS[info.clave];
    const p = window.ethereum;
    if (p) { const k = p.isTrust || p.isTrustWallet ? 'trust' : p.isCoinbaseWallet ? 'coinbase' : p.isBinance ? 'binance' : p.isMetaMask ? 'metamask' : null; if (k && LOGOS[k]) return LOGOS[k]; }
  } catch (_) {}
  return '<span class="pt"></span>';
}

function cerrarFlotantes() { document.querySelectorAll('.cc-menu').forEach((m) => m.remove()); }
document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('.cc-menu')) cerrarFlotantes(); });

/* Perfil completo de la plataforma (assets/js/perfil.js, que usa la wallet compartida: se le pide reconectar antes). */
async function abrirPerfil(raiz) {
  try {
    const w = await import(new URL('assets/js/wallet.js?v=130', new URL(raiz, location.href)).href);
    try { await w.reconectarSiProcede(); } catch (_) {}
    const m = await import(new URL('assets/js/perfil.js?v=147', new URL(raiz, location.href)).href);
    await m.abrirPerfil();
  } catch (e) { console.warn('[cabecera] perfil:', e); }
}
async function fotoDe(cuenta, raiz) {
  let f = ''; try { f = localStorage.getItem('aurex-foto:' + String(cuenta).toLowerCase()) || ''; } catch (_) {}
  if (f) return f;
  try { const fp = await import(new URL('assets/js/firebase-perfil.js?v=3', new URL(raiz, location.href)).href); const p = await fp.leerPerfil(cuenta); return p.foto || ''; } catch (_) { return ''; }
}

function modalComo(nombre, como) {
  const old = document.querySelector('.cc-modal'); if (old) old.remove();
  const m = document.createElement('div'); m.className = 'cc-modal';
  const pintar = () => {
    const L = idioma(), tx = como[L] || como.en, t = T[L];
    m.innerHTML = `<div class="card"><button class="x" type="button" aria-label="Close">${I.x}</button><button class="lg" type="button">${L === 'es' ? 'EN' : 'ES'}</button><h4>${esc(tx.t || (t.how + ' · ' + nombre))}</h4>${(tx.ps || []).map((p) => `<p>${p}</p>`).join('')}<button class="ok" type="button" data-t="${t.ok}"></button></div>`;
    m.querySelector('.x').onclick = () => m.remove(); m.querySelector('.ok').onclick = () => m.remove();
    m.querySelector('.lg').onclick = () => { fijarIdioma(L === 'es' ? 'en' : 'es'); pintar(); };
  };
  pintar(); m.onclick = (e) => { if (e.target === m) m.remove(); };
  document.body.appendChild(m);
}

export function montarCabecera(host, opts = {}) {
  if (!host) return null;
  if (host._ccCab) { host._ccCab.actualizar(); return host._ccCab; }
  css();
  const wallet = opts.wallet; const raiz = opts.raiz || '/'; const nombre = opts.nombre || '';
  const box = document.createElement('div'); box.className = 'cc-hdr'; host.innerHTML = ''; host.appendChild(box);
  let ultimaCuenta = null, fotoCache = {};

  async function render() {
    const L = idioma(), t = T[L]; const cta = wallet && wallet.cuentaActual ? wallet.cuentaActual() : null;
    const how = opts.como ? `<button class="cc-ico cc-how" type="button" title="${t.how}">${I.help}</button>` : '';
    const con = opts.contratos === null ? '' : `<a class="cc-con" href="${esc(opts.contratos || (raiz + 'transparency'))}">${t.contracts}</a>`;
    if (!cta) {
      box.innerHTML = `<button class="cc-dir con" type="button">${I.user.replace('<svg', '<svg style="width:15px;height:15px"')}<span>${t.connect}</span></button>${how}${con}`;
      box.querySelector('.cc-dir').onclick = () => { if (wallet && wallet.conectar) wallet.conectar().then(render).catch(() => {}); };
    } else {
      box.innerHTML = `<button class="cc-ico cc-perfil" type="button" title="${t.profile}">${I.user}</button><button class="cc-dir" type="button" title="${t.switch}">${iconoWallet(wallet)}<span class="tx">${esc(String(cta).slice(-4))}</span><span class="cc-sub"></span><span class="ch"></span></button>${how}${con}`;
      box.querySelector('.cc-perfil').onclick = () => abrirPerfil(raiz);
      box.querySelector('.cc-dir').onclick = (e) => { e.stopPropagation(); menuWallet(box.querySelector('.cc-dir')); };
      const cp = box.querySelector('.cc-perfil');
      (async () => { const f = fotoCache[cta] ?? (fotoCache[cta] = await fotoDe(cta, raiz)); if (f && cp && cp.isConnected) cp.innerHTML = `<img src="${esc(f)}" alt="">`; })();
      if (opts.suscripcion) {
        (async () => { try { const s = await opts.suscripcion(cta); const el = box.querySelector('.cc-sub'); if (!el || !s) return; el.innerHTML = (s.texto ? `<span class="sep">·</span><span class="sub ${esc(s.clase || '')}">${esc(s.texto)}</span>` : '') + (s.boton ? `<button class="ren" type="button">${esc(s.boton)}</button>` : ''); const rb = el.querySelector('.ren'); if (rb) rb.onclick = (ev) => { ev.stopPropagation(); try { s.onBoton && s.onBoton(); } catch (_) {} }; } catch (_) {} })();
      }
    }
    const h = box.querySelector('.cc-how'); if (h) h.onclick = () => { if (typeof opts.como === 'function') opts.como(); else modalComo(nombre, opts.como); };
    ultimaCuenta = cta;
  }

  async function menuWallet(ancla) {
    const L = idioma(), t = T[L]; cerrarFlotantes();
    const m = document.createElement('div'); m.className = 'cc-menu';
    let lista = []; try { lista = (wallet.walletsDisponibles && await wallet.walletsDisponibles()) || []; } catch (_) {}
    const actual = (wallet.walletInfo && wallet.walletInfo()) || {};
    m.innerHTML = (lista.length ? `<div class="t">${t.wallets}</div>` : '') + lista.map((w, i) => `<button type="button" data-i="${i}" class="${w.info && actual && w.info.name === actual.name ? 'on' : ''}">${w.info && w.info.icon ? `<img src="${esc(w.info.icon)}" alt="">` : `<span class="i">${I.user}</span>`}<span>${esc((w.info && w.info.name) || 'Wallet')}</span>${w.info && actual && w.info.name === actual.name ? `<span class="ok">${t.connected}</span>` : ''}</button>`).join('')
      + `<button type="button" class="off" data-off="1"><span class="i">${I.x}</span><span>${t.disconnect}</span></button>`;
    document.body.appendChild(m);
    const r = ancla.getBoundingClientRect(); m.style.top = (r.bottom + 8) + 'px'; m.style.left = Math.max(10, Math.min(innerWidth - 260, r.right - 250)) + 'px';
    m.querySelectorAll('[data-i]').forEach((b) => b.onclick = async () => { const w = lista[+b.dataset.i]; cerrarFlotantes(); try { if (wallet.conectarCon) await wallet.conectarCon(w.id || w.rdns || w); else await wallet.conectar(); } catch (_) {} render(); });
    m.querySelector('[data-off]').onclick = async () => { cerrarFlotantes(); try { if (wallet.desconectar) await wallet.desconectar(); } catch (_) {} render(); };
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
  const api = { actualizar: render, destruir() { clearInterval(vig); } };
  host._ccCab = api;
  return api;
}
