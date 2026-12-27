// Prueba del BUNDLE (dist/worker.js): invoca su fetch como lo haría Cloudflare.
import worker from '../dist/worker.js';
import { Wallet, keccak256, toUtf8Bytes } from 'ethers';

let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };
const env = { PROJECT: 'criptocuba-logos', ALLOW_ORIGIN: '*', SA_JSON: '{"client_email":"x@x.iam","private_key":"-----BEGIN PRIVATE KEY-----\\nSElKS0xN\\n-----END PRIVATE KEY-----\\n"}' };
const w = new Wallet('0x' + '22'.repeat(32));
const ts = Date.now();
const FOTO = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const msg = (nombre, foto) => ['DecFreedom - perfil','wallet: '+w.address.toLowerCase(),'nombre: '+String(nombre),'foto: '+keccak256(toUtf8Bytes(String(foto))),'ts: '+ts].join('\n');
const post = (body) => worker.fetch(new Request('https://x/perfil', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) }), env);

// salud
let r = await worker.fetch(new Request('https://x/salud'), env);
ok(r.status === 200, 'GET /salud responde 200');

// firma válida + wallet correcta → pasa verificación (y falla al escribir por SA falso = 502)
let firma = await w.signMessage(msg('Juan', FOTO));
r = await post({ wallet: w.address, nombre: 'Juan', foto: FOTO, ts, firma });
ok(r.status === 502, 'firma válida: PASA verificación (502 al escribir con SA de juguete), no 400');

// firma válida pero dice ser otra wallet → 400
r = await post({ wallet: '0x' + '11'.repeat(20), nombre: 'Juan', foto: FOTO, ts, firma });
let j = await r.json();
ok(r.status === 400 && /no es de esa wallet/.test(j.error), 'firma de otra wallet: 400 rechaza');

// ts viejo → 400
firma = await w.signMessage(msg('Ana', ''));
r = await post({ wallet: w.address, nombre: 'Ana', foto: '', ts: ts - 600000, firma });
j = await r.json();
ok(r.status === 400 && /ventana/.test(j.error), 'ts viejo: 400 (firma hecha con ts viejo, cuerpo con ts viejo)');

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
