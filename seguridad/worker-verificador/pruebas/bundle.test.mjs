// Prueba del BUNDLE (dist/worker.js) con KV y cache simuladas, como lo llamaría Cloudflare.
import { Wallet, keccak256, toUtf8Bytes } from 'ethers';
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
const worker = (await import('../dist/worker.js')).default;

const KV = new Map();
const env = { ALLOW_ORIGIN: '*', PERFILES: {
  get: async (k, t) => { const v = KV.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); },
  put: async (k, v) => { KV.set(k, v); },
  list: async ({ prefix }) => ({ keys: [...KV.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }),
} };
const ctx = { waitUntil: () => {} };

let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };
const w = new Wallet('0x' + '22'.repeat(32));
const FOTO = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const msg = (nombre, foto, ts) => ['DecFreedom - perfil','wallet: '+w.address.toLowerCase(),'nombre: '+String(nombre),'foto: '+keccak256(toUtf8Bytes(String(foto))),'ts: '+ts].join('\n');
const post = (b) => worker.fetch(new Request('https://x/perfil', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(b) }), env, ctx);
const get = (p) => worker.fetch(new Request('https://x'+p), env, ctx);

let r = await get('/salud'); let j = await r.json();
ok(r.status===200 && j.store==='kv', 'GET /salud store=kv');

const ts = Date.now();
let firma = await w.signMessage(msg('Jesus', FOTO, ts));
r = await post({ wallet:w.address, nombre:'Jesus', foto:FOTO, ts, firma });
ok(r.status===200 && (await r.json()).ok, 'POST /perfil firma valida: guarda (200)');
ok(KV.has('p:'+w.address.toLowerCase()), 'queda en KV');

r = await get('/perfil?wallet='+w.address); j = await r.json();
ok(j.nombre==='Jesus' && j.foto===FOTO, 'GET /perfil devuelve lo guardado');

// fusion: guardar solo nombre no borra la foto
const ts2 = Date.now(); firma = await w.signMessage(msg('Jesus2', '', ts2));
r = await post({ wallet:w.address, nombre:'Jesus2', ts: ts2, firma });
j = JSON.parse(KV.get('p:'+w.address.toLowerCase()));
ok(r.status===200 && j.nombre==='Jesus2' && j.foto===FOTO, 'guardar solo nombre conserva la foto (fusion)');

r = await get('/perfiles'); j = await r.json();
ok(Array.isArray(j) && j.some(x=>x.wallet===w.address.toLowerCase() && x.nombre==='Jesus2'), 'GET /perfiles lista el perfil');

firma = await w.signMessage(msg('Jesus', FOTO, ts));
r = await post({ wallet:'0x'+'11'.repeat(20), nombre:'Jesus', foto:FOTO, ts, firma }); j = await r.json();
ok(r.status===400 && /no es de esa wallet/.test(j.error), 'firma de otra wallet: 400');

console.log(fallos ? ('\n'+fallos+' FALLOS') : '\nTODO OK');
process.exit(fallos?1:0);
