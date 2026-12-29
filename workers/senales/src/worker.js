/* decfreedom-senales — almacén de señales de los traders con licencia (Cloudflare Worker + KV).
   Reglas (28 dic 2026):
   · El worker NUNCA mueve dinero ni custodia nada: solo guarda y entrega texto. El cobro es on-chain (Senales v2).
   · Publicar: el trader firma UN mensaje (EIP-191, sin gas) con el hash de la señal; el worker comprueba la firma y
     que la wallet tiene licencia vigente en el contrato (licenciaValida) y guarda la señal en KV.
   · Leer: la parte pública (activo, lado, hora, estado, título) la ve todo el mundo. Entrada, stop, objetivo, texto e
     imagen solo con acceso: el seguidor firma UNA vez una sesión de 30 días ("login") y el worker pregunta al
     contrato tieneAcceso / tieneAccesoSenal. Cuando la señal se resuelve, sus niveles pasan a ser públicos (track
     record verificable). El analista ve siempre las suyas; los owners del contrato ven todo.
   · Cron cada 5 min: puntúa las señales de cripto contra velas reales de Binance Spot (espejo data-api.binance.vision):
     llenado, stop, objetivo o caducidad. Misma regla que las señales de la casa: 1 por ganada, 1 por perdida.
   Config (bindings): KV = SENALES_KV · vars: RPC (BSC), CONTRATO (proxy Senales), ORIGENES (CORS). */
import { verifyMessage, keccakHex, getAddress, isAddress, llamarBool } from './evm.js';


const FIRMAS = { licenciaValida: 'licenciaValida(address)', tieneAcceso: 'tieneAcceso(address,address)', tieneAccesoSenal: 'tieneAccesoSenal(address,address,bytes32)', esOwner: 'esOwner(address)' };
const SESION_DIAS = 30, MAX_IMG = 400 * 1024, MAX_TXT = 1200, MAX_TTL_H = 24 * 14, IDX_MAX = 400;
const LADOS = new Set(['Long', 'Short']);
const json = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const cors = (req, env) => {
  const o = req.headers.get('origin') || ''; const ok = (env.ORIGENES || '').split(',').map((s) => s.trim()).filter(Boolean);
  const permitido = ok.length === 0 || ok.includes(o) || ok.some((p) => p.endsWith('*') && o.startsWith(p.slice(0, -1)));
  return { 'access-control-allow-origin': permitido ? (o || '*') : 'null', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-df-auth', 'access-control-max-age': '86400', vary: 'origin' };
};
const leer = (env, fn, args) => llamarBool(env.RPC || 'https://bsc-dataseed.bnbchain.org', env.CONTRATO, FIRMAS[fn], args);

/* Canonicaliza (claves ordenadas, sin img) y devuelve el hash que firma el trader y que se sella on-chain. */
export function hashSenal(p) {
  const base = {}; for (const k of Object.keys(p).sort()) if (k !== 'img' && k !== 'firma' && p[k] !== undefined && p[k] !== null && p[k] !== '') base[k] = p[k];
  if (p.img) base.imgHash = keccakHex(p.img);
  return keccakHex(JSON.stringify(base));
}
export const MSG_PUBLICAR = (hash) => `DecFreedom Signals · publish v1\n${hash}`;
export const MSG_SESION = (wallet, exp) => `DecFreedom Signals · sign in\nwallet: ${wallet}\nvalid until: ${exp}\n\nThis signature only proves you own this wallet. It costs nothing and moves no funds.`;

/* ¿Quién pide? Cabecera x-df-auth = wallet.exp.firma (firma del MSG_SESION). Devuelve la wallet (checksum) o ''. */
async function quien(req) {
  const h = req.headers.get('x-df-auth') || ''; const [w, exp, sig] = h.split('.');
  if (!w || !exp || !sig || !isAddress(w)) return '';
  const e = Number(exp); if (!(e > Date.now())) return '';
  try { const ok = await verifyMessage({ address: w, message: MSG_SESION(getAddress(w), new Date(e).toISOString()), signature: sig }); return ok ? getAddress(w) : ''; } catch (_) { return ''; }
}
/* Acceso de una wallet a una señal (con caché corta en KV para no machacar el RPC). */
async function tieneAcceso(env, wallet, s) {
  if (!wallet) return false;
  if (wallet.toLowerCase() === s.trader.toLowerCase()) return true;
  const ck = `acc:${wallet.toLowerCase()}:${s.trader.toLowerCase()}`;
  const c = await env.SENALES_KV.get(ck); if (c === '1') return true;
  try {
    if (await leer(env, 'esOwner', [wallet])) { await env.SENALES_KV.put(ck, '1', { expirationTtl: 300 }); return true; }
    if (await leer(env, 'tieneAcceso', [wallet, s.trader])) { await env.SENALES_KV.put(ck, '1', { expirationTtl: 120 }); return true; }
    if (await leer(env, 'tieneAccesoSenal', [wallet, s.trader, s.hash])) return true;
  } catch (_) {}
  return false;
}
const resuelta = (s) => ['won', 'lost', 'expired', 'cancelled'].includes(s.estado);
/* Vista de una señal: pública o completa. */
function vista(s, completa) {
  const pub = { id: s.id, hash: s.hash, trader: s.trader, t: s.t, asset: s.asset, mk: s.mk, side: s.side, lev: s.lev, tf: s.tf, modo: s.modo, ttlH: s.ttlH, title: s.title, estado: s.estado, tFin: s.tFin || null, tFill: s.tFill || null, pnlR: s.pnlR ?? null, sellado: !!s.sellado, bloqueada: !completa && !resuelta(s) };
  if (completa || resuelta(s)) Object.assign(pub, { e: s.e, sl: s.sl, tp: s.tp, text: s.text, img: completa ? (s.img || '') : '' });
  return pub;
}
async function listar(env, trader) {
  const idx = JSON.parse((await env.SENALES_KV.get(trader ? `idx:${trader.toLowerCase()}` : 'idx:all')) || '[]');
  const out = []; for (const id of idx) { const v = await env.SENALES_KV.get(`s:${id}`, 'json'); if (v) out.push(v); }
  return out;
}
async function guardar(env, s) {
  await env.SENALES_KV.put(`s:${s.id}`, JSON.stringify(s));
  for (const k of [`idx:${s.trader.toLowerCase()}`, 'idx:all']) {
    const idx = JSON.parse((await env.SENALES_KV.get(k)) || '[]'); if (!idx.includes(s.id)) { idx.unshift(s.id); if (idx.length > IDX_MAX) idx.length = IDX_MAX; await env.SENALES_KV.put(k, JSON.stringify(idx)); }
  }
}
const num = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : null; };

async function publicar(req, env, h) {
  let b; try { b = await req.json(); } catch (_) { return json({ ok: false, error: 'json' }, 400, h); }
  const p = b.senal || {}; const firma = b.firma; const trader = p.trader;
  if (!trader || !isAddress(trader)) return json({ ok: false, error: 'wallet' }, 400, h);
  if (!LADOS.has(p.side)) return json({ ok: false, error: 'side' }, 400, h);
  if (!p.asset || String(p.asset).length > 24) return json({ ok: false, error: 'asset' }, 400, h);
  const e = num(p.e), sl = num(p.sl), tp = num(p.tp); if (!e || !sl || !tp) return json({ ok: false, error: 'niveles' }, 400, h);
  if ((p.side === 'Long' && !(sl < e && tp > e)) || (p.side === 'Short' && !(sl > e && tp < e))) return json({ ok: false, error: 'niveles_lado' }, 400, h);
  const ttlH = Math.min(MAX_TTL_H, Math.max(1, Number(p.ttlH) || 24));
  if (p.img && (typeof p.img !== 'string' || !p.img.startsWith('data:image/') || p.img.length > MAX_IMG)) return json({ ok: false, error: 'img' }, 400, h);
  const t = Date.now();
  const s = { v: 1, trader: getAddress(trader), t, asset: String(p.asset).toUpperCase(), mk: String(p.mk || 'crypto').slice(0, 12), side: p.side, lev: String(p.lev || '1x').slice(0, 6), tf: String(p.tf || '').slice(0, 4), modo: p.modo === 'market' ? 'market' : 'limit', e, sl, tp, ttlH, title: String(p.title || '').slice(0, 120), text: String(p.text || '').slice(0, MAX_TXT), img: p.img || '' };
  // el hash se calcula sobre lo que firmó el trader (sin t ni estado del servidor): mismo cálculo en el front
  const firmado = { trader: s.trader, asset: s.asset, mk: s.mk, side: s.side, lev: s.lev, tf: s.tf, modo: s.modo, e: s.e, sl: s.sl, tp: s.tp, ttlH: s.ttlH, title: s.title, text: s.text, img: s.img, nonce: String(p.nonce || '') };
  s.hash = hashSenal(firmado); s.nonce = firmado.nonce;
  try { if (!(await verifyMessage({ address: s.trader, message: MSG_PUBLICAR(s.hash), signature: firma }))) return json({ ok: false, error: 'firma' }, 401, h); } catch (_) { return json({ ok: false, error: 'firma' }, 401, h); }
  try { if (!(await leer(env, 'licenciaValida', [s.trader]))) return json({ ok: false, error: 'licencia' }, 403, h); } catch (_) { return json({ ok: false, error: 'rpc' }, 502, h); }
  if (await env.SENALES_KV.get(`h:${s.hash}`)) return json({ ok: false, error: 'repetida' }, 409, h);
  s.id = `${s.trader.toLowerCase()}:${t}`; s.estado = s.modo === 'market' ? 'active' : 'pending'; if (s.modo === 'market') s.tFill = t;
  await guardar(env, s); await env.SENALES_KV.put(`h:${s.hash}`, s.id);
  return json({ ok: true, id: s.id, hash: s.hash, t }, 200, h);
}
async function sellado(req, env, h) {
  // el front avisa de que la señal quedó sellada on-chain (tx del trader); solo la marca, no la cambia
  let b; try { b = await req.json(); } catch (_) { return json({ ok: false }, 400, h); }
  const s = await env.SENALES_KV.get(`s:${b.id}`, 'json'); if (!s) return json({ ok: false, error: 'no' }, 404, h);
  const w = await quien(req); if (!w || w.toLowerCase() !== s.trader.toLowerCase()) return json({ ok: false, error: 'auth' }, 401, h);
  s.sellado = true; s.txSello = String(b.tx || '').slice(0, 80); await guardar(env, s); return json({ ok: true }, 200, h);
}
async function cancelar(req, env, h) {
  let b; try { b = await req.json(); } catch (_) { return json({ ok: false }, 400, h); }
  const s = await env.SENALES_KV.get(`s:${b.id}`, 'json'); if (!s) return json({ ok: false, error: 'no' }, 404, h);
  const w = await quien(req); if (!w || w.toLowerCase() !== s.trader.toLowerCase()) return json({ ok: false, error: 'auth' }, 401, h);
  if (resuelta(s)) return json({ ok: false, error: 'resuelta' }, 409, h);
  s.estado = 'cancelled'; s.tFin = Date.now(); await guardar(env, s); return json({ ok: true }, 200, h);
}

/* ───── analistas de la casa: se CALCULAN fuera (GitHub Actions, sin límite de CPU) y aquí SOLO se guardan
   y se bloquean. El motor es demasiado pesado (≈300 ms) para el cron del plan gratis (límite 10 ms de CPU),
   así que el worker no calcula nada: recibe el resultado ya hecho y aplica el mismo candado que a los traders. */
const MAX_CASA = 3 * 1024 * 1024;   // blob de 6 analistas SIN velas (datos públicos pesados: el front las baja aparte)
const CAMPOS_CASA_PUB = ['id', 'n', 'ini', 'coin', 'sym', 'iv', 'setup', 'estrategia', 'color', 'foto', 'won', 'lost', 'puntuadas', 'hit', 'rSemana', 'saldo0', 'saldo', 'pnlSemana', 'pnlHoy', 'ultimo', 'velas', 'pruebas', 'addr'];
/* Una señal de la casa: completa (pagó / owner / ya resuelta → track record verificable) o solo el gancho. */
function senalCasaVista(s, completa) {
  if (completa || resuelta(s)) return s;
  return { t: s.t, tFill: s.tFill || null, tFin: s.tFin || null, lado: s.lado, iv: s.iv, estado: s.estado, coin: s.coin, analista: s.analista, setup: s.setup, rrb: s.rrb, lev: s.lev, pub: s.pub ?? null, pnl: s.pnl ?? 0, bloqueada: true };
}
function analistaCasaVista(a, completa) {
  const o = {}; for (const k of CAMPOS_CASA_PUB) if (a[k] !== undefined) o[k] = a[k];
  o.casa = true; o.bloqueada = !completa;
  o['señales'] = (a['señales'] || []).map((s) => senalCasaVista(s, completa));
  o.previas = (a.previas || []).map((s) => senalCasaVista(s, completa));
  o.mira = completa ? (a.mira || null) : (a.mira ? { estado: a.mira.estado } : null);   // la vigilancia (próximo nivel) también es de pago
  return o;
}
/* ¿La wallet tiene acceso a un analista de la casa? (esOwner o suscripción vigente en el contrato; caché corta.) */
async function accesoAnalista(env, wallet, addr) {
  if (!wallet || !addr) return false;
  const ck = `acc:${wallet.toLowerCase()}:${addr.toLowerCase()}`;
  const c = await env.SENALES_KV.get(ck); if (c === '1') return true;
  try {
    if (await leer(env, 'esOwner', [wallet])) { await env.SENALES_KV.put(ck, '1', { expirationTtl: 300 }); return true; }
    if (await leer(env, 'tieneAcceso', [wallet, addr])) { await env.SENALES_KV.put(ck, '1', { expirationTtl: 120 }); return true; }
  } catch (_) {}
  return false;
}
/* Ingesta desde GitHub Actions (autenticada con CLAVE_CRON). Guarda el blob ya calculado, sin velas. */
async function ingestCasa(req, env, h) {
  let b; try { b = await req.json(); } catch (_) { return json({ ok: false, error: 'json' }, 400, h); }
  const arr = b && b.analistas; if (!Array.isArray(arr) || !arr.length) return json({ ok: false, error: 'vacio' }, 400, h);
  for (const a of arr) {
    if (!a || !a.addr || !isAddress(a.addr)) return json({ ok: false, error: 'addr' }, 400, h);
    a.addr = getAddress(a.addr); if (a.mira) delete a.mira.velas;   // la vigilancia trae velas: fuera (el front las baja aparte)
  }
  const blob = JSON.stringify({ ts: Date.now(), analistas: arr });
  if (blob.length > MAX_CASA) return json({ ok: false, error: 'grande', bytes: blob.length }, 413, h);
  await env.SENALES_KV.put('casa:all', blob);
  return json({ ok: true, n: arr.length, bytes: blob.length, ts: Date.now() }, 200, h);
}
/* Lectura pública: cada analista llega completo o con el gancho según el acceso de quien pregunta. */
async function serveCasa(req, env, h) {
  const blob = await env.SENALES_KV.get('casa:all'); if (!blob) return json({ ok: true, ts: 0, analistas: [] }, 200, h);
  const data = JSON.parse(blob); const w = await quien(req); const cache = {}; const out = [];
  for (const a of data.analistas) { const k = a.addr.toLowerCase(); if (cache[k] === undefined) cache[k] = w ? await accesoAnalista(env, w, a.addr) : false; out.push(analistaCasaVista(a, cache[k])); }
  return json({ ok: true, ts: data.ts, wallet: w, analistas: out }, 200, h);
}

/* ───── puntuación contra Binance Spot (solo cripto con par USDT) ───── */
async function velas(symbol, desde) {
  const u = `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=1m&startTime=${desde}&limit=1000`;
  const r = await fetch(u, { cf: { cacheTtl: 30 } }); if (!r.ok) return null; return (await r.json()).map((k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4] }));
}
export function evaluar(s, ks, ahora) {
  const long = s.side === 'Long'; const fin = s.t + s.ttlH * 3600000; let fill = s.tFill || null; let out = { ...s };
  for (const k of ks) {
    if (k.t < s.t) continue;
    if (!fill) { if (s.modo === 'market' || (k.l <= s.e && s.e <= k.h)) { fill = k.t; out.tFill = fill; out.estado = 'active'; } else { if (k.t > fin) { out.estado = 'expired'; out.tFin = fin; return out; } continue; } }
    const hitStop = long ? k.l <= s.sl : k.h >= s.sl, hitTp = long ? k.h >= s.tp : k.l <= s.tp;
    if (hitStop) { out.estado = 'lost'; out.tFin = k.t; out.pnlR = -1; return out; }        // stop y objetivo en la misma vela: cuenta el stop (conservador)
    if (hitTp) { out.estado = 'won'; out.tFin = k.t; out.pnlR = Math.abs(s.tp - s.e) / Math.abs(s.e - s.sl); return out; }
    if (k.t > fin) { out.estado = 'expired'; out.tFin = fin; const ult = k.c; out.pnlR = (long ? ult - s.e : s.e - ult) / Math.abs(s.e - s.sl); return out; }
  }
  if (!fill && ahora > fin) { out.estado = 'expired'; out.tFin = fin; }
  return out;
}
async function puntuar(env) {
  const idx = JSON.parse((await env.SENALES_KV.get('idx:all')) || '[]'); const ahora = Date.now(); let n = 0;
  for (const id of idx.slice(0, 200)) {
    const s = await env.SENALES_KV.get(`s:${id}`, 'json'); if (!s || resuelta(s)) continue;
    if (s.mk !== 'crypto') continue;   // acciones/forex: sin fuente pública fiable, se quedan sin puntuar
    const sym = s.asset.endsWith('USDT') ? s.asset : s.asset + 'USDT';
    const ks = await velas(sym, s.tFill || s.t).catch(() => null); if (!ks) continue;
    const r = evaluar(s, ks, ahora);
    if (r.estado !== s.estado || r.tFill !== s.tFill) { await guardar(env, r); n++; }
  }
  return n;
}

export default {
  async fetch(req, env) {
    const h = cors(req, env); if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const u = new URL(req.url); const path = u.pathname.replace(/\/+$/, '') || '/';
    try {
      if (req.method === 'GET' && path === '/') return json({ ok: true, servicio: 'decfreedom-senales', contrato: env.CONTRATO }, 200, h);
      if (req.method === 'GET' && path === '/senales') {
        const trader = u.searchParams.get('trader') || ''; if (trader && !isAddress(trader)) return json({ ok: false, error: 'trader' }, 400, h);
        const w = await quien(req); const lista = await listar(env, trader); const out = [];
        const accesos = {};
        for (const s of lista) { const k = s.trader.toLowerCase(); if (accesos[k] === undefined) accesos[k] = w ? await tieneAcceso(env, w, s) : false; let completa = accesos[k]; if (!completa && w && !resuelta(s)) { try { completa = await leer(env, 'tieneAccesoSenal', [w, s.trader, s.hash]); } catch (_) {} } out.push(vista(s, completa)); }
        return json({ ok: true, wallet: w, senales: out }, 200, h);
      }
      if (req.method === 'GET' && path === '/senal') {
        const id = u.searchParams.get('id') || ''; const s = await env.SENALES_KV.get(`s:${id}`, 'json'); if (!s) return json({ ok: false, error: 'no' }, 404, h);
        const w = await quien(req); return json({ ok: true, senal: vista(s, await tieneAcceso(env, w, s)) }, 200, h);
      }
      if (req.method === 'GET' && path === '/casa') return serveCasa(req, env, h);
      if (req.method === 'POST' && path === '/casa' && u.searchParams.get('k') && u.searchParams.get('k') === env.CLAVE_CRON) return ingestCasa(req, env, h);
      if (req.method === 'POST' && path === '/publicar') return publicar(req, env, h);
      if (req.method === 'POST' && path === '/sellado') return sellado(req, env, h);
      if (req.method === 'POST' && path === '/cancelar') return cancelar(req, env, h);
      if (req.method === 'POST' && path === '/puntuar' && u.searchParams.get('k') && u.searchParams.get('k') === env.CLAVE_CRON) return json({ ok: true, actualizadas: await puntuar(env) }, 200, h);
      return json({ ok: false, error: 'ruta' }, 404, h);
    } catch (e) { return json({ ok: false, error: String(e && e.message || e).slice(0, 160) }, 500, h); }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(puntuar(env)); },
};
