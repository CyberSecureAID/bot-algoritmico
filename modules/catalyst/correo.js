/* correo.js — Aviso por correo cuando la estrategia se cumple (Web3Forms, sin servidor).
 *
 * Web3Forms entrega cada envio al buzon dueño de la access key (la clave es publica,
 * esta pensada para ir en el front). El correo que el usuario guarda en Ajustes va como
 * remitente/reply-to y dentro del texto, para saber quien estaba mirando.
 *
 * Se manda UNA vez por señal (simbolo + estrategia + escena + vela de confirmacion):
 * el registro vive en localStorage para no repetir si se recarga la pagina.
 * El texto NO revela el metodo: solo que hacer, el activo, la temporalidad y el precio.
 */

const W3F_KEY = 'addd5459-f2f6-43ba-b9e2-74b78aa2e93f';
const W3F_URL = 'https://api.web3forms.com/submit';

const miCorreo = () => { try { return (localStorage.getItem('catalyst_email') || '').trim(); } catch (_) { return ''; } };
const enviados = () => { try { return JSON.parse(localStorage.getItem('catalyst_mail_sent') || '[]'); } catch (_) { return []; } };

/* d = { sym, nombre, lado:'call'|'put', tf, escena:'listo'|'entra', precio, clave }
   `clave` identifica la señal (ej. tiempo de la vela de confirmacion). */
export async function enviarSenal(d) {
  const id = [d.sym, d.nombre, d.escena, d.clave].join('|');
  const prev = enviados();
  if (prev.includes(id)) return false;
  try { localStorage.setItem('catalyst_mail_sent', JSON.stringify(prev.concat(id).slice(-100))); } catch (_) {}
  const lado = d.lado === 'put' ? 'SHORT' : 'LONG';
  const entra = d.escena === 'entra';
  const subject = entra
    ? `Catalyst · ${lado} ${d.sym} validated on ${d.tf}`
    : `Catalyst · ${d.sym} hour complete, go to 15m`;
  const message = (entra
    ? `${d.sym} · ${d.nombre}\nEvery condition is met on ${d.tf}. This is your ${lado}.\nPrice: $${d.precio}\nTake the position now.`
    : `${d.sym} · ${d.nombre}\nAll conditions on the hour are met. One step left: switch to 15m and validate it there.\nPrice: $${d.precio}\nEvery second counts.`)
    + `\n\nSent ${new Date().toLocaleString()}` + (miCorreo() ? `\nWatching from: ${miCorreo()}` : '');
  const body = { access_key: W3F_KEY, subject, from_name: 'DecFreedom Catalyst', message };
  if (miCorreo()) body.email = miCorreo();
  try {
    const r = await fetch(W3F_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return !!j.success;
  } catch (_) { return false; }
}
