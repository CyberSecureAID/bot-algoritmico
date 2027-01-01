/* tools/casa/compute-casa.mjs — calcula las 6 señales de la casa FUERA del worker (aquí no hay límite de CPU)
   y las manda al worker, que solo las guarda y las bloquea. Pensado para GitHub Actions (runner en EE. UU.),
   por eso pide las velas al espejo data-api.binance.vision (api.binance.com está geobloqueado en EE. UU.).
   Uso:  CLAVE=<secreto> WORKER=<url> node tools/casa/compute-casa.mjs
   El motor es el MISMO de la web (assets/js/signals/*.src.js): no se duplica, se copia y se le quita el ?v=. */
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { keccakHex, getAddress } from '../../workers/senales/src/evm.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(RAIZ, 'assets', 'js', 'signals');
const CLAVE = process.env.CLAVE || '';
const WORKER = (process.env.WORKER || 'https://decfreedom-senales.yamicelanvivesqui.workers.dev').replace(/\/+$/, '');
if (!CLAVE) { console.error('falta CLAVE'); process.exit(1); }

// 1) build/: copia el motor quitando ?v= y apuntando smart-trend al mismo build
const build = fs.mkdtempSync(path.join(os.tmpdir(), 'casa-'));
const limpiar = (s) => s.replace(/\.js\?v=\d+/g, '.js')
  .replace(/\.\.\/\.\.\/\.\.\/modules\/veredicto\/smart-trend\.js/g, './smart-trend.js')
  .replace(/\.\.\/\.\.\/\.\.\/modules\/strendbot\/estrategia\.js/g, './estrategia.js');
for (const f of ['setups', 'motor-analistas', 'analistas']) fs.writeFileSync(path.join(build, f + '.js'), limpiar(fs.readFileSync(path.join(SRC, f + '.src.js'), 'utf8')));
fs.copyFileSync(path.join(RAIZ, 'modules', 'veredicto', 'smart-trend.js'), path.join(build, 'smart-trend.js'));
fs.copyFileSync(path.join(RAIZ, 'modules', 'strendbot', 'estrategia.js'), path.join(build, 'estrategia.js'));   // motor S-Trend 2.0 (entró con el cambio a strend; sin esto el workflow fallaba con MODULE_NOT_FOUND)

// 2) las velas: al espejo (no geobloqueado). El motor pide a api.binance.com; lo reescribimos aquí.
const fetchReal = globalThis.fetch;
globalThis.fetch = (url, opt) => fetchReal(String(url).replace(/https?:\/\/(?:api|data-api)\.binance\.(?:com|vision)/g, 'https://data-api.binance.vision'), opt);

// 3) calcular
const { cargarAnalistas } = await import(pathToFileURL(path.join(build, 'analistas.js')).href);
const addrCasa = (id) => getAddress('0x' + keccakHex('decfreedom:casa:' + id).slice(26));
let an;
try { an = await cargarAnalistas(); } catch (e) { console.error('cargarAnalistas falló:', e.message); process.exit(1); }

// 4) sanidad: si alguna no cargó velas, NO publicamos (no pisar datos buenos con vacíos)
const malas = an.filter((a) => !(a.velas > 0));
if (malas.length) { console.error('sin velas (no publico):', malas.map((a) => a.id).join(', ')); process.exit(1); }

// 5) payload: añade la dirección on-chain y quita las velas de la vigilancia (pesadas, el front las baja aparte)
const analistas = an.map((a) => { const o = { ...a, addr: addrCasa(a.id) }; if (o.mira) { o.mira = { ...o.mira }; delete o.mira.velas; } return o; });
const total = analistas.reduce((n, a) => n + (a['señales'] || []).length, 0);
console.log('calculadas', analistas.length, 'analistas,', total, 'señales ·', analistas.map((a) => `${a.id}:${(a['señales'] || []).length}`).join(' '));

// 6) enviar al worker
const r = await fetchReal(`${WORKER}/casa?k=${encodeURIComponent(CLAVE)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ analistas }) });
const j = await r.json().catch(() => ({}));
fs.rmSync(build, { recursive: true, force: true });
if (!r.ok || !j.ok) { console.error('el worker rechazó:', r.status, JSON.stringify(j).slice(0, 200)); process.exit(1); }
console.log('OK · guardadas en el worker:', j.n, 'analistas,', j.bytes, 'bytes');
