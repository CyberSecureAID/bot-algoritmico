// perfil.js — Panel de cuenta por wallet (rediseño v2: 3 columnas).
// Conserva: foto (Firestore), nombre, conexión de wallet, idioma, revocar permisos.
// Fuera: todo lo viejo de bots (KPIs, estrategias, gas, historial, renovación auto).
import * as gb from './gridbot.js?v=209';
import * as wallet from './wallet.js?v=130';
import * as fperfil from './firebase-perfil.js?v=5';
import { reducirImagen } from './gridbot/listing.js?v=13';
import { LISTA_MONEDAS } from './tokens.js?v=125';
import { EXTRA } from './niveles/tokens-bsc-extra.js?v=2';
import * as ethers from './vendor/ethers-6.13.4.min.js?v=129';

const $ = (id) => document.getElementById(id);
const num = (n, d = 2) => { const x = Number(n); if (!isFinite(x)) return '—'; return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const claveNombre = (c) => 'aurex-nombre:' + (c || '').toLowerCase();
const claveFoto = (c) => 'aurex-foto:' + (c || '').toLowerCase();
const leerNombre = (c) => { try { return localStorage.getItem(claveNombre(c)) || ''; } catch (_) { return ''; } };
const leerFotoCache = (c) => { try { return localStorage.getItem(claveFoto(c)) || ''; } catch (_) { return ''; } };
const guardarNombre = (c, v) => {
  v = (v || '').slice(0, 10);                     // tope de 10 letras (regla del front)
  try { v ? localStorage.setItem(claveNombre(c), v) : localStorage.removeItem(claveNombre(c)); } catch (_) {}
  try { fperfil.guardarPerfil(c, { nombre: v }); } catch (_) {}
};
const guardarFoto = (c, dataUrl) => {
  try { dataUrl ? localStorage.setItem(claveFoto(c), dataUrl) : localStorage.removeItem(claveFoto(c)); } catch (_) {}
  try { fperfil.guardarPerfil(c, { foto: dataUrl || '' }); } catch (_) {}
};

/* ═══════ Lectura on-chain (RPC propio, no toca la wallet) ═══════ */
const ORACULO = '0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3';
const CERO = '0x0000000000000000000000000000000000000000';
const RPCS = ['https://bsc-dataseed.binance.org', 'https://bsc-rpc.publicnode.com', 'https://rpc.ankr.com/bsc'];
let _prov = null;
function lector() { if (_prov) return _prov; return (_prov = new ethers.JsonRpcProvider(RPCS[0], 56, { staticNetwork: true })); }
async function elegirRPC() {
  for (const u of RPCS) {
    try { const p = new ethers.JsonRpcProvider(u, 56, { staticNetwork: true }); await Promise.race([p.getBlockNumber(), new Promise((_, r) => setTimeout(() => r(new Error('t')), 3500))]); _prov = p; return p; } catch (_) {}
  }
  return lector();
}
let _bnbUsd = 0;
async function precioBNB() {
  if (_bnbUsd) return _bnbUsd;
  try { const p = await elegirRPC(); const o = new ethers.Contract(ORACULO, ['function precioUSD(address) view returns (uint256)'], p); _bnbUsd = Number(ethers.formatUnits(await o.precioUSD(CERO), 18)); } catch (_) { _bnbUsd = 0; }
  return _bnbUsd;
}
async function pagadoHasta(cuenta) {
  try { const p = await elegirRPC(); const c = new ethers.Contract(gb.GRIDBOT, ['function pagadoHasta(address) view returns (uint40)'], p); return Number(await c.pagadoHasta(cuenta)); } catch (_) { return 0; }
}
/* Precio USD de un símbolo por el espejo de datos (el shim reescribe el host). */
async function precioTicker(sim) {
  try { const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=' + sim + 'USDT'); const j = await r.json(); return Number(j.price) || 0; } catch (_) { return 0; }
}
const esStable = (s) => /^(USDT|USDC|DAI|BUSD|TUSD|FDUSD)$/i.test(s || '');

function estilos() {
  if ($('perfil-css')) return;
  const s = document.createElement('style');
  s.id = 'perfil-css';
  s.textContent = `
  #perfil-overlay{position:fixed;inset:0;z-index:1000000;display:none;align-items:center;justify-content:center;background:rgba(3,5,8,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);padding:14px}
  #perfil-overlay.show{display:flex}
  #perfil-overlay *{box-sizing:border-box}
  :root{--pf-gold:#E8B84B;--pf-ink:#eaecef;--pf-ink2:#b7bdc6;--pf-mut:#7d8794;--pf-line:#2b3139;--pf-green:#2ee86a;--pf-red:#f6465d;
    --pf-disp:var(--display,"Space Grotesk",system-ui,-apple-system,Segoe UI,Roboto,sans-serif);
    --pf-sans:var(--sans,system-ui,-apple-system,Segoe UI,Roboto,sans-serif);
    --pf-mono:var(--mono,ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace)}

  #perfil-overlay .pf-card{position:relative;width:100%;max-width:1120px;max-height:94vh;display:grid;grid-template-columns:252px 1fr 320px;
    background:linear-gradient(180deg,#12161c,#0b0e12);border:1px solid var(--pf-line);border-radius:22px;overflow-y:auto;
    box-shadow:0 40px 120px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.04);animation:pfIn .18s ease both}
  @keyframes pfIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  #perfil-overlay .pf-x{position:absolute;top:15px;right:15px;width:36px;height:36px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid var(--pf-line);color:var(--pf-mut);display:grid;place-items:center;cursor:pointer;z-index:6;font-size:16px}
  #perfil-overlay .pf-x:hover{color:var(--pf-ink)}

  /* ── Izquierda ── */
  #perfil-overlay .pf-l{padding:20px;border-right:1px solid var(--pf-line);display:flex;flex-direction:column;gap:12px;background:linear-gradient(180deg,rgba(255,255,255,.015),transparent)}
  #perfil-overlay .pf-logo{display:flex;justify-content:center;padding:2px 0}
  #perfil-overlay .pf-logo img{width:150px;height:auto;display:block}
  #perfil-overlay .pf-me{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px}
  #perfil-overlay .pf-ava{position:relative;width:80px;height:80px;border-radius:50%;background:linear-gradient(160deg,#2a333f,#121820);border:2px solid var(--pf-gold);box-shadow:0 0 0 1px rgba(232,184,75,.25),0 6px 20px rgba(0,0,0,.5);display:grid;place-items:center;overflow:visible;cursor:pointer;color:#5f6b7a}
  #perfil-overlay .pf-ava>svg{width:50px;height:50px}
  #perfil-overlay .pf-ava-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%}
  #perfil-overlay .pf-cam{position:absolute;right:2px;bottom:2px;width:25px;height:25px;border-radius:50%;background:linear-gradient(180deg,#f7db8d,var(--pf-gold) 60%,#c79426);color:#241900;display:grid;place-items:center;border:2px solid #0d1117;z-index:3}
  #perfil-overlay .pf-nm{font-family:var(--pf-disp);font-weight:800;font-size:17px;color:var(--pf-ink);display:flex;align-items:center;gap:7px;justify-content:center;min-height:24px;width:100%}
  #perfil-overlay .pf-nmedit{max-width:100%}
  #perfil-overlay .pf-nm .pf-pen{width:24px;height:24px;border-radius:7px;background:rgba(255,255,255,.05);border:1px solid var(--pf-line);color:var(--pf-mut);display:grid;place-items:center;cursor:pointer}
  #perfil-overlay .pf-nm .pf-pen:hover{color:var(--pf-gold)}
  #perfil-overlay .pf-set{font-family:var(--pf-disp);font-weight:700;font-size:14px;color:var(--pf-gold);background:none;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
  #perfil-overlay .pf-nmedit{display:flex;gap:6px;width:100%}
  #perfil-overlay .pf-nmedit input{flex:1;min-width:0;background:#0b0e12;border:1px solid var(--pf-gold);border-radius:9px;color:var(--pf-ink);font-family:var(--pf-disp);font-size:14px;font-weight:700;padding:8px 10px;outline:none}
  #perfil-overlay .pf-nmedit button{flex:0 0 auto;background:linear-gradient(180deg,#f7db8d,var(--pf-gold) 55%,#c79426);border:0;color:#3a2800;font-family:var(--pf-mono);font-weight:800;font-size:11px;padding:0 12px;border-radius:9px;cursor:pointer}
  #perfil-overlay .pf-wa{font-family:var(--pf-mono);font-size:11.5px;color:var(--pf-mut)}
  #perfil-overlay .pf-lang{display:flex;align-items:center;justify-content:center;gap:8px;height:37px;border-radius:11px;background:rgba(255,255,255,.04);border:1px solid var(--pf-line);color:var(--pf-ink2);cursor:pointer;font-family:var(--pf-mono);font-size:12px;font-weight:700}
  #perfil-overlay .pf-lang:hover{border-color:rgba(232,184,75,.4);color:var(--pf-gold)}
  #perfil-overlay .pf-lang svg{width:15px;height:15px}
  #perfil-overlay .pf-navt{font-family:var(--pf-mono);font-size:9.5px;letter-spacing:1px;color:var(--pf-mut);text-transform:uppercase;margin:2px 2px -4px}
  #perfil-overlay .pf-nav{display:flex;flex-direction:column;gap:7px}
  #perfil-overlay .pf-nav a{display:flex;align-items:center;gap:12px;padding:12px 13px;border-radius:12px;text-decoration:none;color:var(--pf-ink2);font-family:var(--pf-disp);font-weight:700;font-size:14.5px;border:1px solid transparent;background:rgba(255,255,255,.02)}
  #perfil-overlay .pf-nav a svg{width:19px;height:19px;color:var(--pf-mut)}
  #perfil-overlay .pf-nav a:hover{border-color:var(--pf-line);color:var(--pf-ink)}
  #perfil-overlay .pf-sp{height:10px}
  #perfil-overlay .pf-balbox{border-top:1px solid var(--pf-line);padding-top:15px;text-align:center}
  #perfil-overlay .pf-bal{display:inline-flex;align-items:baseline;gap:9px;justify-content:center}
  #perfil-overlay .pf-bal b{font-family:var(--pf-disp);font-weight:800;font-size:27px;line-height:1;
    background:linear-gradient(180deg,#fbe6b4,#E8B84B 60%,#c79426);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
    text-shadow:0 2px 14px rgba(232,184,75,.14)}
  #perfil-overlay .pf-bal span{font-family:var(--pf-mono);font-size:12px;color:var(--pf-mut);font-weight:700}
  #perfil-overlay .pf-sk{display:inline-block;height:1em;min-width:70px;border-radius:6px;background:linear-gradient(90deg,rgba(255,255,255,.05) 25%,rgba(255,255,255,.13) 50%,rgba(255,255,255,.05) 75%);background-size:220% 100%;animation:pfSk 1.1s ease-in-out infinite;vertical-align:middle}
  @keyframes pfSk{0%{background-position:120% 0}100%{background-position:-120% 0}}
  @media(prefers-reduced-motion:reduce){#perfil-overlay .pf-sk{animation:none}}

  /* ── Centro ── */
  #perfil-overlay .pf-c{padding:26px 28px;display:flex;flex-direction:column;min-width:0}
  #perfil-overlay .pf-ey{font-family:var(--pf-mono);font-size:10px;letter-spacing:1.4px;color:var(--pf-gold);text-transform:uppercase}
  #perfil-overlay .pf-h1{font-family:var(--pf-disp);font-weight:800;font-size:29px;color:var(--pf-ink);margin:6px 0 16px}
  #perfil-overlay .pf-addr{display:flex;align-items:center;gap:10px;background:rgba(11,14,17,.6);border:1px solid var(--pf-line);border-radius:13px;padding:14px 16px;margin-bottom:22px}
  #perfil-overlay .pf-addr .a{flex:1;min-width:0;font-family:var(--pf-mono);font-size:13.5px;color:var(--pf-ink);word-break:break-all;line-height:1.5}
  #perfil-overlay .pf-addr .cp{flex:0 0 auto;color:var(--pf-mut);cursor:pointer;align-self:flex-start;margin-top:1px}
  #perfil-overlay .pf-addr .cp:hover{color:var(--pf-gold)}
  #perfil-overlay .pf-lab{display:flex;align-items:center;justify-content:space-between;font-family:var(--pf-mono);font-size:10px;letter-spacing:1px;color:var(--pf-mut);text-transform:uppercase;margin-bottom:11px}
  #perfil-overlay .pf-lab b{color:var(--pf-ink2);font-weight:700}
  #perfil-overlay .pf-subs{display:flex;flex-direction:column;gap:9px;max-height:300px;overflow-y:auto;padding-right:4px}
  #perfil-overlay .pf-subs::-webkit-scrollbar{width:7px}#perfil-overlay .pf-subs::-webkit-scrollbar-thumb{background:#273039;border-radius:8px}
  #perfil-overlay .pf-sub{display:flex;align-items:center;gap:13px;padding:14px 15px;border-radius:14px;background:linear-gradient(180deg,#161b22,#0d1117);border:1px solid var(--pf-line);box-shadow:0 3px 0 rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.04)}
  #perfil-overlay .pf-sic{flex:0 0 auto;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;color:var(--pf-gold);background:linear-gradient(180deg,#1c222b,#12171d);border:1px solid rgba(232,184,75,.3)}
  #perfil-overlay .pf-sic svg{width:20px;height:20px}
  #perfil-overlay .pf-smid{flex:1;min-width:0}
  #perfil-overlay .pf-st{font-family:var(--pf-disp);font-weight:700;font-size:15px;color:var(--pf-ink)}
  #perfil-overlay .pf-ss{font-family:var(--pf-mono);font-size:10.5px;color:var(--pf-mut);margin-top:2px}
  #perfil-overlay .pf-sbar{height:5px;border-radius:5px;background:rgba(255,255,255,.08);margin-top:8px;overflow:hidden}
  #perfil-overlay .pf-sbar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#f7db8d,var(--pf-gold))}
  #perfil-overlay .pf-sbar i.warn{background:linear-gradient(90deg,#ffb15c,#f6794a)}
  #perfil-overlay .pf-sd{flex:0 0 auto;text-align:right;font-family:var(--pf-disp);font-weight:800;font-size:18px;color:var(--pf-ink)}
  #perfil-overlay .pf-sd small{display:block;font-family:var(--pf-mono);font-size:10px;color:var(--pf-mut);font-weight:400}
  #perfil-overlay .pf-nosub{padding:22px 16px;text-align:center;border-radius:14px;background:rgba(255,255,255,.02);border:1px dashed var(--pf-line);font-family:var(--pf-sans);font-size:13px;color:var(--pf-mut)}
  #perfil-overlay .pf-nosub button{display:block;margin:16px auto 0;padding:11px 22px;border:0;border-radius:11px;background:linear-gradient(180deg,#f7db8d,var(--pf-gold) 55%,#c79426);color:#3a2800;font-family:var(--pf-disp);font-weight:700;font-size:13px;cursor:pointer}
  #perfil-overlay .pf-cbtns{display:flex;gap:10px;margin-top:24px}
  #perfil-overlay .pf-cbtns a,#perfil-overlay .pf-cbtns button{flex:1;padding:13px;border-radius:12px;font-family:var(--pf-disp);font-weight:700;font-size:13.5px;cursor:pointer;border:1px solid var(--pf-line);background:rgba(255,255,255,.03);color:var(--pf-ink);text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center}
  #perfil-overlay .pf-cbtns .g{background:linear-gradient(180deg,#f7db8d,var(--pf-gold) 55%,#c79426);color:#3a2800;border:0}

  /* ── Derecha ── */
  #perfil-overlay .pf-r{padding:66px 20px 20px;border-left:1px solid var(--pf-line);display:flex;flex-direction:column;gap:14px;background:linear-gradient(180deg,rgba(255,255,255,.015),transparent)}
  #perfil-overlay .pf-box{background:linear-gradient(180deg,#141922,#0d1117);border:1px solid var(--pf-line);border-radius:15px;padding:15px}
  #perfil-overlay .pf-bt{display:flex;align-items:center;gap:8px;font-family:var(--pf-disp);font-weight:800;font-size:13.5px;color:var(--pf-ink);margin-bottom:10px}
  #perfil-overlay .pf-bt svg{width:16px;height:16px;color:var(--pf-gold)}
  #perfil-overlay .pf-perm{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-top:1px solid rgba(255,255,255,.06)}
  #perfil-overlay .pf-perm:first-of-type{border-top:none}
  #perfil-overlay .pf-perm .pl b{display:block;font-family:var(--pf-disp);font-size:13px;color:var(--pf-ink)}
  #perfil-overlay .pf-perm .pl span{display:block;font-family:var(--pf-mono);font-size:10px;color:var(--pf-mut)}
  #perfil-overlay .pf-perm .q{flex:0 0 auto;padding:6px 12px;border-radius:9px;border:1px solid #3a424c;background:transparent;color:var(--pf-gold);font-family:var(--pf-mono);font-size:11px;cursor:pointer}
  #perfil-overlay .pf-perm .q:disabled{opacity:.5;cursor:default}
  #perfil-overlay .pf-okln{font-family:var(--pf-sans);font-size:12px;color:var(--pf-green);padding:4px 0 2px;line-height:1.45}
  #perfil-overlay .pf-rtop{display:flex;align-items:center;justify-content:space-between;gap:10px}
  #perfil-overlay .pf-rt{font-family:var(--pf-disp);font-weight:800;font-size:16px;color:var(--pf-ink)}
  #perfil-overlay .pf-rt small{display:block;font-family:var(--pf-mono);font-size:10px;color:#ff9a66;font-weight:400;margin-top:2px}
  #perfil-overlay .pf-rt small.ok{color:var(--pf-mut)}
  #perfil-overlay .pf-rb{flex:0 0 auto;padding:9px 15px;border-radius:10px;background:linear-gradient(180deg,#f7db8d,var(--pf-gold) 55%,#c79426);color:#3a2800;font-family:var(--pf-disp);font-weight:700;font-size:12.5px;border:0;cursor:pointer}
  #perfil-overlay .pf-danger{border-color:rgba(246,70,93,.4)}
  #perfil-overlay .pf-danger .pf-bt{color:#ff6b7d}#perfil-overlay .pf-danger .pf-bt svg{color:#ff6b7d}
  #perfil-overlay .pf-dd{font-family:var(--pf-sans);font-size:11.5px;color:var(--pf-mut);line-height:1.5;margin-bottom:11px}
  #perfil-overlay .pf-db{width:100%;padding:11px;border-radius:11px;border:1px solid rgba(246,70,93,.45);background:rgba(246,70,93,.08);color:#ff6b7d;font-family:var(--pf-disp);font-weight:700;font-size:13px;cursor:pointer}

  /* ── Estado desconectado ── */
  #perfil-overlay .pf-empty{grid-column:1 / -1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px 24px;gap:14px;min-height:340px}
  #perfil-overlay .pf-empty .pf-logo img{width:170px}
  #perfil-overlay .pf-empty p{font-family:var(--pf-sans);font-size:14px;color:var(--pf-mut);max-width:300px;line-height:1.55;margin:0}

  /* ── Cartel: completa tu perfil ── */
  #perfil-overlay .pf-gate{grid-column:1 / -1;display:flex;flex-direction:column;align-items:center;text-align:center;padding:40px 24px}
  #perfil-overlay .pf-gate-t{font-family:var(--pf-disp);font-weight:800;font-size:20px;color:var(--pf-ink);margin-bottom:6px}
  #perfil-overlay .pf-gate-s{font-size:13px;color:#8a95a3;margin-bottom:20px;line-height:1.5;max-width:300px}
  #perfil-overlay .pf-gate-ava{position:relative;width:92px;height:92px;border-radius:50%;background:linear-gradient(160deg,#2a333f,#151b22);display:grid;place-items:center;cursor:pointer;margin-bottom:8px;overflow:visible;color:#6b7684;border:2px solid var(--pf-gold)}
  #perfil-overlay .pf-gate-ava img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%}
  #perfil-overlay .pf-gate-ava .pf-cam{right:0;bottom:0}
  #perfil-overlay .pf-gate-lbl{font-size:11px;color:#6b7684;margin-bottom:16px}
  #perfil-overlay .pf-gate-inp{width:100%;max-width:300px;background:rgba(11,14,17,.72);border:1px solid #202b37;border-radius:12px;padding:12px 14px;color:var(--pf-ink);font-family:var(--pf-disp);font-size:15px;outline:none;margin-bottom:14px;text-align:center}
  #perfil-overlay .pf-gate-inp:focus{border-color:rgba(232,184,75,.4)}
  #perfil-overlay .pf-gate-btn{width:100%;max-width:300px;padding:13px;border:0;border-radius:12px;background:linear-gradient(180deg,#f7db8d,var(--pf-gold) 55%,#c79426);color:#3a2800;font-family:var(--pf-disp);font-weight:800;font-size:14px;cursor:pointer}
  #perfil-overlay .pf-gate-btn:disabled{opacity:.5;cursor:default}
  #perfil-overlay .pf-gate-msg{font-size:12px;color:#f8b34b;margin-top:10px;min-height:14px}

  /* Menú idioma (fuera del overlay, al body) */
  #pf-idi-menu{position:fixed;z-index:1000010;min-width:184px;padding:6px;display:flex;flex-direction:column;gap:2px;background:linear-gradient(180deg,#1b2027,#0d1117);border:1px solid #C9A84B;border-radius:13px;box-shadow:0 16px 44px rgba(0,0,0,.72)}
  #pf-idi-menu .pf-idi{display:flex;align-items:center;gap:11px;width:100%;padding:11px 12px;border-radius:9px;min-height:46px;cursor:pointer;text-align:left;background:transparent;border:none;color:#b7bdc6}
  #pf-idi-menu .pf-idi:hover{background:rgba(255,255,255,.05)}
  #pf-idi-menu .pf-idi.on{background:rgba(232,184,75,.1);color:#E8B84B}
  #pf-idi-menu .pf-idi i{font-style:normal;font-size:19px;line-height:1}
  #pf-idi-menu .pf-idi b{flex:1;font-family:var(--pf-sans);font-weight:600;font-size:13.5px}
  #pf-idi-menu .pf-idi svg{width:15px;height:15px;flex:0 0 auto;color:#E8B84B}

  /* ── Móvil ── */
  @media(max-width:860px){
    #perfil-overlay{padding:0}
    #perfil-overlay .pf-card{max-width:100%;max-height:100dvh;height:100dvh;border-radius:0;border:none;grid-template-columns:1fr;grid-auto-rows:max-content;overflow-y:auto}
    #perfil-overlay .pf-l{border-right:none;border-bottom:1px solid var(--pf-line);overflow:visible;padding-top:calc(18px + env(safe-area-inset-top,0px))}
    #perfil-overlay .pf-c{overflow:visible}
    #perfil-overlay .pf-r{border-left:none;border-top:1px solid var(--pf-line);padding-top:20px;overflow:visible;padding-bottom:calc(20px + env(safe-area-inset-bottom,0px))}
    #perfil-overlay .pf-nav{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
    #perfil-overlay .pf-nav a{justify-content:center}
    #perfil-overlay .pf-sp{display:none}
    #perfil-overlay .pf-subs{max-height:none}
    #perfil-overlay .pf-h1{font-size:26px}
    #perfil-overlay .pf-bal b{font-size:28px}
  }
  `;
  document.head.appendChild(s);
}

function overlay() {
  let o = $('perfil-overlay');
  if (o) return o;
  o = document.createElement('div');
  o.id = 'perfil-overlay';
  o.innerHTML = `<div class="pf-card" id="pf-card"></div>`;
  document.body.appendChild(o);
  o.addEventListener('click', (e) => { if (e.target === o) cerrar(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
  return o;
}
function cerrar() { const o = $('perfil-overlay'); if (o) o.classList.remove('show'); const m = $('pf-idi-menu'); if (m) m.remove(); }

const LOGO = 'assets/img/cco-full.webp';
const logoSrc = () => { try { return location.pathname.includes('/modules/') ? '../../' + LOGO : LOGO; } catch (_) { return '/' + LOGO; } };
const iconoUser = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>`;
const iconoCam = () => `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
const iconoPen = () => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
const iconoCopy = () => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>`;
const icoSpot = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>`;
const icoAnalysis = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6"/></svg>`;
const icoSwap = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg>`;
const icoShield = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/></svg>`;
const icoClock = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
const icoOut = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 17l5-5-5-5M21 12H9M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8"/></svg>`;
const icoStar = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.2l1-5.8L3.5 9.2l5.9-.9z"/></svg>`;

/* Cartel obligatorio: nombre + foto antes de ver el panel. */
function mostrarCartelPerfil(cuenta, p) {
  const card = $('pf-card'); if (!card) return;
  const fotoActual = p.foto || leerFotoCache(cuenta) || '';
  card.innerHTML = `
  <button class="pf-x" id="pf-x" aria-label="Close">✕</button>
  <div class="pf-gate">
    <div class="pf-gate-t">Complete your profile</div>
    <div class="pf-gate-s">Add a name and a photo to your account to continue.</div>
    <div class="pf-gate-ava" id="pf-gate-ava">${fotoActual ? `<img src="${fotoActual}" alt="">` : iconoUser()}<span class="pf-cam">${iconoCam()}</span><input type="file" id="pf-gate-foto" accept="image/*" style="display:none"></div>
    <div class="pf-gate-lbl">Profile photo</div>
    <input class="pf-gate-inp" id="pf-gate-name" maxlength="10" placeholder="Your name or alias" value="${esc(p.nombre || '')}">
    <button class="pf-gate-btn" id="pf-gate-save" disabled>Save and continue</button>
    <div class="pf-gate-msg" id="pf-gate-msg"></div>
  </div>`;
  $('pf-x').onclick = cerrar;
  let fotoNueva = fotoActual;
  const ava = $('pf-gate-ava'), inpFoto = $('pf-gate-foto'), inpName = $('pf-gate-name'), btn = $('pf-gate-save'), msg = $('pf-gate-msg');
  const validar = () => { btn.disabled = !(inpName.value.trim() && fotoNueva); };
  ava.onclick = () => inpFoto.click();
  inpFoto.onchange = async () => {
    const f = inpFoto.files[0]; if (!f) return;
    try { fotoNueva = await reducirImagen(f); ava.innerHTML = `<img src="${fotoNueva}" alt="">` + `<span class="pf-cam">${iconoCam()}</span>`; ava.appendChild(inpFoto); validar(); }
    catch (_) { msg.textContent = 'Could not read that image.'; }
  };
  inpName.oninput = validar;
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = 'Saving…';
    const nom = inpName.value.trim().slice(0, 10);           // tope de 10 letras
    try {
      await fperfil.guardarPerfil(cuenta, { nombre: nom, foto: fotoNueva });
      try { localStorage.setItem(claveNombre(cuenta), nom); localStorage.setItem(claveFoto(cuenta), fotoNueva); } catch (_) {}
      abrirPerfil();
    } catch (_) { btn.disabled = false; btn.textContent = 'Save and continue'; msg.textContent = 'Something went wrong, try again.'; }
  };
  validar();
}

function avatarHTML(cuenta) {
  const foto = leerFotoCache(cuenta);
  return (foto ? `<img class="pf-ava-img" src="${foto}" alt="">` : iconoUser()) + `<span class="pf-cam">${iconoCam()}</span><input type="file" id="pf-foto-inp" accept="image/*" style="display:none">`;
}
function wireAvatar(cuenta) {
  const av = $('pf-ava'), inp = $('pf-foto-inp');
  if (!av || !inp) return;
  av.onclick = (e) => { e.stopPropagation(); inp.click(); };
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const dataUrl = await reducirImagen(f);
      guardarFoto(cuenta, dataUrl);
      av.innerHTML = `<img class="pf-ava-img" src="${dataUrl}" alt="">` + `<span class="pf-cam">${iconoCam()}</span>`;
      av.appendChild(inp);
    } catch (_) {}
  };
}
function pintarNombre(cuenta) {
  const cont = $('pf-nm'); if (!cont) return;
  const nom = leerNombre(cuenta);
  cont.innerHTML = nom
    ? `<span>${esc(nom)}</span><button class="pf-pen" id="pf-pen" title="Edit name">${iconoPen()}</button>`
    : `<button class="pf-set" id="pf-set">Add a name ${iconoPen()}</button>`;
  const editar = () => {
    cont.innerHTML = `<div class="pf-nmedit"><input id="pf-inp" maxlength="10" value="${esc(nom)}" placeholder="Name"><button id="pf-save">Save</button></div>`;
    const inp = $('pf-inp'); inp.focus(); inp.select();
    const ok = () => { guardarNombre(cuenta, inp.value.trim()); pintarNombre(cuenta); };
    $('pf-save').onclick = ok;
    inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') pintarNombre(cuenta); };
  };
  if ($('pf-pen')) $('pf-pen').onclick = editar;
  if ($('pf-set')) $('pf-set').onclick = editar;
}

export async function abrirPerfil() {
  estilos();
  const o = overlay(); const card = $('pf-card');
  o.classList.add('show');

  const cuenta = wallet.cuentaActual && wallet.cuentaActual();
  if (!cuenta) {
    card.innerHTML = `<button class="pf-x" id="pf-x" aria-label="Close">✕</button>
      <div class="pf-empty"><div class="pf-logo"><img src="${logoSrc()}" alt="DecFreedom"></div>
      <p>Connect your wallet to see your account: balance, subscriptions and permissions.</p></div>`;
    $('pf-x').onclick = cerrar; return;
  }

  card.innerHTML = `<button class="pf-x" id="pf-x" aria-label="Close">✕</button><div class="pf-empty"><span class="pf-sk" style="height:22px;min-width:160px"></span></div>`;
  $('pf-x').onclick = cerrar;
  let P = { nombre: '', foto: '' };
  try { P = await fperfil.leerPerfil(cuenta); } catch (_) {}
  if (!P.nombre || !P.foto) {
    if (P.nombre) { try { localStorage.setItem(claveNombre(cuenta), P.nombre); } catch (_) {} }
    if (P.foto) { try { localStorage.setItem(claveFoto(cuenta), P.foto); } catch (_) {} }
    mostrarCartelPerfil(cuenta, P);
    return;
  }
  try { localStorage.setItem(claveNombre(cuenta), P.nombre); localStorage.setItem(claveFoto(cuenta), P.foto); } catch (_) {}

  const full = (wallet.checksum ? wallet.checksum(cuenta) : cuenta);
  const corto = wallet.abreviar ? wallet.abreviar(cuenta) : (cuenta.slice(0, 6) + '…' + cuenta.slice(-4));

  card.innerHTML = `
  <button class="pf-x" id="pf-x" aria-label="Close">✕</button>

  <aside class="pf-l">
    <div class="pf-logo"><img src="${logoSrc()}" alt="DecFreedom"></div>
    <div class="pf-me">
      <div class="pf-ava" id="pf-ava" title="Change photo">${avatarHTML(cuenta)}</div>
      <div class="pf-nm" id="pf-nm"></div>
      <div class="pf-wa">${corto}</div>
    </div>
    <button class="pf-lang" id="pf-globo" title="Language">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>
      <b id="pf-globo-tx">EN</b> ▾
    </button>
    <div class="pf-navt">Go to</div>
    <nav class="pf-nav">
      <a href="/modules/spot/spot">${icoSpot()}Spot</a>
      <a href="/app?abrir=analisis" data-abrir="analisis">${icoAnalysis()}Analysis</a>
      <a href="/app?abrir=swap" data-abrir="swap">${icoSwap()}Swap</a>
    </nav>
    <div class="pf-sp"></div>
    <div class="pf-balbox"><div class="pf-bal"><b id="pf-bal"><span class="pf-sk"></span></b><span>USDT</span></div></div>
  </aside>

  <main class="pf-c">
    <div class="pf-ey">Your account</div>
    <div class="pf-h1">Wallet</div>
    <div class="pf-addr"><span class="a">${esc(full)}</span><span class="cp" id="pf-copy" title="Copy">${iconoCopy()}</span></div>
    <div class="pf-lab">Your subscriptions <b id="pf-subn"></b></div>
    <div class="pf-subs" id="pf-subs"><div class="pf-sub"><span class="pf-sic">${icoStar()}</span><div class="pf-smid"><div class="pf-st"><span class="pf-sk" style="min-width:120px"></span></div></div></div></div>
    <div class="pf-cbtns">
      <button class="g" id="pf-copy2">Copy address</button>
      <a href="https://bscscan.com/address/${cuenta}" target="_blank" rel="noopener">View on BscScan ↗</a>
    </div>
  </main>

  <aside class="pf-r">
    <div class="pf-box">
      <div class="pf-bt">${icoShield()}Security</div>
      <div id="pf-permisos"><div class="pf-sk" style="height:40px;display:block"></div></div>
    </div>
    <div class="pf-box" id="pf-expbox">
      <div class="pf-bt">${icoClock()}Expiring soon</div>
      <div id="pf-exp"><span class="pf-sk"></span></div>
    </div>
    <div class="pf-box pf-danger">
      <div class="pf-bt">${icoOut()}Session</div>
      <div class="pf-dd">We don't hold your funds. Disconnecting deletes nothing: your money stays in your wallet.</div>
      <button class="pf-db" id="pf-disc">Disconnect wallet</button>
    </div>
  </aside>`;

  $('pf-x').onclick = cerrar;
  wireAvatar(cuenta);
  { const av = $('pf-ava'); const fc = leerFotoCache(cuenta); if (av && fc) { av.innerHTML = `<img class="pf-ava-img" src="${fc}" alt="">` + `<span class="pf-cam">${iconoCam()}</span><input type="file" id="pf-foto-inp" accept="image/*" style="display:none">`; wireAvatar(cuenta); } }
  pintarNombre(cuenta);

  const copiar = async (el) => { try { await navigator.clipboard.writeText(full); if (el) { const t = el.textContent; el.textContent = 'Copied!'; setTimeout(() => { el.textContent = t; }, 1100); } } catch (_) {} };
  if ($('pf-copy')) $('pf-copy').onclick = () => copiar(null);
  if ($('pf-copy2')) $('pf-copy2').onclick = (e) => copiar(e.currentTarget);
  if ($('pf-disc')) $('pf-disc').onclick = async () => { try { await wallet.desconectar(); } catch (_) {} cerrar(); try { location.reload(); } catch (_) {} };

  idiomaGlobo();
  cargarSaldos(cuenta);
  cargarSuscripciones(cuenta);
  cargarPermisos(cuenta);
}

/* ═══════ Saldo total estimado en USD ═══════
   Lee TODAS las monedas conocidas (base + lista oficial de PancakeSwap + WBNB/WBTC + BNB
   nativo) en UN solo Multicall, y las valora (stables=1, BNB/WBNB por oraculo, el resto por
   ticker del espejo de datos, con el precio de referencia de tokens.js como respaldo). */
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';
const SEL_BAL = '0x70a08231'; // balanceOf(address)
const WBNB_ADDR = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const WBTC_ADDR = '0x0555E30da8f98308EdB960aa94C0Db47230d2B9c';
const mapTicker = (s) => { s = (s || '').toUpperCase(); if (s === 'BTCB' || s === 'WBTC') return 'BTC'; if (s === 'WETH') return 'ETH'; if (s === 'WBNB') return 'BNB'; return s; };

async function cargarSaldos(cuenta) {
  const el = $('pf-bal'); if (!el) return;
  try {
    const prov = await elegirRPC();
    const bnbPx = await precioBNB();
    const lista = [], vistos = new Set();
    const add = (sim, address, decimals) => { if (!address) return; const a = address.toLowerCase(); if (vistos.has(a)) return; vistos.add(a); lista.push({ sim, address, decimals }); };
    LISTA_MONEDAS.forEach((m) => { if (m.address) add(m.simbolo, m.address, m.decimals); });
    try { Object.entries(EXTRA).forEach(([k, v]) => add(k, v.address, v.decimals)); } catch (_) {}
    add('WBNB', WBNB_ADDR, 18);
    add('WBTC', WBTC_ADDR, 8);
    const mc = new ethers.Contract(MULTICALL, ['function tryAggregate(bool requireSuccess,(address target,bytes callData)[] calls) view returns ((bool success,bytes returnData)[])'], prov);
    const data = SEL_BAL + cuenta.slice(2).toLowerCase().padStart(64, '0');
    const res = await mc.tryAggregate(false, lista.map((t) => [t.address, data]));
    const bals = res.map((r, i) => { try { if (r[0] && r[1] && r[1] !== '0x') return Number(ethers.formatUnits(BigInt(r[1]), lista[i].decimals)); } catch (_) {} return 0; });
    let total = 0;
    try { total += Number(ethers.formatEther(await prov.getBalance(cuenta))) * bnbPx; } catch (_) {}
    const px = {};
    await Promise.all(lista.map(async (t, i) => {
      if (bals[i] <= 0 || esStable(t.sim) || t.sim === 'WBNB') return;
      const tk = mapTicker(t.sim);
      if (px[tk] === undefined) px[tk] = await precioTicker(tk);
    }));
    lista.forEach((t, i) => {
      const b = bals[i]; if (b <= 0) return;
      let p;
      if (esStable(t.sim)) p = 1;
      else if (t.sim === 'WBNB') p = bnbPx;
      else { p = px[mapTicker(t.sim)] || 0; if (!p) { const ref = LISTA_MONEDAS.find((m) => m.simbolo === t.sim); p = ref ? Number(ref.precioUSD || 0) : 0; } }
      total += b * p;
    });
    el.textContent = '$' + num(total, 2);
  } catch (_) {
    // Respaldo si el Multicall falla (tipico en el navegador de algunas wallets): monedas base
    // + WBNB + WBTC leidas directo con eth_call. Antes el respaldo omitia WBNB, por eso el saldo
    // aparecia incompleto (p.ej. solo BNB y USDT). Ahora WBNB/WBTC nunca se pierden.
    try {
      const prov = await elegirRPC();
      const [saldos, bnbPx] = await Promise.all([wallet.saldosTodas(cuenta), precioBNB()]);
      let total = 0;
      for (const m of LISTA_MONEDAS) { const b = Number(saldos[m.id] || 0); if (!b) continue; let p; if (esStable(m.simbolo)) p = 1; else if (m.id === 'BNB') p = bnbPx; else { p = await precioTicker(mapTicker(m.simbolo)); if (!p) p = Number(m.precioUSD || 0); } total += b * p; }
      const data = SEL_BAL + cuenta.slice(2).toLowerCase().padStart(64, '0');
      const leer = async (addr, dec) => { try { const r = await prov.call({ to: addr, data }); return (r && r !== '0x') ? Number(ethers.formatUnits(BigInt(r), dec)) : 0; } catch (_) { return 0; } };
      const wb = await leer(WBNB_ADDR, 18); if (wb > 0) total += wb * bnbPx;
      const wbtc = await leer(WBTC_ADDR, 8); if (wbtc > 0) { const pb = await precioTicker('BTC'); total += wbtc * (pb || 0); }
      el.textContent = '$' + num(total, 2);
    } catch (__) { el.textContent = '$0.00'; }
  }
}

/* ═══════ Suscripciones (el pase que abre las herramientas) ═══════ */
function barraDias(d) { const w = Math.max(4, Math.min(100, Math.round((d / 30) * 100))); return `<div class="pf-sbar"><i class="${d <= 7 ? 'warn' : ''}" style="width:${w}%"></i></div>`; }
async function cargarSuscripciones(cuenta) {
  const cont = $('pf-subs'), n = $('pf-subn'), exp = $('pf-exp'), expbox = $('pf-expbox');
  if (!cont) return;
  let hasta = 0;
  try { hasta = await pagadoHasta(cuenta); } catch (_) {}
  const ahora = Math.floor(Date.now() / 1000);
  const dias = hasta > ahora ? Math.ceil((hasta - ahora) / 86400) : 0;

  if (dias > 0) {
    if (n) n.textContent = '1 active';
    cont.innerHTML = `
      <div class="pf-sub">
        <span class="pf-sic">${icoStar()}</span>
        <div class="pf-smid"><div class="pf-st">Pro access</div><div class="pf-ss">All analysis tools</div>${barraDias(dias)}</div>
        <div class="pf-sd">${dias}<small>days</small></div>
      </div>`;
    if (exp) exp.innerHTML = `<div class="pf-rtop"><div class="pf-rt">Pro access <small${dias > 7 ? ' class="ok"' : ''}>expires in ${dias} day${dias === 1 ? '' : 's'}</small></div><button class="pf-rb" id="pf-renew">Renew</button></div>`;
  } else {
    if (n) n.textContent = '';
    cont.innerHTML = `<div class="pf-nosub">You have no active subscription.<br>The Pro pass unlocks all the analysis tools.<button id="pf-sub-get">Get Pro access</button></div>`;
    if (expbox) expbox.style.display = 'none';
  }
  const renovar = async (btn) => {
    if (btn) { btn.disabled = true; btn.textContent = 'Confirm…'; }
    try { await gb.suscribir(); setTimeout(() => cargarSuscripciones(cuenta), 1500); }
    catch (e) { if (btn) { btn.disabled = false; btn.textContent = 'Renew'; } console.warn('[DecFreedom] renovar:', e); }
  };
  if ($('pf-renew')) $('pf-renew').onclick = (e) => renovar(e.currentTarget);
  if ($('pf-sub-get')) $('pf-sub-get').onclick = (e) => renovar(e.currentTarget);
}

/* ═══════ Seguridad: permisos (allowances) abiertos ═══════ */
async function cargarPermisos(cuenta) {
  const box = $('pf-permisos'); if (!box || !cuenta) return;
  let saldos = {};
  try { saldos = await wallet.saldosTodas(cuenta); } catch (_) {}
  // Revisamos los tokens que el usuario de verdad tiene (los relevantes).
  const toks = LISTA_MONEDAS.filter((m) => m.address && Number(saldos[m.id] || 0) > 0).slice(0, 8);
  const filas = [];
  for (const m of toks) {
    let bot = 0n, swap = 0n;
    try { bot = await gb.allowance(m.address, cuenta); } catch (_) {}
    try { swap = await gb.allowanceSwap(m.address, cuenta); } catch (_) {}
    if (bot > 0n) filas.push({ d: m.address, sim: m.simbolo, quien: 'trading', fn: 'revocarToken' });
    if (swap > 0n) filas.push({ d: m.address, sim: m.simbolo, quien: 'Swap', fn: 'revocarSwap' });
  }
  if (filas.length === 0) { box.innerHTML = `<div class="pf-okln">✓ No open allowances. Your money moves only if you sign.</div>`; return; }
  box.innerHTML = filas.map((x, i) => `
    <div class="pf-perm"><div class="pl"><b>${esc(x.sim)}</b><span>open allowance · for ${x.quien}</span></div><button class="q" data-rev="${i}">revoke</button></div>`).join('')
    + `<div class="pf-okln" style="margin-top:6px">Cut off any contract in one click.</div>`;
  box.querySelectorAll('[data-rev]').forEach((b) => b.onclick = async () => {
    const x = filas[Number(b.dataset.rev)];
    b.disabled = true; b.textContent = 'sign…';
    try { await gb[x.fn](x.d); b.textContent = 'done'; setTimeout(() => cargarPermisos(cuenta), 1400); }
    catch (e) { b.disabled = false; b.textContent = 'revoke'; console.warn('[DecFreedom] revoke:', e); }
  });
}

/* ═══════ Idioma ═══════ */
function idiomaGlobo() {
  const bot = $('pf-globo'); if (!bot) return;
  (async () => {
    try {
      const idi = await import('./idioma.js?v=178');
      const tx = $('pf-globo-tx');
      if (tx) tx.textContent = idi.idiomaActual().toUpperCase();
      bot.onclick = (ev) => {
        ev.stopPropagation();
        const prev = $('pf-idi-menu'); if (prev) { prev.remove(); return; }
        const m = document.createElement('div');
        m.id = 'pf-idi-menu';
        const hoy = idi.idiomaActual();
        m.innerHTML = idi.IDIOMAS.map((x) => `
          <button class="pf-idi ${x.id === hoy ? 'on' : ''}" data-idi="${x.id}"><i>${x.bandera}</i><b>${x.nombre}</b>
          ${x.id === hoy ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="m20 6-11 11-5-5"/></svg>' : ''}</button>`).join('');
        document.body.appendChild(m);
        const r = bot.getBoundingClientRect();
        const ancho = m.offsetWidth || 184;
        m.style.left = Math.max(8, Math.min(window.innerWidth - ancho - 8, r.left)) + 'px';
        m.style.top = (r.bottom + 8) + 'px';
        m.addEventListener('click', (e2) => e2.stopPropagation());
        m.querySelectorAll('[data-idi]').forEach((b) => b.onclick = () => { const id = b.dataset.idi; m.remove(); if (tx) tx.textContent = id.toUpperCase(); idi.cambiarIdioma(id); });
        setTimeout(() => document.addEventListener('click', () => { const x = $('pf-idi-menu'); if (x) x.remove(); }, { once: true }), 10);
      };
    } catch (_) { bot.style.display = 'none'; }
  })();
}
