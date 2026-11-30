/* correo.js — Aviso por correo cuando la estrategia se cumple (Web3Forms, sin servidor).
 *
 * Web3Forms entrega cada envio al buzon dueño de la access key (la clave es publica,
 * esta pensada para ir en el front). El correo que el usuario guarda en Ajustes va como
 * remitente/reply-to y dentro del texto, para saber quien estaba mirando.
 *
 * Idioma: lo elige el usuario en Ajustes (catalyst_email_lang: 'en' | 'es') y se guarda
 * en el navegador. No se pierde al cerrar la pestaña (localStorage persiste por dispositivo
 * y navegador). Esta web es estatica y no custodial: no hay Firestore ni base de datos; si
 * mas adelante se quiere que la preferencia siga al usuario entre dispositivos, tendria que
 * guardarse contra su cuenta/wallet, que es otra pieza aun no construida.
 *
 * Dos correos por señal, ANTES de que cierre la vela: la deteccion corre sobre la vela que
 * se esta formando. Cada uno se manda UNA vez por vela (simbolo + estrategia + escena +
 * vela). El texto NO revela el metodo: activo, temporalidad, precio, hora y que hacer.
 */

// SIN clave de sistema. Los correos SOLO salen con la access key que el PROPIO usuario guarda en
// Ajustes (catalyst_w3f_key). Web3Forms entrega cada envio al buzon DUENO de esa clave, asi que
// cada quien recibe SUS alertas en SU correo. Sin clave propia no se manda ningun correo a nadie.
const W3F_URL = 'https://api.web3forms.com/submit';
const ENLACE = 'https://decfreedom.com/modules/analysis/analisis.html';

const miClave = () => { try { return (localStorage.getItem('catalyst_w3f_key') || '').trim(); } catch (_) { return ''; } };
const miCorreo = () => { try { return (localStorage.getItem('catalyst_email') || '').trim(); } catch (_) { return ''; } };
const miIdioma = () => { try { return localStorage.getItem('catalyst_email_lang') === 'es' ? 'es' : 'en'; } catch (_) { return 'en'; } };
const enviados = () => { try { return JSON.parse(localStorage.getItem('catalyst_mail_sent') || '[]'); } catch (_) { return []; } };
const hhmm = (d) => { let h = d.getHours(); const m = ('0' + d.getMinutes()).slice(-2); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
const mins = (ms) => Math.max(1, Math.round(ms / 60000));

/* d = { sym, nombre (activo), estr (nombre corto de la estrategia), lado:'call'|'put', tf,
         escena:'listo'|'entra', precio, clave, live, cierraEn (ms), hace (velas desde el evento),
         horaEntrada (vela de 15m), lang } */
export function textoCorreo(d) {
  const es = d.lang === 'es';
  const lado = d.lado === 'put' ? 'SHORT' : 'LONG', call = d.lado === 'put' ? 'put' : 'call';
  const ahora = hhmm(new Date());
  const cab = [
    'DECFREEDOM CATALYST · ' + (es ? 'ALERTA EN VIVO' : 'LIVE ALERT'),
    '================================',
    '',
    `${d.sym} · ${d.nombre || ''}`.trim(),
    (es ? 'Escenario: ' : 'Setup: ') + `${d.estr} · ${lado}`
  ];
  const foot = [
    '',
    (es ? 'Abrir Catalyst: ' : 'Open Catalyst: ') + ENLACE,
    '',
    es ? 'No es asesoría financiera. Catalyst te da soporte para que actúes en el momento correcto. Operar conlleva riesgo.'
       : 'Not financial advice. Catalyst supports you so you act at the right time. Trading carries risk.'
  ];
  if (d.escena === 'entra') {
    const tfTxt = (d.tf || '15m').toUpperCase();
    const subject = es ? `Catalyst · ${d.sym} · ${lado} validado en ${tfTxt} · entra ahora`
                       : `Catalyst · ${d.sym} · ${lado} validated on ${tfTxt} · take it now`;
    const cuerpo = es ? [
      `Dónde: ${tfTxt} coincide y todas las condiciones están cumplidas.`,
      `Entrada: $${d.precio}${d.horaEntrada ? ` (vela de 15m de las ${d.horaEntrada})` : ''}`,
      `Hora: ${ahora}`,
      '',
      'QUÉ HACER AHORA',
      `1. Toma el ${lado} (${call}) en ${d.sym} ahora.`,
      '2. Gestiónalo como siempre.'
    ] : [
      `Where: ${tfTxt} lines up and every condition is met.`,
      `Entry: $${d.precio}${d.horaEntrada ? ` (15m candle of ${d.horaEntrada})` : ''}`,
      `Time: ${ahora}`,
      '',
      'WHAT TO DO NOW',
      `1. Take the ${lado} (${call}) on ${d.sym} now.`,
      '2. Manage it as you always do.'
    ];
    return { subject, message: cab.concat(cuerpo, foot).join('\n') };
  }
  // escena 'listo': hora cumplida, ir a 15m. Recencia honesta (en vivo / hace N velas).
  const rec = es
    ? (d.live ? `se está dando en la vela que se forma ahora${d.cierraEn ? ` (cierra en ${mins(d.cierraEn)} min)` : ''}`
              : (d.hace > 1 ? `ocurrió hace ${d.hace} velas y aún se sostiene` : 'se acaba de completar'))
    : (d.live ? `is showing on the candle forming right now${d.cierraEn ? ` (closes in ${mins(d.cierraEn)} min)` : ''}`
              : (d.hace > 1 ? `fired ${d.hace} candles ago and still holds` : 'just completed'));
  const subject = es ? `Catalyst · ${d.sym} · hora completa · ve a 15m ahora`
                     : `Catalyst · ${d.sym} · hour complete · go to 15m now`;
  const cuerpo = es ? [
    `Dónde: gráfica de 1h. El escenario ${rec}.`,
    `Precio: $${d.precio}`,
    `Hora: ${ahora}`,
    '',
    'QUÉ HACER AHORA',
    `1. Abre Catalyst, deja ${d.sym} en esta estrategia y cambia la gráfica a 15m.`,
    `2. Espera el segundo correo: "${lado} validado en 15m". No entres antes.`,
    '',
    'Cada segundo cuenta: esta alerta pierde valor después de 1 hora.'
  ] : [
    `Where: hourly chart. The setup ${rec}.`,
    `Price: $${d.precio}`,
    `Time: ${ahora}`,
    '',
    'WHAT TO DO NOW',
    `1. Open Catalyst, keep ${d.sym} on this strategy and switch the chart to 15m.`,
    `2. Wait for the second email: "${lado} validated on 15m". Do not enter before it.`,
    '',
    'Every second counts: this alert loses value after 1 hour.'
  ];
  return { subject, message: cab.concat(cuerpo, foot).join('\n') };
}

export async function enviarSenal(d) {
  const key = miClave();
  if (!key) return false;   // sin la access key PROPIA del usuario NO se manda ningun correo: nadie recibe nada sin configurarlo
  const id = [d.sym, d.estr, d.escena, d.clave].join('|');
  const prev = enviados();
  if (prev.includes(id)) return false;
  try { localStorage.setItem('catalyst_mail_sent', JSON.stringify(prev.concat(id).slice(-100))); } catch (_) {}
  const quien = miCorreo();
  const t = textoCorreo({ ...d, lang: d.lang || miIdioma() });
  const firma = (d.lang || miIdioma()) === 'es' ? 'Mirando desde' : 'Watching from';
  const body = { access_key: key, subject: t.subject, from_name: 'DecFreedom Catalyst', message: t.message + (quien ? `\n\n${firma}: ${quien}` : '') };
  if (quien) body.email = quien;
  try {
    const r = await fetch(W3F_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return !!j.success;
  } catch (_) { return false; }
}
