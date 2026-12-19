/* assets/js/aviso-impacto.js · Aviso inteligente de IMPACTO DE PRECIO (liquidez baja) antes de operar.
 *
 * Lo muestra contrato.js (Spot 2.0) justo antes de pedir la firma, SOLO cuando el impacto medido on chain
 * por el propio contrato (impacto()) es un desastre: UMBRAL_BPS o mas (150 = 1,5 %). En monedas liquidas nunca
 * aparece. Como vive dentro de contrato.js, sale igual en Spot, en el movil y en TODAS las secciones de Analisis
 * que compran o venden desde la grafica.
 *
 * Habla el Bot 5 (el analista): avatar en la esquina superior izquierda, texto que se escribe solo, entrada
 * animada, responsive. Dos botones: continuar o no mostrar mas PARA ESA MONEDA (localStorage, por moneda).
 * Devuelve una promesa: true = seguir con la operacion, false = cancelar.
 *
 *   await avisoImpacto({ coin:'PEPE', tipo:'compra'|'venta'|'short', impactoPct:3.4, precioFill, precioMercado,
 *                        precioEntrada, montoIn, salida, simIn:'USDT', simOut:'PEPE' })
 */
export const UMBRAL_BPS = 150;          // 1,5 %: por debajo no se molesta al usuario
const AVATAR = new URL('../img/file_4-sellada.webp', import.meta.url).href;
const KEY = (coin) => 'df-aviso-impacto-off:' + String(coin || '').toUpperCase();

export function avisoSilenciado(coin) { try { return localStorage.getItem(KEY(coin)) === '1'; } catch (_) { return false; } }
export function silenciarAviso(coin) { try { localStorage.setItem(KEY(coin), '1'); } catch (_) {} }
export function reactivarAviso(coin) { try { localStorage.removeItem(KEY(coin)); } catch (_) {} }

const CSS = `
.aim-bg{position:fixed;inset:0;z-index:70000;background:rgba(5,8,12,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);
  display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .22s ease}
.aim-bg.on{opacity:1}
.aim-card{position:relative;width:min(440px,100%);background:linear-gradient(180deg,#161b22,#0f1318);border:1px solid #2b3139;
  border-radius:16px;padding:18px 18px 16px 18px;color:#e8ecf2;font-family:var(--sans,system-ui,sans-serif);
  box-shadow:0 24px 60px rgba(0,0,0,.55),0 0 0 1px rgba(232,184,75,.08),0 0 40px rgba(232,184,75,.07);
  transform:translateY(18px) scale(.96);opacity:0;transition:transform .32s cubic-bezier(.2,.9,.3,1.2),opacity .25s ease}
.aim-bg.on .aim-card{transform:none;opacity:1}
.aim-card::before{content:'';position:absolute;inset:-1px;border-radius:17px;padding:1px;pointer-events:none;
  background:linear-gradient(135deg,rgba(232,184,75,.55),transparent 40%,transparent 60%,rgba(255,91,110,.35));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.aim-head{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.aim-ava{width:52px;height:52px;border-radius:50%;flex:0 0 52px;object-fit:cover;box-shadow:0 0 0 2px rgba(232,184,75,.5),0 0 18px rgba(232,184,75,.25);
  animation:aim-pop .5s cubic-bezier(.2,.9,.3,1.3) both}
.aim-who{display:flex;flex-direction:column;gap:2px;min-width:0}
.aim-who b{font-size:13px;letter-spacing:.3px}
.aim-who span{font-family:var(--mono,monospace);font-size:9.5px;color:#E8B84B;letter-spacing:1.2px;text-transform:uppercase}
.aim-tag{margin-left:auto;font-family:var(--mono,monospace);font-size:10px;padding:4px 8px;border-radius:999px;
  background:rgba(255,91,110,.12);color:#ff8a94;border:1px solid rgba(255,91,110,.35);white-space:nowrap;flex:0 0 auto}
.aim-txt{font-size:13.5px;line-height:1.5;min-height:3.2em;color:#d7dde6;white-space:pre-wrap}
.aim-txt b{color:#fff}
.aim-txt .mal{color:#ff8a94;font-weight:700}
.aim-txt .ok{color:#2ee86a;font-weight:700}
.aim-cur{display:inline-block;width:7px;height:1.05em;vertical-align:-2px;margin-left:1px;background:#E8B84B;border-radius:1px;animation:aim-blink .9s steps(2) infinite}
.aim-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 4px 0;opacity:0;transform:translateY(6px);transition:opacity .3s,transform .3s}
.aim-grid.on{opacity:1;transform:none}
.aim-kv{background:#0b0e12;border:1px solid #1c2127;border-radius:10px;padding:8px 10px;min-width:0}
.aim-kv i{display:block;font-style:normal;font-family:var(--mono,monospace);font-size:9px;color:#7d8794;letter-spacing:.8px;text-transform:uppercase;margin-bottom:3px}
.aim-kv b{font-family:var(--mono,monospace);font-size:13px;color:#eaecef;word-break:break-all}
.aim-kv.rec b{color:#E8B84B}
.aim-kv.mal b{color:#ff8a94}
.aim-btns{display:flex;gap:10px;margin-top:14px;opacity:0;transition:opacity .3s}
.aim-btns.on{opacity:1}
.aim-btn{flex:1;border-radius:10px;padding:11px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;border:1px solid #2b3139;background:#1c2127;color:#e8ecf2;transition:transform .08s,filter .15s}
.aim-btn:hover{filter:brightness(1.12)} .aim-btn:active{transform:scale(.97)}
.aim-btn.go{background:linear-gradient(180deg,#E8B84B,#C9A84B);color:#1a1405;border-color:transparent}
.aim-off{display:block;width:100%;margin-top:10px;background:none;border:0;color:#7d8794;font:inherit;font-size:11.5px;cursor:pointer;text-decoration:underline dotted;opacity:0;transition:opacity .3s}
.aim-off.on{opacity:1} .aim-off:hover{color:#b7bdc6}
@keyframes aim-pop{from{transform:scale(.4) rotate(-12deg);opacity:0}to{transform:none;opacity:1}}
@keyframes aim-blink{to{visibility:hidden}}
@media (max-width:480px){
  .aim-bg{align-items:flex-end;padding:10px}
  .aim-card{padding:16px 14px 14px 14px;border-radius:14px}
  .aim-grid{grid-template-columns:1fr 1fr}
  .aim-btns{flex-direction:column;gap:10px}
  .aim-btn{padding:13px 10px;font-size:14px}
}
@media (prefers-reduced-motion:reduce){.aim-card,.aim-bg,.aim-ava,.aim-grid,.aim-btns{transition:none;animation:none}}`;

function css() { if (document.getElementById('aim-css')) return; const s = document.createElement('style'); s.id = 'aim-css'; s.textContent = CSS; document.head.appendChild(s); }

/* Precio con los decimales que hagan falta (monedas de 0,00000x tambien). */
export function fmtPx(v) {
  v = Number(v); if (!(v > 0) || !isFinite(v)) return '—';
  if (v >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (v >= 1) return v.toFixed(4).replace(/\.?0+$/, '');
  const d = Math.min(12, Math.max(4, Math.ceil(-Math.log10(v)) + 3));
  return v.toFixed(d).replace(/\.?0+$/, '');
}
const fmtPct = (p) => (Math.round(p * 10) / 10).toFixed(1) + '%';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Texto del bot, corto y util. Marcado: **negrita**, !!malo!!, ++bueno++ */
function guion(o) {
  const coin = o.coin, imp = fmtPct(o.impactoPct);
  if (o.tipo === 'venta') {
    const sub = (o.precioEntrada > 0 && o.precioFill > 0) ? (o.precioFill / o.precioEntrada - 1) * 100 : null;
    const vsEntrada = sub == null ? '' : (sub < 0 ? ` That is !!${fmtPct(Math.abs(sub))} below!! your entry.` : ` That is ++${fmtPct(sub)} above++ your entry.`);
    return `Heads up. ${coin} has thin on-chain liquidity right now: selling this size moves the pool !!${imp}!! against you, before the order even fills.` +
      ` You would exit near **${fmtPx(o.precioFill)}**.${vsEntrada}` +
      ` This is the coin's pool, not the platform. To leave without that hit, the market would need to trade at about **${fmtPx(o.recomendado)}** or higher.`;
  }
  if (o.tipo === 'short') {
    return `Heads up. ${coin} has thin on-chain liquidity right now: the quote that sets your entry is !!${imp}!! off the fair price.` +
      ` Your short would start near **${fmtPx(o.precioFill)}**, so the coin must drop below about **${fmtPx(o.recomendado)}** before you are in profit.` +
      ` This is the coin's pool, not the platform.`;
  }
  return `Heads up. ${coin} has thin on-chain liquidity right now: buying this size pushes the price !!${imp}!! before your order fills.` +
    ` You would get in near **${fmtPx(o.precioFill)}** and start about !!${imp} down!!.` +
    ` This is the coin's pool, not the platform. To exit with no loss you would need to sell above about **${fmtPx(o.recomendado)}**; for a gain, higher than that.`;
}
function aHtml(t) {
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/!!(.+?)!!/g, '<span class="mal">$1</span>').replace(/\+\+(.+?)\+\+/g, '<span class="ok">$1</span>');
}

/* Efecto de escritura sobre HTML ya marcado: se escribe el texto plano y se reaplica el marcado en cada paso. */
function escribir(el, texto, ms, listo) {
  let i = 0; const total = texto.length; const cur = '<span class="aim-cur"></span>';
  const rapido = matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (rapido) { el.innerHTML = aHtml(texto); listo(); return () => {}; }
  let parado = false;
  const paso = () => {
    if (parado) return;
    i = Math.min(total, i + (texto[i] === ' ' ? 2 : 1));
    el.innerHTML = aHtml(texto.slice(0, i)) + (i < total ? cur : '');
    if (i < total) setTimeout(paso, /[.!?]/.test(texto[i - 1]) ? ms * 9 : ms); else listo();
  };
  paso();
  return () => { parado = true; el.innerHTML = aHtml(texto); listo(); };
}

export function avisoImpacto(o) {
  return new Promise((res) => {
    css();
    const coin = String(o.coin || 'this coin').toUpperCase();
    const datos = { ...o, coin };
    const bg = document.createElement('div'); bg.className = 'aim-bg';
    const etqFill = o.tipo === 'venta' ? 'You would sell at' : (o.tipo === 'short' ? 'Entry would be' : 'You would buy at');
    const etqRec = o.tipo === 'venta' ? 'Sell above' : (o.tipo === 'short' ? 'Profit below' : 'Break even above');
    bg.innerHTML = `
      <div class="aim-card" role="dialog" aria-modal="true" aria-label="Low liquidity warning">
        <div class="aim-head">
          <img class="aim-ava" src="${AVATAR}" alt="" onerror="this.style.display='none'">
          <div class="aim-who"><b>Bot 5</b><span>Liquidity check</span></div>
          <div class="aim-tag">impact ${esc(fmtPct(o.impactoPct))}</div>
        </div>
        <div class="aim-txt"></div>
        <div class="aim-grid">
          <div class="aim-kv mal"><i>${etqFill}</i><b>${esc(fmtPx(o.precioFill))}</b></div>
          <div class="aim-kv"><i>Market price</i><b>${esc(fmtPx(o.precioMercado))}</b></div>
          <div class="aim-kv rec"><i>${etqRec}</i><b>${esc(fmtPx(o.recomendado))}</b></div>
          <div class="aim-kv"><i>Immediate hit</i><b>${esc(fmtPct(o.impactoPct))}</b></div>
        </div>
        <div class="aim-btns">
          <button class="aim-btn" type="button" data-a="no">Cancel</button>
          <button class="aim-btn go" type="button" data-a="ok">Trade anyway</button>
        </div>
        <button class="aim-off" type="button">Don't show this again for ${esc(coin)}</button>
      </div>`;
    document.body.appendChild(bg);
    requestAnimationFrame(() => requestAnimationFrame(() => bg.classList.add('on')));
    const txt = bg.querySelector('.aim-txt'), grid = bg.querySelector('.aim-grid'), btns = bg.querySelector('.aim-btns'), off = bg.querySelector('.aim-off');
    let fin = false;
    const cerrar = (v) => { if (fin) return; fin = true; bg.classList.remove('on'); setTimeout(() => bg.remove(), 240); document.removeEventListener('keydown', tecla); res(v); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(false); };
    document.addEventListener('keydown', tecla);
    const mostrarResto = () => { grid.classList.add('on'); btns.classList.add('on'); off.classList.add('on'); };
    const saltar = escribir(txt, guion(datos), 14, mostrarResto);
    txt.addEventListener('click', saltar);                    // un toque en el texto lo completa
    bg.querySelector('.aim-off').addEventListener('click', () => { silenciarAviso(coin); cerrar(true); });   // silencia PARA ESA MONEDA y sigue
    bg.querySelector('[data-a="no"]').addEventListener('click', () => cerrar(false));
    bg.querySelector('[data-a="ok"]').addEventListener('click', () => cerrar(true));
    bg.addEventListener('click', (e) => { if (e.target === bg) cerrar(false); });
  });
}
