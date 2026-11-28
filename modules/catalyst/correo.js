/* correo.js — Aviso por correo cuando la estrategia se cumple (Web3Forms, sin servidor).
 *
 * Web3Forms entrega cada envio al buzon dueño de la access key (la clave es publica,
 * esta pensada para ir en el front). El correo que el usuario guarda en Ajustes va como
 * remitente/reply-to y dentro del texto, para saber quien estaba mirando.
 *
 * Dos correos por señal, ANTES de que cierre la vela: la deteccion corre sobre la vela
 * que se esta formando. Cada uno se manda UNA vez por vela (simbolo + estrategia +
 * escena + vela); el registro vive en localStorage para no repetir al recargar.
 * El texto NO revela el metodo: solo activo, temporalidad, precio, hora y que hacer.
 */

const W3F_KEY = 'addd5459-f2f6-43ba-b9e2-74b78aa2e93f';
const W3F_URL = 'https://api.web3forms.com/submit';
const ENLACE = 'https://decfreedom.com/modules/analysis/analisis.html';

const miCorreo = () => { try { return (localStorage.getItem('catalyst_email') || '').trim(); } catch (_) { return ''; } };
const enviados = () => { try { return JSON.parse(localStorage.getItem('catalyst_mail_sent') || '[]'); } catch (_) { return []; } };
const hhmm = (d) => { let h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
const mins = (ms) => Math.max(1, Math.round(ms / 60000));

/* d = { sym, nombre (activo), estr (nombre corto de la estrategia), lado:'call'|'put', tf,
         escena:'listo'|'entra', precio, clave (vela de confirmacion), live (vela en curso),
         cierraEn (ms hasta que cierre la vela en curso), horaEntrada (vela de 15m) } */
export function textoCorreo(d) {
  const lado = d.lado === 'put' ? 'SHORT' : 'LONG', call = d.lado === 'put' ? 'put' : 'call';
  const ahora = hhmm(new Date());
  const cab = [
    'DECFREEDOM CATALYST · LIVE ALERT',
    '================================',
    '',
    `${d.sym} · ${d.nombre || ''}`.trim(),
    `Setup: ${d.estr} · ${lado}`
  ];
  if (d.escena === 'entra') {
    return {
      subject: `Catalyst · ${d.sym} · ${lado} validated on 15m · take it now`,
      message: cab.concat([
        'Where: 15m lines up with the hour. Every condition is met.',
        `Entry: $${d.precio}${d.horaEntrada ? ` (15m candle of ${d.horaEntrada})` : ''}`,
        `Time: ${ahora}`,
        '',
        'WHAT TO DO NOW',
        `1. Take the ${lado} (${call}) on ${d.sym} now.`,
        '2. Manage it as you always do.',
        '',
        `Open Catalyst: ${ENLACE}`,
        '',
        'Not financial advice. Catalyst supports you so you act at the right time. Trading carries risk.'
      ]).join('\n')
    };
  }
  const donde = d.live
    ? `Where: hourly chart. Every condition is showing on the candle forming right now${d.cierraEn ? ` (closes in ${mins(d.cierraEn)} min)` : ''}.`
    : 'Where: hourly chart. Every condition is met.';
  return {
    subject: `Catalyst · ${d.sym} · hour complete · go to 15m now`,
    message: cab.concat([
      donde,
      `Price: $${d.precio}`,
      `Time: ${ahora}`,
      '',
      'WHAT TO DO NOW',
      `1. Open Catalyst, keep ${d.sym} on this strategy and switch the chart to 15m.`,
      `2. Wait for the second email: "${lado} validated on 15m". Do not enter before it.`,
      '',
      'Every second counts: this alert loses value after 1 hour.',
      '',
      `Open Catalyst: ${ENLACE}`,
      '',
      'Not financial advice. Catalyst supports you so you act at the right time. Trading carries risk.'
    ]).join('\n')
  };
}

export async function enviarSenal(d) {
  const id = [d.sym, d.estr, d.escena, d.clave].join('|');
  const prev = enviados();
  if (prev.includes(id)) return false;
  try { localStorage.setItem('catalyst_mail_sent', JSON.stringify(prev.concat(id).slice(-100))); } catch (_) {}
  const t = textoCorreo(d);
  const quien = miCorreo();
  const body = { access_key: W3F_KEY, subject: t.subject, from_name: 'DecFreedom Catalyst', message: t.message + (quien ? `\n\nWatching from: ${quien}` : '') };
  if (quien) body.email = quien;
  try {
    const r = await fetch(W3F_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return !!j.success;
  } catch (_) { return false; }
}
