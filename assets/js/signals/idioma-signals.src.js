/* assets/js/signals/idioma-signals.js — Español / inglés para TODA la seccion Signals.
   Mismo criterio que el lobby (idioma.js): el texto fuente es ingles y aqui se traduce lo que ya esta
   pintado, nodo de texto a nodo de texto, mas atributos (placeholder, title). Asi una sola plantilla
   sirve para los dos idiomas. La eleccion vive en 'cco-idioma' (la del perfil de la plataforma). */

export const KEY = 'cco-idioma';
export const idioma = () => { try { return localStorage.getItem(KEY) === 'es' ? 'es' : 'en'; } catch (_) { return 'en'; } };
export function fijarIdioma(id) { try { localStorage.setItem(KEY, id === 'es' ? 'es' : 'en'); localStorage.setItem(KEY + '-elegido', '1'); } catch (_) {} }

/* Frases exactas (nodo de texto completo, recortado). */
const EXACTO = {
  'Search traders or assets': 'Buscar traders o activos', 'Filters': 'Filtros', 'RISK WARNING': 'AVISO DE RIESGO',
  'Signals are opinions and analysis from independent traders, not financial advice. Trading carries a high risk of losing your capital. Past results do not guarantee future results.': 'Las señales son opiniones y análisis de traders independientes, no asesoría financiera. Operar conlleva un alto riesgo de perder tu capital. Los resultados pasados no garantizan resultados futuros.',
  'Got it': 'Entendido', 'Markets': 'Mercados', 'All markets': 'Todos los mercados', 'Crypto': 'Cripto', 'Forex': 'Forex', 'Stocks': 'Acciones', 'Indices': 'Índices', 'Commodities': 'Materias primas', 'Futures': 'Futuros',
  'Share signals with your friends and earn commissions': 'Comparte señales con tus amigos y gana comisiones', 'Every unlock from the people you bring pays you 10%, for life.': 'Cada desbloqueo de la gente que traes te paga el 10 %, de por vida.', 'Referral link': 'Enlace de referido',
  'Global feed': 'Feed global', 'Following': 'Siguiendo', 'Pro Traders Program': 'Programa Pro Traders', 'Trader panel': 'Panel del trader', 'Most recent': 'Más recientes', 'Highest hit rate': 'Mayor acierto', 'Most active': 'Más activos', 'All traders': 'Todos los traders', 'Most profitable this week': 'Más rentables esta semana', 'Sort': 'Orden',
  'Traders ranking': 'Ranking de traders', 'This week': 'Esta semana', 'See full ranking': 'Ver ranking completo', 'Overall stats': 'Estadísticas generales', 'Active analysts': 'Analistas activos', 'Signals published': 'Señales publicadas', 'Average hit rate': 'Acierto promedio',
  'Trade well? Post your signals here': '¿Operas bien? Publica tus señales aquí', 'Join the Pro Traders Program, open your room and keep 75% of every unlock.': 'Únete al Programa Pro Traders, abre tu sala y quédate con el 75 % de cada desbloqueo.',
  'Signals are opinions and analysis from independent traders, not financial advice. Trading crypto can lose you part or all of your capital.': 'Las señales son opiniones y análisis de traders independientes, no asesoría financiera. Operar cripto puede hacerte perder parte o todo tu capital.',
  'Loading live signals from the market…': 'Cargando señales en vivo del mercado…', 'No signals yet. The analysts only post when a setup appears.': 'Aún no hay señales. Los analistas solo publican cuando aparece el setup.', 'No signals in this market yet.': 'Aún no hay señales en este mercado.',
  'You are not following any trader yet. Follow a trader and their signals will show here.': 'Todavía no sigues a ningún trader. Sigue a uno y sus señales aparecerán aquí.',
  'Hit rate': 'Acierto', 'Signals': 'Señales', 'Won': 'Ganadas', 'Lost': 'Perdidas', 'Follow': 'Seguir', 'Following ': 'Siguiendo', 'Certified trader': 'Trader certificado', 'DecFreedom analyst': 'Analista DecFreedom',
  'Protected signal': 'Señal protegida', 'Unlocked': 'Desbloqueada', 'Entry': 'Entrada', 'Target': 'Objetivo', 'Stop': 'Stop', 'Copy': 'Copiar', 'Full signal': 'Señal completa', 'Copy signal': 'Copiar señal', 'View full signal': 'Ver señal completa',
  'Before launch · not scored': 'Previa al lanzamiento · no puntúa', 'Resolved · 15 m': 'Resuelta · 15 m',
  'Active': 'Activa', 'Inactive · Target hit': 'Inactiva · Objetivo tocado', 'Inactive · Stopped': 'Inactiva · Stop tocado', 'Inactive · Expired': 'Inactiva · Caducada', 'Target hit': 'Objetivo tocado', 'Stopped': 'Stop tocado', 'Expired': 'Caducada', 'Long': 'Long', 'Short': 'Short',
  'Scored against the Binance spot price · 5 m candles': 'Puntuada contra el precio spot de Binance · velas de 5 m', 'Live · 5 m': 'En vivo · 5 m', 'Resolved · 5 m': 'Resuelta · 5 m', 'This signal is over': 'Esta señal ya terminó',   'Pending · waiting for entry': 'Pendiente · esperando la entrada', 'Withdrawn · entry never reached': 'Retirada · la entrada no llegó', 'Entry (waiting)': 'Entrada (en espera)', 'Entry zone from': 'Zona de entrada desde', 'Live desk': 'Mesa en vivo', 'Waiting for entry · 5 m': 'Esperando la entrada · 5 m', 'Waiting for entry · 15 m': 'Esperando la entrada · 15 m',
  'Status': 'Estado', 'Side': 'Lado', 'tap to copy': 'toca para copiar', 'Scored against the Binance spot price · 15 m candles': 'Puntuada contra el precio spot de Binance · velas de 15 m', 'Live · 15 m': 'En vivo · 15 m',
  'Since': 'Desde', 'Open now': 'Vigentes', 'Record': 'Registro', 'won / lost': 'ganadas / perdidas', 'won over scored': 'ganadas entre puntuadas', 'net · RRB 1x1.5': 'neto · RRB 1x1.5', 'every signal': 'cada señal', 'Posting hours': 'Horario de publicación', 'No signals yet': 'Aún sin señales', 'No signals yet.': 'Aún sin señales.',
  'It only posts when the setup appears, at most 2 a day, one at a time. The bars show the hours it has posted in so far, in your time zone.': 'Solo publica cuando aparece el setup, como máximo 2 al día, una a la vez. Las barras muestran las horas en que ha publicado hasta ahora, en tu zona horaria.',
  'Strategy, step by step': 'Estrategia, paso a paso', 'Public rule with pictures: trend, pullback, entry, stop and target': 'Regla pública con imágenes: tendencia, retroceso, entrada, stop y objetivo',
  'Basic plan set by the platform. Paid on-chain in BNB or USDT, one transaction. You get every signal unlocked, alerts and the live chart of each signal.': 'Plan básico fijado por la plataforma. Se paga on-chain en BNB o USDT, una transacción. Recibes cada señal desbloqueada, alertas y la gráfica en vivo de cada señal.',
  'Prices set by the trader. Paid on-chain in BNB or USDT, one transaction. You get every signal unlocked, alerts and the live chart of each signal.': 'Precios fijados por el trader. Se paga on-chain en BNB o USDT, una transacción. Recibes cada señal desbloqueada, alertas y la gráfica en vivo de cada señal.',
  'Single signal': 'Señal suelta', 'one call': 'una señal', 'Monthly': 'Mensual', '30 days, all signals': '30 días, todas las señales', 'Yearly': 'Anual', '12 months, all signals': '12 meses, todas las señales', 'Connect your wallet to follow.': 'Conecta tu wallet para seguir.', 'Connect wallet': 'Conectar wallet', 'Recent signals': 'Señales recientes',
  'Checkout for this plan opens when the payment contract is live.': 'El pago de este plan se abre cuando el contrato esté activo.',
  'Signal alerts': 'Alertas de señales', 'Which traders do you want alerts from? You can pick among the traders you follow.': '¿De qué traders quieres alertas? Puedes elegir entre los traders que sigues.', 'Select all': 'Seleccionar todos', 'Keep this browser window open in the background so the alerts can reach you. Alerts arrive in this browser only.': 'Deja esta ventana del navegador abierta en segundo plano para que te lleguen las alertas. Llegan solo a este navegador.', 'OK': 'OK',
  'You are not following any trader yet. Follow one first and their alerts will appear here.': 'Todavía no sigues a ningún trader. Sigue a uno y sus alertas aparecerán aquí.',
  'How Signals works': 'Cómo funciona Signals', 'Questions': 'Preguntas', 'The house analysts': 'Los analistas de la casa', 'If you follow signals': 'Si sigues señales', 'If you post signals': 'Si publicas señales',
  'Your signals. ': 'Tus señales. ', 'Your room.': 'Tu sala.', 'Paid on-chain.': 'Pagadas on-chain.', 'How it works': 'Cómo funciona', 'Pay the license': 'Paga la licencia', 'Set your prices and your hours': 'Fija tus precios y tu horario', 'Post from your panel': 'Publica desde tu panel', 'Get scored and paid': 'Te puntúan y te pagan', 'The split, every sale': 'El reparto, en cada venta', 'to you, straight to your wallet': 'para ti, directo a tu wallet', 'platform and referrer': 'plataforma y referido', 'Rules.': 'Reglas.', 'Connect wallet to apply': 'Conecta tu wallet para aplicar', 'Payment opens when the Signals contract is live.': 'El pago se abre cuando el contrato de Signals esté activo.',
  'Open a room on DecFreedom, post your calls to paying followers and build a public track record that nobody can fake.': 'Abre una sala en DecFreedom, publica tus señales a seguidores que pagan y construye un historial público que nadie puede falsear.',
  'One license, paid from your wallet in BNB or USDT. No exam, no interview. Renew when it ends.': 'Una licencia, pagada desde tu wallet en BNB o USDT. Sin examen ni entrevista. Renueva cuando termine.',
  'One transaction from your wallet. The contract activates your room the same second.': 'Una transacción desde tu wallet. El contrato activa tu sala al instante.',
  'Single, monthly and yearly. And the hours you post in: followers choose you by that, so it is required and shown on your profile.': 'Suelta, mensual y anual. Y las horas en que publicas: los seguidores te eligen por eso, así que es obligatorio y se muestra en tu perfil.',
  'Chart photo, title, asset (crypto, stocks, forex…), side, leverage, entry, target, stop and one explanation. RRB is computed for you. Charts and Trading Demo are free from the same panel.': 'Foto de la gráfica, título, activo (cripto, acciones, forex…), lado, apalancamiento, entrada, objetivo, stop y una explicación. El RRB se calcula solo. Charts y Trading Demo son gratis desde el mismo panel.',
  'Each signal is verified against the real price when its window closes. Every sale is split by the contract in the same transaction.': 'Cada señal se verifica contra el precio real al cerrar su ventana. Cada venta la reparte el contrato en la misma transacción.',
  'Signals are your own analysis, never financial advice, and your texts cannot promise returns. Every signal carries its RRB. Leaking other traders\' paid content, fake results or abuse ends the license with no refund. Your hit rate is public and computed automatically: protect it.': 'Las señales son tu propio análisis, nunca asesoría financiera, y tus textos no pueden prometer ganancias. Cada señal lleva su RRB. Filtrar contenido de pago de otros traders, resultados falsos o abusos terminan la licencia sin reembolso. Tu acierto es público y se calcula solo: cuídalo.',
  'New signal': 'Nueva señal', 'Fill it in order. Followers get it the second you send it; the public feed only sees the asset, the time and the RRB.': 'Rellénalo en orden. Tus seguidores la reciben al instante; el feed público solo ve el activo, la hora y el RRB.', 'Title': 'Título', 'optional': 'opcional', 'Asset': 'Activo', 'Market': 'Mercado', 'Timeframe': 'Temporalidad', 'Leverage': 'Apalancamiento', 'Explanation': 'Explicación', 'Send signal': 'Enviar señal', 'How is it scored?': '¿Cómo se puntúa?',
  'RRB is computed from your entry, target and stop. Followers see it before they open the signal.': 'El RRB se calcula con tu entrada, objetivo y stop. Los seguidores lo ven antes de abrir la señal.', 'Preview · what followers see in the feed': 'Vista previa · lo que ven tus seguidores en el feed', 'Encrypted for your followers. Revealed and scored when the window closes.': 'Cifrada para tus seguidores. Se revela y se puntúa al cerrar la ventana.',
  'Charts': 'Charts', 'Technical analysis, live': 'Análisis técnico, en vivo', 'Trading Demo': 'Trading Demo', 'Practice without risk': 'Practica sin riesgo', 'Free': 'Gratis', 'required': 'obligatorio', 'to': 'a', 'Shown on your profile. Followers pick traders by this.': 'Se muestra en tu perfil. Los seguidores eligen traders por esto.', 'My prices': 'Mis precios', 'Single, monthly, yearly': 'Suelta, mensual, anual', 'Guide': 'Guía', 'Step by step, EN / ES': 'Paso a paso, EN / ES', 'Followers': 'Seguidores', 'Earned': 'Ganado',
  'Strategy': 'Estrategia', 'Step 1 · Trend': 'Paso 1 · Tendencia', '21 EMA above 55 EMA': 'EMA 21 sobre EMA 55', 'Step 2 · Pullback': 'Paso 2 · Retroceso', 'Dip under the 21 EMA and reclaim it': 'Baja de la EMA 21 y la recupera', 'Step 3 · Entry, stop, target': 'Paso 3 · Entrada, stop, objetivo', 'Stop 2 ATR, target 1.5 times the risk': 'Stop a 2 ATR, objetivo 1,5 veces el riesgo', 'Step 4 · Management and scoring': 'Paso 4 · Gestión y puntuación', '48 hours, one at a time, max 2 a day': '48 horas, una a la vez, máximo 2 al día',
  'Only longs when the 21 period EMA is above the 55 (uptrend) and only shorts when it is below. No trend, no trade.': 'Solo longs cuando la EMA de 21 está sobre la de 55 (tendencia alcista) y solo shorts cuando está debajo. Sin tendencia, no hay operación.',
  'A candle closes under the 21 EMA and the next one closes back above it, with RSI 14 between 42 and 66 (not stretched). That close is the signal.': 'Una vela cierra bajo la EMA 21 y la siguiente vuelve a cerrar por encima, con RSI 14 entre 42 y 66 (sin sobreextensión). Ese cierre es la señal.',
  'Entry at the signal close. Stop at 2 ATR (14) away. The target is always 1.5 times the distance to the stop: RRB 1x1.5, which breaks even at a 40% hit rate.': 'Entrada en el cierre de la señal. Stop a 2 ATR (14). El objetivo siempre es 1,5 veces la distancia al stop: RRB 1x1.5, que empata con un 40 % de acierto.',
  'Target touched first: won. Stop touched first: lost. Both in the same candle: lost. Nothing in 48 hours: expired, no score. Verified against the Binance spot price.': 'Objetivo tocado primero: ganada. Stop tocado primero: perdida. Ambos en la misma vela: perdida. Nada en 48 horas: caduca, sin puntuar. Verificado contra el precio spot de Binance.',
  'Tested on 50 days of real 15 minute candles (467 signals): 46% hit rate overall, 44 to 48% on each coin. A modest edge, not a promise. Signals are analysis, not financial advice.': 'Probado en 50 días de velas reales de 15 minutos (467 señales): 46 % de acierto global, entre 44 y 48 % por moneda. Una ventaja modesta, no una promesa. Las señales son análisis, no asesoría financiera.',
  'Referral link copied. You earn 10% of every unlock from the people you bring.': 'Enlace de referido copiado. Ganas el 10 % de cada desbloqueo de la gente que traes.', 'Connect your wallet to get your referral link.': 'Conecta tu wallet para obtener tu enlace de referido.', 'Signal copied: entry, target, stop and RRB.': 'Señal copiada: entrada, objetivo, stop y RRB.', 'Could not copy on this browser.': 'No se pudo copiar en este navegador.',
  'Only certified traders can open the panel.': 'Solo los traders certificados pueden abrir el panel.', 'Asset, entry, target and stop are required.': 'Activo, entrada, objetivo y stop son obligatorios.', 'Set your posting hours (from and to must differ).': 'Fija tu horario de publicación (inicio y fin deben ser distintos).', 'Sending opens when the Signals engine is live. Nothing was sent.': 'El envío se abre cuando el motor de Signals esté activo. No se envió nada.', 'Your prices are set in the contract when it is live: single, monthly and yearly.': 'Tus precios se fijan en el contrato cuando esté activo: suelta, mensual y anual.', 'That image could not be read.': 'No se pudo leer esa imagen.',
  'Disclaimer': 'Aviso legal', 'Back': 'Atrás', 'Signals': 'Señales',
  'Bitcoin desk. Trend pullbacks on the 15 minute chart, one idea at a time.': 'Mesa de Bitcoin. Retrocesos en tendencia en la gráfica de 15 minutos, una idea a la vez.', 'Ethereum desk. Same discipline: trend, pullback, defined risk.': 'Mesa de Ethereum. La misma disciplina: tendencia, retroceso, riesgo definido.', 'Solana desk. Fast market, strict rules.': 'Mesa de Solana. Mercado rápido, reglas estrictas.', 'XRP desk. Patient entries, fixed 1:1.5 reward to risk.': 'Mesa de XRP. Entradas pacientes, riesgo-beneficio fijo 1x1.5.', 'BNB desk. Trend first, then the pullback.': 'Mesa de BNB. Primero la tendencia, luego el retroceso.', 'Market data could not be loaded.': 'No se pudieron cargar los datos de mercado.', 'No market data.': 'Sin datos de mercado.', 'No match. You can type any symbol.': 'Sin coincidencias. Puedes escribir cualquier símbolo.', 'Stock': 'Acción', 'Contracts': 'Contratos'
};
/* Patrones con partes variables. */
const PATRON = [
  [/^This signal is no longer valid: (target hit|stopped|expired)\. (It stays on the record\.|It was scored on real candles before the launch and does not count in the record\.)$/, (m) => `Esta señal ya no es válida: ${{ 'target hit': 'objetivo tocado', stopped: 'stop tocado', expired: 'caducada' }[m[1]]}. ${m[2].startsWith('It stays') ? 'Queda en el historial.' : 'Se calificó sobre velas reales antes del lanzamiento y no cuenta en el historial.'}`],
  [/^(\d+) signals? · (—|\d+%) hit$/, (m) => `${m[1]} señales · ${m[2]} acierto`],
  [/^(\d+)\/(\d+) scored$/, (m) => `${m[1]}/${m[2]} puntuadas`],
  [/^(\d+) of (\d+) scored signals needed for a hit rate · (\d+) signals · (.+)$/, (m) => `faltan ${m[2]} señales puntuadas para el acierto (${m[1]}) · ${m[3]} señales · ${hace(m[4])}`],
  [/^(\d+)% hit rate · (\d+) signals · (.+)$/, (m) => `${m[1]} % de acierto · ${m[2]} señales · ${hace(m[3])}`],
  [/^(\d+) day(s?)$/, (m) => `${m[1]} día${m[2] ? 's' : ''}`],
  [/^([\d.]+)\/day · ([\d.]+)\/week$/, (m) => `${m[1]}/día · ${m[2]}/semana`],
  [/^active signals?$/, () => 'señales activas'],
  [/^(.+) to (.+) · your time \((.+)\)$/, (m) => `${m[1]} a ${m[2]} · tu hora (${m[3]})`],
  [/^Follow (.+)$/, (m) => `Seguir a ${m[1]}`],
  [/^Follow (.+) to see the full signal$/, (m) => `Sigue a ${m[1]} para ver la señal completa`],
  [/^New signal for$/, () => 'Nueva señal de'],
  [/^(.+) · Crypto$/, (m) => `${hace(m[1])} · Cripto`],
  [/^Wallet …(\w{4}) connected\. Checkout opens when the payment contract is live\.$/, (m) => `Wallet …${m[1]} conectada. El pago se abre cuando el contrato esté activo.`],
  [/^Wallet …(\w{4}) connected\. Payment opens when the Signals contract is live; your wallet shows the exact amount before signing\.$/, (m) => `Wallet …${m[1]} conectada. El pago se abre cuando el contrato de Signals esté activo; tu wallet muestra el importe exacto antes de firmar.`],
  [/^Signed in as …(\w{4}) · (owner|license active)$/, (m) => `Conectado como …${m[1]} · ${m[2] === 'owner' ? 'owner' : 'licencia activa'}`],
  [/^Pay the license · \$(\d+)$/, (m) => `Pagar la licencia · $${m[1]}`],
  [/^(.+) on the 15 minute chart\. One written rule, the same every time\. Nothing is decided by hand: every browser recomputes these signals from public candles\.$/, (m) => `${m[1]} en la gráfica de 15 minutos. Una regla escrita, la misma siempre. Nada se decide a mano: cada navegador recalcula estas señales desde velas públicas.`],
  [/^(Long|Short) · (.+)$/, (m) => `${m[1]} · ${hace(m[2])}`],
  [/^(\d+)$/, (m) => m[1]]
];
const hace = (t) => t.replace(/^just now$/, 'ahora mismo').replace(/^(\d+) min ago$/, 'hace $1 min').replace(/^(\d+) h ago$/, 'hace $1 h').replace(/^(\d+) d ago$/, 'hace $1 d');
const ATRIB = { 'This signal is over': 'Esta señal ya terminó', 'Search traders or assets': 'Buscar traders o activos', 'Signal alerts': 'Alertas de señales', 'How Signals works': 'Cómo funciona Signals', 'My profile': 'Mi perfil', 'Disconnect': 'Desconectar', 'Copy my referral link': 'Copiar mi enlace de referido', 'Auto: ': 'Auto: ', 'Search: BTC, Apple, EUR/USD, gold…': 'Buscar: BTC, Apple, EUR/USD, oro…', 'The idea, the invalidation, how you manage the trade.': 'La idea, la invalidación, cómo gestionas la operación.', 'BTC retest of the weekly key zone': 'Retest de BTC en la zona clave semanal' };

function traducirTexto(tx) {
  const t = tx.trim(); if (!t) return null;
  if (EXACTO[t]) return tx.replace(t, EXACTO[t]);
  for (const [re, f] of PATRON) { const m = t.match(re); if (m) { const r = f(m); if (r !== t) return tx.replace(t, r); } }
  const h = hace(t); if (h !== t) return tx.replace(t, h);
  return null;
}
const SALTAR = new Set(['SCRIPT', 'STYLE', 'SVG', 'CODE']);
/* Traduce todo lo que cuelga de `root` (nodos de texto y atributos). Guarda el original para poder volver a ingles. */
export function traducir(root, aEs) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => { let p = n.parentNode; while (p && p !== root) { if (SALTAR.has(p.tagName)) return NodeFilter.FILTER_REJECT; p = p.parentNode; } return NodeFilter.FILTER_ACCEPT; } });
  const nodos = []; let n; while ((n = w.nextNode())) nodos.push(n);
  for (const nd of nodos) {
    if (aEs) {
      if (nd._en == null) { const r = traducirTexto(nd.nodeValue); if (r != null) { nd._en = nd.nodeValue; nd.nodeValue = r; } }
    } else if (nd._en != null) { nd.nodeValue = nd._en; nd._en = null; }
  }
  root.querySelectorAll('[placeholder],[title]').forEach((el) => {
    for (const a of ['placeholder', 'title']) {
      const v = el.getAttribute(a); if (v == null) continue;
      if (aEs) { if (el['_en_' + a] == null) { const k = Object.keys(ATRIB).find((x) => v === x || (x.endsWith(' ') && v.startsWith(x))); if (k) { el['_en_' + a] = v; el.setAttribute(a, v.startsWith(k) && k.endsWith(' ') ? v : ATRIB[k]); } } }
      else if (el['_en_' + a] != null) { el.setAttribute(a, el['_en_' + a]); el['_en_' + a] = null; }
    }
  });
}
