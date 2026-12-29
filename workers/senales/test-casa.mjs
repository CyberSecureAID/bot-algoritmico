import worker from './src/worker.js';
import { keccakHex, getAddress } from './src/evm.js';
import { Wallet } from 'ethers';

// --- wallets ---
const owner = Wallet.createRandom(), payer = Wallet.createRandom(), anon = Wallet.createRandom();
const addrCasa = (id) => getAddress('0x' + keccakHex('decfreedom:casa:' + id).slice(26));
const atlas = addrCasa('atlas'), nova = addrCasa('nova');

// --- mock KV ---
const kv = new Map();
const KV = { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => void kv.set(k, v) };
// GET con {type:'json'}
KV.get = async (k, opt) => { const v = kv.has(k) ? kv.get(k) : null; return v != null && opt === 'json' ? JSON.parse(v) : v; };

// --- mock RPC (eth_call): esOwner(owner)=1 ; tieneAcceso(payer,atlas)=1 ; resto 0 ---
const selOwner = keccakHex('esOwner(address)').slice(0, 10);
const selAcc = keccakHex('tieneAcceso(address,address)').slice(0, 10);
globalThis.fetch = async (url, opt) => {
  const body = JSON.parse(opt.body); const data = body.params[0].data; const sel = data.slice(0, 10);
  const a1 = '0x' + data.slice(10, 74).slice(24), a2 = '0x' + data.slice(74, 138).slice(24);
  let yes = false;
  if (sel === selOwner) yes = a1.toLowerCase() === owner.address.slice(2).toLowerCase().padStart(40,'0').slice(-40) ? false : ('0x'+a1.toLowerCase()).endsWith(owner.address.slice(2).toLowerCase());
  if (sel === selOwner) yes = ('0x'+data.slice(34,74)).toLowerCase() === owner.address.toLowerCase();
  if (sel === selAcc) yes = ('0x'+data.slice(34,74)).toLowerCase() === payer.address.toLowerCase() && ('0x'+data.slice(98,138)).toLowerCase() === atlas.toLowerCase();
  return { json: async () => ({ jsonrpc:'2.0', id:1, result: yes ? '0x'+'1'.padStart(64,'0') : '0x'+'0'.padStart(64,'0') }) };
};

const env = { SENALES_KV: KV, RPC: 'http://rpc', CONTRATO: '0x74a12c374f9bc02f79db053e4e47de54c42d1092', ORIGENES: '', CLAVE_CRON: 'SECRETO' };

// --- sesión x-df-auth ---
const MSG_SESION = (wallet, exp) => `DecFreedom Signals · sign in\nwallet: ${wallet}\nvalid until: ${exp}\n\nThis signature only proves you own this wallet. It costs nothing and moves no funds.`;
async function auth(w) { const exp = Date.now() + 3600000; const sig = await w.signMessage(MSG_SESION(getAddress(w.address), new Date(exp).toISOString())); return `${w.address}.${exp}.${sig}`; }

// --- payload: atlas con 1 señal activa (gancho) + 1 resuelta (pública) ; nova con 1 activa ---
const payload = { analistas: [
  { id:'atlas', n:'Atlas', ini:'AT', coin:'BTC', iv:'5m', setup:'fvg', addr: atlas, won:3, lost:2, hit:60, saldo:10000, mira:{estado:'abierta', velas:[[1,2,3,4,5]]},
    'señales':[ { t:1, lado:'Long', iv:'5m', estado:'active', e:100, sl:95, tp:110, zona:{lo:98,hi:100}, coin:'BTC', analista:'atlas', setup:'fvg', title:'secreto', full:'niveles secretos', marcas:[1,2] },
                { t:2, lado:'Short', iv:'5m', estado:'won', e:50, sl:55, tp:40, coin:'BTC', analista:'atlas', setup:'fvg' } ], previas:[] },
  { id:'nova', n:'Nova', ini:'NV', coin:'ETH', iv:'5m', setup:'sweep', addr: nova, won:1, lost:1,
    'señales':[ { t:3, lado:'Long', iv:'5m', estado:'active', e:2000, sl:1950, tp:2100, coin:'ETH', analista:'nova', setup:'sweep', full:'secreto nova' } ], previas:[] },
] };

const call = (method, path, { body, authHdr } = {}) => worker.fetch(new Request('http://w' + path, { method, headers: { 'content-type':'application/json', ...(authHdr?{'x-df-auth':authHdr}:{}) }, body: body?JSON.stringify(body):undefined }), env);
let fallos = 0; const ok = (b, m) => { console.log((b?'  PASS ':'  FAIL ')+m); if(!b)fallos++; };

// 1) ingesta sin clave -> 404 (ruta no coincide)
let r = await call('POST', '/casa', { body: payload }); ok(r.status===404, 'ingesta sin clave la rechaza ('+r.status+')');
// 2) ingesta con clave -> ok
r = await call('POST', '/casa?k=SECRETO', { body: payload }); let j = await r.json(); ok(j.ok && j.n===2, 'ingesta con clave guarda 2 ('+JSON.stringify(j).slice(0,80)+')');
ok(!JSON.stringify(JSON.parse(kv.get('casa:all'))).includes('velas'), 'las velas de la vigilancia NO se guardan');
// 3) anónimo: señal activa SIN niveles, señal resuelta CON niveles
r = await call('GET', '/casa'); j = await r.json(); const at = j.analistas.find(a=>a.id==='atlas');
const act = at['señales'].find(s=>s.estado==='active'), res = at['señales'].find(s=>s.estado==='won');
ok(at.bloqueada===true, 'anónimo: atlas bloqueado');
ok(act && act.e===undefined && act.bloqueada===true && act.lado==='Long', 'anónimo: señal activa sin e/sl/tp, con gancho (lado, estado)');
ok(act.full===undefined && act.title===undefined && act.marcas===undefined, 'anónimo: sin textos ni marcas en la activa');
ok(res && res.e===50 && res.tp===40, 'anónimo: señal YA resuelta es pública (track record)');
ok(at.won===3 && at.hit===60, 'anónimo: estadísticas del ranking SÍ visibles');
ok(at.mira && at.mira.estado==='abierta' && at.mira.velas===undefined, 'anónimo: vigilancia solo estado, sin velas');
// 4) pagador de atlas: atlas completo, nova bloqueado
r = await call('GET', '/casa', { authHdr: await auth(payer) }); j = await r.json(); 
const at2 = j.analistas.find(a=>a.id==='atlas'), nv2 = j.analistas.find(a=>a.id==='nova');
ok(j.wallet===getAddress(payer.address), 'pagador: sesión reconocida');
ok(at2.bloqueada===false && at2['señales'].find(s=>s.estado==='active').e===100, 'pagador: atlas con niveles');
ok(nv2.bloqueada===true && nv2['señales'][0].e===undefined, 'pagador: nova (no pagó) sigue bloqueado');
// 5) owner: todo
r = await call('GET', '/casa', { authHdr: await auth(owner) }); j = await r.json();
ok(j.analistas.every(a=>a.bloqueada===false), 'owner: ve todos los analistas completos');
ok(j.analistas.find(a=>a.id==='nova')['señales'][0].full==='secreto nova', 'owner: ve el detalle de nova');

console.log('\n'+(fallos?('HAY FALLOS: '+fallos):'TODO OK'));
process.exit(fallos?1:0);
