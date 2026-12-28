import W, { hashSenal, MSG_PUBLICAR, MSG_SESION, evaluar } from './src/worker.js';
import { privateKeyToAccount } from 'viem/accounts';
const kv = new Map(); const KV = { async get(k, t) { const v = kv.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); }, async put(k, v) { kv.set(k, v); } };
const env = { SENALES_KV: KV, RPC: 'https://bsc-rpc.publicnode.com', CONTRATO: '0x74a12c374f9bc02f79db053e4e47de54c42d1092', ORIGENES: 'https://decfreedom.com,http://127.0.0.1:*', CLAVE_CRON: 'x' };
let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };
const call = (method, path, body, headers = {}) => W.fetch(new Request('https://w.test' + path, { method, body: body ? JSON.stringify(body) : undefined, headers: { origin: 'https://decfreedom.com', 'content-type': 'application/json', ...headers } }), env).then(async (r) => ({ st: r.status, j: await r.json().catch(() => null), h: Object.fromEntries(r.headers) }));
const acc = privateKeyToAccount('0x' + '42'.repeat(32));
// hash y firma como lo hará el front
const base = { trader: acc.address, asset: 'BTCUSDT', mk: 'crypto', side: 'Long', lev: '3x', tf: '5m', modo: 'limit', e: 90000, sl: 89000, tp: 91500, ttlH: 24, title: 'Test', text: 'hola', img: '', nonce: 'n1' };
const hash = hashSenal(base); const firma = await acc.signMessage({ message: MSG_PUBLICAR(hash) });
let r = await call('GET', '/'); ok(r.st === 200 && r.j.ok && r.h['access-control-allow-origin'] === 'https://decfreedom.com', 'raíz + CORS para decfreedom.com');
r = await call('OPTIONS', '/publicar'); ok(r.st === 204, 'preflight 204');
r = await call('POST', '/publicar', { senal: { ...base, side: 'Up' }, firma }); ok(r.st === 400 && r.j.error === 'side', 'lado inválido → 400');
r = await call('POST', '/publicar', { senal: { ...base, sl: 95000 }, firma }); ok(r.st === 400 && r.j.error === 'niveles_lado', 'stop por encima en un Long → 400');
r = await call('POST', '/publicar', { senal: base, firma: '0x' + '11'.repeat(65) }); ok(r.st === 401 && r.j.error === 'firma', 'firma falsa → 401');
r = await call('POST', '/publicar', { senal: { ...base, title: 'cambiado' }, firma }); ok(r.st === 401, 'contenido alterado tras firmar → 401');
r = await call('POST', '/publicar', { senal: base, firma }); ok(r.st === 403 && r.j.error === 'licencia', 'firma válida pero sin licencia on-chain → 403 (el contrato manda)');
// sesión de lectura
const exp = Date.now() + 86400000; const sig = await acc.signMessage({ message: MSG_SESION(acc.address, new Date(exp).toISOString()) });
r = await call('GET', '/senales', null, { 'x-df-auth': `${acc.address}.${exp}.${sig}` }); ok(r.st === 200 && r.j.wallet === acc.address, 'sesión firmada reconocida');
r = await call('GET', '/senales', null, { 'x-df-auth': `${acc.address}.${exp}.0x${'22'.repeat(65)}` }); ok(r.st === 200 && r.j.wallet === '', 'sesión con firma falsa = anónimo');
r = await call('GET', '/senales', null, { 'x-df-auth': `${acc.address}.${Date.now() - 1000}.${sig}` }); ok(r.j.wallet === '', 'sesión caducada = anónimo');
// simulamos una señal guardada para probar vistas y puntuación
const s = { ...base, v: 1, id: acc.address.toLowerCase() + ':1', hash, t: Date.now() - 3600000, estado: 'pending', text: 'secreto', img: 'data:image/webp;base64,AAA' };
await KV.put('s:' + s.id, JSON.stringify(s)); await KV.put('idx:all', JSON.stringify([s.id])); await KV.put('idx:' + acc.address.toLowerCase(), JSON.stringify([s.id]));
r = await call('GET', '/senales'); const v = r.j.senales[0]; ok(v && v.bloqueada && v.e === undefined && v.text === undefined && v.img === undefined && v.asset === 'BTCUSDT', 'anónimo: ve asset/lado/hora, NO entrada/stop/objetivo/texto/imagen');
r = await call('GET', '/senales', null, { 'x-df-auth': `${acc.address}.${exp}.${sig}` }); ok(r.j.senales[0].e === 90000 && r.j.senales[0].text === 'secreto' && r.j.senales[0].img.startsWith('data:'), 'el propio trader ve su señal completa');
const otro = privateKeyToAccount('0x' + '43'.repeat(32)); const sig2 = await otro.signMessage({ message: MSG_SESION(otro.address, new Date(exp).toISOString()) });
r = await call('GET', '/senales', null, { 'x-df-auth': `${otro.address}.${exp}.${sig2}` }); ok(r.j.senales[0].bloqueada === true, 'otra wallet sin acceso on-chain: bloqueada (preguntado al contrato real)');
// resuelta -> pública
const s2 = { ...s, id: s.id + 'b', estado: 'won', tFin: Date.now(), pnlR: 1.5 }; await KV.put('s:' + s2.id, JSON.stringify(s2)); await KV.put('idx:all', JSON.stringify([s2.id, s.id]));
r = await call('GET', '/senales'); ok(r.j.senales[0].e === 90000 && r.j.senales[0].img === '' && !r.j.senales[0].bloqueada, 'señal resuelta: niveles públicos (track record), imagen no');
// puntuación pura
const ks = (arr) => arr.map((x, i) => ({ t: s.t + i * 60000, o: x[0], h: x[1], l: x[2], c: x[3] }));
let e1 = evaluar(s, ks([[92000, 92100, 91900, 92000], [90100, 90100, 89990, 90000], [90000, 91600, 89990, 91500]]), Date.now()); ok(e1.estado === 'won' && e1.pnlR === 1.5 && e1.tFill, 'limit: se llena y toca objetivo → won, +1.5R');
e1 = evaluar(s, ks([[90100, 90100, 89990, 90000], [90000, 91600, 88900, 89000]]), Date.now()); ok(e1.estado === 'lost' && e1.pnlR === -1, 'stop y objetivo en la misma vela → lost (conservador)');
e1 = evaluar(s, ks([[92000, 92100, 91900, 92000]]), s.t + 30 * 3600000); ok(e1.estado === 'expired' && !e1.tFill, 'nunca se llena y vence → expired');
console.log(fallos ? 'HAY FALLOS' : 'TODO OK');
