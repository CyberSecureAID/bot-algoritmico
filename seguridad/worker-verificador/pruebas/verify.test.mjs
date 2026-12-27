/* Prueba local del núcleo de verificación (lo mismo que corre en el worker).
   Firma con una wallet de prueba y comprueba qué acepta y qué rechaza. */
import { Wallet } from 'ethers';
import { mensajePerfil, verificaPerfil } from '../src/verify.js';

let fallos = 0;
const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };

const w = new Wallet('0x' + '22'.repeat(32));          // wallet de prueba
const otra = new Wallet('0x' + '33'.repeat(32));
const AHORA = 1_800_000_000_000;                        // ms
const firmar = async (datos, quien = w) => quien.signMessage(mensajePerfil(datos));

// foto webp mínima válida (prefijo correcto)
const FOTO = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

// 1) firma buena
let datos = { wallet: w.address, nombre: 'Juan', foto: FOTO, ts: AHORA };
let firma = await firmar(datos);
let v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(v.ok && v.wallet === w.address.toLowerCase(), 'firma valida de la wallet: ACEPTA');

// 2) sin foto (solo nombre) tambien vale
datos = { wallet: w.address, nombre: 'Ana', foto: '', ts: AHORA };
firma = await firmar(datos);
v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(v.ok, 'perfil solo-nombre (sin foto): ACEPTA');

// 3) firma de OTRA wallet pero dice ser w -> rechaza
datos = { wallet: w.address, nombre: 'Juan', foto: FOTO, ts: AHORA };
firma = await firmar(datos, otra);                      // la firma la hace 'otra'
v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(!v.ok && /no es de esa wallet/.test(v.error), 'firma de otra wallet: RECHAZA');

// 4) manipulan el nombre despues de firmar -> rechaza (el mensaje ya no cuadra)
datos = { wallet: w.address, nombre: 'Juan', foto: FOTO, ts: AHORA };
firma = await firmar(datos);
v = verificaPerfil({ ...datos, nombre: 'HACKER', firma }, { ahora: AHORA });
ok(!v.ok, 'cambian el nombre tras firmar: RECHAZA');

// 5) manipulan la foto tras firmar -> rechaza
datos = { wallet: w.address, nombre: 'Juan', foto: FOTO, ts: AHORA };
firma = await firmar(datos);
const FOTO2 = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcAAAAAiIj4BwA=';
v = verificaPerfil({ ...datos, foto: FOTO2, firma }, { ahora: AHORA });
ok(!v.ok, 'cambian la foto tras firmar: RECHAZA');

// 6) ts viejo (replay) -> rechaza
datos = { wallet: w.address, nombre: 'Juan', foto: FOTO, ts: AHORA - 600000 };
firma = await firmar(datos);
v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(!v.ok && /ventana/.test(v.error), 'ts de hace 10 min: RECHAZA (anti-replay)');

// 7) foto demasiado grande -> rechaza
datos = { wallet: w.address, nombre: 'Juan', foto: 'data:image/webp;base64,' + 'A'.repeat(88001), ts: AHORA };
firma = await firmar(datos);
v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(!v.ok && /foto > /.test(v.error), 'foto > 88000: RECHAZA');

// 8) foto que no es imagen -> rechaza
datos = { wallet: w.address, nombre: 'Juan', foto: 'data:text/html,<script>x</script>', ts: AHORA };
firma = await firmar(datos);
v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(!v.ok && /no es imagen/.test(v.error), 'foto que no es imagen: RECHAZA');

// 9) nombre demasiado largo -> rechaza
datos = { wallet: w.address, nombre: 'x'.repeat(59), foto: '', ts: AHORA };
firma = await firmar(datos);
v = verificaPerfil({ ...datos, firma }, { ahora: AHORA });
ok(!v.ok && /nombre > /.test(v.error), 'nombre > 58: RECHAZA');

// 10) faltan campos -> rechaza
v = verificaPerfil({ wallet: w.address, nombre: 'Juan' }, { ahora: AHORA });
ok(!v.ok, 'sin ts ni firma: RECHAZA');

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
