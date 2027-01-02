/* assets/js/tutoriales.js — Guiones del tutorial guiado de cada seccion (EN + ES).
   Cada paso apunta a un elemento REAL de la pantalla por selector; si no esta (p. ej. hace falta wallet),
   el motor lo salta. Los textos describen lo que ese boton hace hoy; nada de promesas.
   Los pasos de la cinta (perfil, wallet, Contracts) los agrega cabecera-comun.js al principio. */

const P = (sel, t, p, t_es, p_es) => ({ sel, en: { t, p }, es: { t: t_es, p: p_es } });

export const TUTORIALES = {
  swap: {
    intro: {
      en: ['Buy and sell any BNB Chain coin from your own wallet through PancakeSwap, in one transaction. Fee: 1%, with a 1% cap written in the contract.', 'Nothing leaves your wallet until you sign. The platform never holds your funds.'],
      es: ['Compra y vende cualquier moneda de BNB Chain desde tu propia wallet a través de PancakeSwap, en una sola transacción. Comisión: 1 %, con tope del 1 % escrito en el contrato.', 'Nada sale de tu wallet hasta que firmas. La plataforma nunca custodia tus fondos.']
    },
    pasos: [
      P('#sw-tok-from', 'Coin you pay with', 'Tap it to choose the coin you are selling. Your balance for that coin shows under the box.', 'Moneda con la que pagas', 'Tócala para elegir la moneda que vendes. Debajo de la caja ves tu saldo de esa moneda.'),
      P('#sw-amt', 'Amount', 'Type how much you want to swap. The estimated value in dollars appears underneath.', 'Cantidad', 'Escribe cuánto quieres cambiar. Debajo aparece el valor estimado en dólares.'),
      P('#sw-max', 'Max', 'Fills in your whole balance of that coin in one tap.', 'Máximo', 'Pone todo tu saldo de esa moneda de un toque.'),
      P('#sw-flip', 'Reverse the pair', 'Swaps the two coins: what you were buying becomes what you sell.', 'Invertir el par', 'Intercambia las dos monedas: lo que ibas a comprar pasa a ser lo que vendes.'),
      P('#sw-tok-to', 'Coin you receive', 'Tap it to choose what you get. The amount you will receive is estimated live from PancakeSwap.', 'Moneda que recibes', 'Tócala para elegir qué recibes. La cantidad que recibirás se estima en vivo desde PancakeSwap.'),
      P('#sw-find-inp', 'Find any coin', 'Search by name or paste a contract address to trade a coin that is not in the list.', 'Busca cualquier moneda', 'Busca por nombre o pega la dirección del contrato para operar una moneda que no está en la lista.'),
      P('#sw-go', 'Swap', 'Opens your wallet to sign. The first time with a coin it may ask for an approval first; that is normal.', 'Cambiar', 'Abre tu wallet para firmar. La primera vez con una moneda puede pedir antes una aprobación; es normal.'),
      P('#sw-listbtn', 'List your token', 'Have your own token? Here you can list it for sale with a 30 day buyer guarantee.', 'Lista tu token', '¿Tienes tu propio token? Aquí puedes ponerlo a la venta con garantía de 30 días para el comprador.')
    ]
  },
  launchpad: {
    intro: {
      en: ['For about 5 USD in BNB, the Launchpad deploys your BEP-20 token from a public factory: no mint function, no hidden pauses, code already verified on BscScan.', 'Your coin is born with its own page inside the platform and you can sell it in the Swap right away.'],
      es: ['Por unos 5 USD en BNB, el Launchpad despliega tu token BEP-20 desde una fábrica pública: sin función de acuñar más, sin pausas ocultas y con el código ya verificado en BscScan.', 'Tu moneda nace con su propia página dentro de la plataforma y puedes venderla en el Swap al momento.']
    },
    pasos: [
      P('#lpl-create', 'Create', 'Starts the assistant to create your coin: name, symbol, supply and logo. You sign the deployment from your wallet.', 'Crear', 'Abre el asistente para crear tu moneda: nombre, símbolo, cantidad y logo. El despliegue lo firmas desde tu wallet.'),
      P('#lpl-learn', 'Learn more', 'Read this before creating: what the factory does, what it costs and what you get. We recommend it.', 'Saber más', 'Léelo antes de crear: qué hace la fábrica, qué cuesta y qué recibes. Te lo recomendamos.'),
      P('#lpl-q', 'Search', 'Find any coin created here by name, symbol or contract address.', 'Buscar', 'Encuentra cualquier moneda creada aquí por nombre, símbolo o dirección de contrato.'),
      P('#lpl-mycoins', 'My coins', 'The list of coins created with your wallet, each with its own page.', 'Mis monedas', 'La lista de monedas creadas con tu wallet, cada una con su página.'),
      P('#lpl-ft', 'Featured tokens', 'Paid spots at the top of the Launchpad. Position 1 is the most visible; the lower the number, the higher the coin shows.', 'Tokens destacados', 'Espacios de pago en lo alto del Launchpad. La posición 1 es la más visible; cuanto más bajo el número, más arriba sale la moneda.'),
      P('#lpl-ft-get', 'Get a spot', 'Buy one of those spots for your coin with a monthly payment in BNB, straight from the contract.', 'Reservar un espacio', 'Compra uno de esos espacios para tu moneda con un pago mensual en BNB, directo al contrato.'),
      P('#lpl-latest', 'Latest tokens', 'New coins as they appear. A green 0 LIQ tag means the coin has no liquidity pool yet: its creator sells it directly in List Your Token, usually very cheap, to raise liquidity for the project.', 'Últimos tokens', 'Las monedas nuevas según aparecen. La etiqueta verde 0 LIQ significa que la moneda aún no tiene pool de liquidez: su creador la vende directamente en List Your Token, normalmente muy barata, para reunir liquidez para el proyecto.'),
      P('.lpl-viewall', 'View all', 'The full catalogue, with search and filters.', 'Ver todo', 'El catálogo completo, con buscador y filtros.')
    ]
  },
  listing: {
    intro: {
      en: ['A special presale for coin creators with no liquidity: list your token with its logo and sell it straight from the platform at a fixed starting price that rises with the impact of each buy.', 'Guaranteed for the buyer: for 30 days only the person who bought can reverse their own purchase and get their BNB back, and no later seller can drain the liquidity from under them. After the lock, you withdraw your earnings with a 5% fee.'],
      es: ['Una preventa especial para creadores de monedas sin liquidez: publica tu token con su logo y véndelo directo desde la plataforma a un precio fijo inicial que sube con el impacto de cada compra.', 'Con garantía para el comprador: durante 30 días solo quien compró puede revertir su propia compra y recuperar su BNB, y ningún vendedor posterior puede dejarlo sin liquidez. Pasado el candado, retiras tus ganancias con una comisión del 5 %.']
    },
    pasos: [
      P('#lt-toggle', 'My tokens', 'Switches to the list of tokens you already listed: sales, lock time left and withdrawals.', 'Mis tokens', 'Cambia a la lista de tokens que ya publicaste: ventas, tiempo de candado restante y retiros.'),
      P('#lt-contract', 'Contract address', 'Paste the address of your token on BNB Chain.', 'Dirección del contrato', 'Pega la dirección de tu token en BNB Chain.'),
      P('#lt-price', 'Price', 'What one token costs the buyer. You choose it.', 'Precio', 'Lo que un token le cuesta al comprador. Lo eliges tú.'),
      P('#lt-amount', 'Amount for sale', 'How many tokens you put up for sale. You approve exactly this amount from your wallet.', 'Cantidad en venta', 'Cuántos tokens pones a la venta. Apruebas exactamente esta cantidad desde tu wallet.'),
      P('#lt-drop', 'Logo', 'Drop the image of your token. It is compressed here, in your browser, before saving.', 'Logo', 'Suelta la imagen de tu token. Se comprime aquí, en tu navegador, antes de guardarla.'),
      P('#lt-list-btn', 'List token', 'Signs the listing from your wallet. From then on your token can be bought in the Swap.', 'Publicar token', 'Firma la publicación desde tu wallet. A partir de ahí tu token se puede comprar en el Swap.')
    ]
  },
  terminal: {
    intro: {
      en: ['The Terminal reads new BNB Chain tokens and shows you, before you buy, what their contract allows today: whether you can sell, what taxes it has, whether the owner can mint or pause, and who that owner is.', 'It is an automated reading of public data, not a recommendation or an audit. It does not predict price.'],
      es: ['El Terminal lee los tokens nuevos de BNB Chain y te muestra, antes de comprar, lo que su contrato permite hoy: si puedes vender, qué impuestos tiene, si el dueño puede acuñar o pausar, y quién es ese dueño.', 'Es una lectura automática de datos públicos, no una recomendación ni una auditoría. No predice el precio.']
    },
    pasos: [
      P('#tm-search', 'Search', 'Type a token name, a contract or a wallet address to open it.', 'Buscar', 'Escribe el nombre de un token, un contrato o una dirección de wallet para abrirlo.'),
      P('#tm-bell', 'Price alerts', 'Set alerts on a price. They fire in this browser while the page is open.', 'Alertas de precio', 'Pon alertas sobre un precio. Saltan en este navegador mientras la página esté abierta.'),
      P('#tm-poswidget', 'Your positions', 'Quick view of the positions you have open.', 'Tus posiciones', 'Vista rápida de las posiciones que tienes abiertas.'),
      P('.tm-nav-b', 'New pairs, live', 'The feed of pairs as they are created on the chain. The other tabs: My tokens, Verifications, Alerts and History.', 'Pares nuevos, en vivo', 'El flujo de pares según se crean en la cadena. Las otras pestañas: Mis tokens, Verificaciones, Alertas e Historial.'),
      P('#tm-filtros', 'Filters', 'Narrow the feed by what matters to you.', 'Filtros', 'Acota el flujo por lo que te importa.'),
      P('#tm-refs', 'Referrals', 'Your referral link for this section.', 'Referidos', 'Tu enlace de referido de esta sección.'),
      P('#tm-feed', 'The list', 'Each row is a token with its verdicts: can you sell, taxes, owner powers. Tap one to see the full reading.', 'La lista', 'Cada fila es un token con sus veredictos: si se puede vender, impuestos, poderes del dueño. Toca uno para ver la lectura completa.'),
      P('#tm-cp', 'Chart', 'Price of the selected token with timeframes from 1 minute to 1 day.', 'Gráfica', 'Precio del token elegido con temporalidades de 1 minuto a 1 día.')
    ]
  },
  rewards: {
    intro: {
      en: ['Every service sends part of its fee to this contract. Half goes to the team at once; the other half is the month\'s pool, split among the wallets that paid that month in proportion to what they paid.', 'No deposits, nothing locked. Everything here is read from the contract.'],
      es: ['Cada servicio envía parte de su comisión a este contrato. La mitad va al equipo al momento; la otra mitad es el fondo del mes, repartido entre las wallets que pagaron ese mes en proporción a lo que pagaron.', 'Sin depósitos, nada bloqueado. Todo lo de aquí se lee del contrato.']
    },
    pasos: [
      P('#rw-state', 'This month', 'Where the month stands: what has come in and when it is shared out.', 'Este mes', 'Cómo va el mes: lo que ha entrado y cuándo se reparte.'),
      P('#rw-chart', 'History', 'What the pool shared each month.', 'Historial', 'Lo que repartió el fondo cada mes.'),
      P('#rw-you', 'Your month', 'What your wallet paid this month and what that entitles you to.', 'Tu mes', 'Lo que tu wallet pagó este mes y lo que eso te corresponde.'),
      P('#rw-claim', 'Claim', 'When you have something pending, this sends it to your wallet. You sign it yourself.', 'Reclamar', 'Cuando tienes algo pendiente, esto lo envía a tu wallet. Lo firmas tú.'),
      P('#rw-bell', 'Notify me', 'Turns on a browser notice when there is something to claim.', 'Avisarme', 'Activa un aviso del navegador cuando haya algo que reclamar.'),
      P('#rw-tabla', 'Public ledger', 'Who is earning, live from the chain.', 'Libro público', 'Quién está ganando, en vivo desde la cadena.')
    ]
  },
  shield: {
    intro: {
      en: ['Shield reads your wallet and shows which contracts have permission to move your coins, how much and since when. You revoke in one click, signing yourself.', 'It never asks for your key or your seed phrase. Full access for 30 days with one small payment in BNB, read live from the contract.'],
      es: ['Shield lee tu wallet y te muestra qué contratos tienen permiso para mover tus monedas, cuánto y desde cuándo. Revocas en un clic, firmando tú.', 'Nunca pide tu clave ni tu frase semilla. Acceso completo durante 30 días con un pago pequeño en BNB, leído en vivo del contrato.']
    },
    pasos: [
      P('#shd-conn', 'Connect', 'Connect your wallet to see the price and unlock the tools.', 'Conectar', 'Conecta tu wallet para ver el precio y desbloquear las herramientas.'),
      P('#shd-scan', 'Permission scan', 'Every approval your wallet ever gave, with the risky ones flagged. Revoke from here.', 'Escaneo de permisos', 'Todas las aprobaciones que tu wallet dio alguna vez, con las peligrosas marcadas. Revoca desde aquí.'),
      P('#shd-sim', 'Contract check', 'Paste any contract before signing and see what it can do.', 'Revisar un contrato', 'Pega cualquier contrato antes de firmar y mira qué puede hacer.'),
      P('#shd-emerg', 'Emergency evacuation', 'If your wallet is compromised, move all your tokens to a safe wallet fast.', 'Evacuación de emergencia', 'Si tu wallet está comprometida, mueve todos tus tokens a una wallet segura rápido.'),
      P('#shd-watch', 'Wallet Watcher', 'Follow any wallet on the chain: tokens, balance and live moves.', 'Vigilar una wallet', 'Sigue cualquier wallet de la cadena: tokens, saldo y movimientos en vivo.'),
      P('#shd-hash', 'Verify a transaction', 'Paste a transaction hash and confirm it really went through and who sent what to whom.', 'Verificar una transacción', 'Pega el hash de una transacción y confirma que de verdad pasó y quién envió qué a quién.'),
      P('#shd-poison', 'Address poison check', 'Finds fake lookalike addresses planted by scammers in your history.', 'Direcciones envenenadas', 'Encuentra direcciones falsas casi idénticas que los estafadores siembran en tu historial.'),
      P('#shd-gas', 'Free gas', 'Out of BNB and stuck? Claim a small amount of gas to move your funds. Free, once a month.', 'Gas gratis', '¿Sin BNB y atascado? Reclama un poco de gas para mover tus fondos. Gratis, una vez al mes.'),
      P('#shd-lista', 'Wallet blacklist', 'Check a wallet against scam reports before sending. You can report one too.', 'Lista negra de wallets', 'Revisa una wallet contra reportes de estafa antes de enviar. También puedes reportar una.')
    ]
  },
  analysis: {
    intro: {
      en: ['Welcome to the DecFreedom analysis desk: professional, high-frequency tools, each with its own card. Pay for one and every premium tool unlocks for your whole subscription; Chart and Trading Demo are always free.', 'Trend, liquidity, swing zones, pivots and VWAP, each one a tap away. Nothing here is financial advice.'],
      es: ['Bienvenido a la mesa de análisis de DecFreedom: herramientas profesionales de alta frecuencia, cada una con su tarjeta. Paga una y se abren todas las premium durante tu suscripción; Chart y Trading Demo son siempre gratis.', 'Tendencia, liquidez, zonas swing, pivotes y VWAP, cada una a un toque. Nada de esto es asesoría financiera.']
    },
    pasos: [
      P('#an-q', 'Search', 'Find a tool, indicator or strategy by name.', 'Buscar', 'Encuentra una herramienta, indicador o estrategia por nombre.'),
      P('#an-colab', 'Referral', 'Your referral link for Analysis.', 'Referidos', 'Tu enlace de referido de Analysis.'),
      P('.an-card', 'S-Trend 2.0, Chart, Trading Demo', 'S-Trend 2.0 detects the trend at high frequency (best traded on 45m). Chart is free technical analysis with AI-assisted ranges. Trading Demo is free practice with limit, stop and take-profit and your own track record.', 'S-Trend 2.0, Chart, Trading Demo', 'S-Trend 2.0 detecta la tendencia a alta frecuencia (mejor operarla en 45m). Chart es análisis técnico gratis con rangos asistidos por IA. Trading Demo es práctica gratis con órdenes límite, stop y take-profit y tu propio historial.'),
      P('#an-grid', 'The premium catalogue', 'One subscription opens them all: Liquidity Pool reads where liquidity sits; Hair Pool marks swing zones where price tends to reverse; Smart Pool gives trends, pivots and support and resistance; VWAP Pro trades the VWAP with an assistant; Reacting Zone maps reaction zones; Multi chart shows several live charts down to one-second candles.', 'El catálogo premium', 'Una suscripción las abre todas: Liquidity Pool lee dónde está la liquidez; Hair Pool marca zonas swing donde el precio suele revertir; Smart Pool da tendencias, pivotes y soportes y resistencias; VWAP Pro opera el VWAP con un asistente; Reacting Zone mapea zonas de reacción; Multi chart muestra varias gráficas en vivo hasta velas de un segundo.'),
      P('#an-disc-link', 'Disclaimer', 'Read it again any time.', 'Aviso legal', 'Vuelve a leerlo cuando quieras.')
    ]
  },
  signals: {
    intro: {
      en: ['Signals is a marketplace of trading calls. Every signal is published with entry, target and stop, and is scored automatically against the real price: won, lost or expired. No one edits the record.', 'Five house analysts publish from the start. Follow a trader to see their full signals; the Pro Traders Program lets verified traders publish their own.'],
      es: ['Signals es un mercado de señales de trading. Cada señal se publica con entrada, objetivo y stop, y se califica sola contra el precio real: ganada, perdida o caducada. Nadie edita el historial.', 'Cinco analistas de la casa publican desde el inicio. Sigue a un trader para ver sus señales completas; el Pro Traders Program permite a traders verificados publicar las suyas.']
    },
    pasos: [
      P('#sg-q', 'Search', 'Find traders or assets.', 'Buscar', 'Encuentra traders o activos.'),
      P('#sg-mk', 'Markets', 'Filter the feed by market: crypto, forex, stocks, indices, commodities, futures.', 'Mercados', 'Filtra el feed por mercado: cripto, forex, acciones, índices, materias primas, futuros.'),
      P('#sg-feed', 'The feed', 'Each card is a signal: trader, asset, side, RRB and status. Locked ones open when you follow the trader; tap Full signal for the chart with the position drawn.', 'El feed', 'Cada tarjeta es una señal: trader, activo, lado, RRB y estado. Las bloqueadas se abren al seguir al trader; toca Full signal para ver la gráfica con la posición dibujada.'),
      P('#sg-rk', 'Ranking', 'Traders ordered by verified results. Hit rate shows only after 10 scored signals.', 'Ranking', 'Traders ordenados por resultados verificados. El acierto se muestra solo después de 10 señales calificadas.'),
      P('#sg-gs', 'Stats', 'Live totals of the whole marketplace.', 'Estadísticas', 'Totales en vivo de todo el mercado.'),
      P('#b-cert', 'Pro Traders Program', 'How to become a verified trader and publish your own signals.', 'Pro Traders Program', 'Cómo convertirte en trader verificado y publicar tus propias señales.'),
      P('#b-ref', 'Referral link', 'Copy your link and share it.', 'Enlace de referido', 'Copia tu enlace y compártelo.'),
      P('#b-bell', 'Alerts', 'Choose which traders notify you when they publish.', 'Alertas', 'Elige qué traders te avisan cuando publican.'),
      P('#b-disc', 'Disclaimer', 'The rules you accepted. Read them again any time.', 'Aviso legal', 'Las reglas que aceptaste. Vuelve a leerlas cuando quieras.')
    ]
  }
};

/* Pasos de la cinta, iguales en todas las secciones (cabecera-comun los antepone). */
export const PASOS_CINTA = [
  P('#cc-hdr .cc-perfil', 'Your profile', 'Your photo, balances, subscriptions and language. Change the language here and the whole platform follows.', 'Tu perfil', 'Tu foto, saldos, suscripciones e idioma. Cambia el idioma aquí y toda la plataforma lo sigue.'),
  P('#cc-hdr .cc-dir', 'Your wallet', 'The last 4 characters of the connected wallet and, when the section is paid, the days you have left. Tap to switch wallet or disconnect.', 'Tu wallet', 'Los últimos 4 caracteres de la wallet conectada y, cuando la sección es de pago, los días que te quedan. Toca para cambiar de wallet o desconectar.'),
  P('#cc-hdr .cc-con', 'Contracts', 'Every contract of the platform, verified and public.', 'Contratos', 'Todos los contratos de la plataforma, verificados y públicos.')
];
