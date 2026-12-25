/* ================================================================
   JESÚS — Asistente de DecFreedom
   SOLO EN ESPAÑOL, a propósito. Mantener dos idiomas obliga a duplicar
   cada respuesta y a que las dos versiones se desincronicen con el
   tiempo. Quien lo necesite en otro idioma tiene el traductor del
   navegador, que hoy funciona muy bien.
   Base de conocimiento. ÚNICO archivo a editar para cambiar lo que
   sabe o lo que dice. El motor (motor.js) no se toca.

   ── ESTADO ACTUAL DE LA PLATAFORMA (dic 2026) ────────────────
   Lo que hay: Spot, Swap, Launchpad, List Your Token, Terminal,
   Shield, Analysis (17 herramientas, un pase), Rewards, Academy,
   Referidos, Contracts (transparencia).
   Lo que SE RETIRÓ y NO se menciona como vigente: los bots de trading
   (Smart Grid, DCA, Acumulador, Cash Out), los futuros, las órdenes
   límite/TP/SL, el saldo de gas para bots, el Prize Pool y el Mercado P2P.
   Spot 2.0 es a MERCADO, no custodial, SIN comisión nuestra, y solo el
   dueño cierra su posición (no hay keeper ni ayudante automático).

   ── CÓMO ESCRIBIR AQUÍ ──────────────────────────────────────
   1. CORTO. Dos o tres frases. Lo demás se ofrece con "more".
   2. VARIANTES. Mínimo tres por respuesta cuando se pueda.
   3. HONESTO. Nada de promesas de ganancias. Si algo puede salir
      mal, se dice. Preferimos un usuario informado a uno ilusionado.
   4. NUNCA INVENTAR. Sin dato confirmado: se dice y se ofrece hablar
      con una persona.
================================================================ */

window.NP_BOT_KB = {

  bot: {
    name:   'Jesús',
    role:   'Asistente de DecFreedom',
    avatar: 'assets/img/jesus-avatar.webp?v=2',

    greeting: [
      'Hola, soy **Jesús**. Estoy aquí para ayudarte.\n\n¿Qué necesitas?',
      '¡Hola! Mi nombre es **Jesús**, de DecFreedom.\n\nDime en qué te ayudo.',
      'Buenas. Soy **Jesús**.\n\n¿En qué puedo ayudarte hoy?',
      'Hola, ¿qué tal? Le atiende **Jesús**.\n\nCuéntame qué necesitas.',
      '¡Hola! Soy **Jesús**, del equipo de DecFreedom.\n\n¿Qué te gustaría saber?',
      'Buenas, mi nombre es **Jesús**.\n\nEstoy para lo que necesites.',
      'Hola. **Jesús** al habla, de DecFreedom.\n\n¿Cómo te ayudo?',
      '¿Qué tal? Soy **Jesús**.\n\nPregúntame lo que quieras.',
      'Hola, soy **Jesús** y llevo la atención de DecFreedom.\n\nDime qué necesitas.',
      'Buenas. Soy **Jesús**, encantado.\n\n¿En qué te puedo ayudar?'
    ],

    /* Cuando dice "sí" o "guíame": se le orienta y él elige. Nada de
       empujar un producto; se le muestran los servicios que hay hoy. */
    sugerencias: [
      {
        texto: 'Claro. Para no soltarte un ladrillo, dime qué te encaja mejor:',
        opciones: [
          { label: 'Soy nuevo del todo', q: 'como empiezo' },
          { label: 'Qué es Spot',        q: 'que es spot' },
          { label: '¿Es seguro?',        q: 'es seguro mi dinero' },
          { label: '¿Cuánto cobran?',    q: 'comisiones' }
        ]
      },
      {
        texto: 'Algo que mucha gente no sabe:\n\nEn **Spot** operas a mercado desde tu propia wallet y **solo tú puedes cerrar tu posición**. Nosotros no custodiamos nada y **no cobramos comisión** por operar; solo pagas el gas de la red y la comisión del DEX.\n\n¿Te explico cómo funciona?',
        opciones: [
          { label: 'Sí, cuéntame',  q: 'que es spot' },
          { label: '¿Es seguro?',   q: 'es seguro mi dinero' },
          { label: 'Cómo empiezo',  q: 'como empiezo' }
        ]
      },
      {
        texto: 'Lo que más le gusta a la gente:\n\nLa sección de **Análisis** trae 17 herramientas profesionales (Footprint, Order Block, mapas de liquidez, S Trend…) que en otros sitios se pagan por separado. Aquí un solo pase las abre todas.\n\n¿Quieres ver qué incluye?',
        opciones: [
          { label: 'Ver Análisis', q: 'liquidity pools' },
          { label: 'Qué es Spot',  q: 'que es spot' },
          { label: 'Cómo empiezo', q: 'como empiezo' }
        ]
      },
      {
        texto: 'Una cosa que conviene saber desde el principio:\n\nAquí **no depositas tu dinero en ningún sitio**. Se queda en tu wallet. Cuando operas, das permiso al contrato para mover una cantidad concreta, y ese permiso lo quitas cuando quieras desde **Shield**.\n\nAunque desapareciéramos mañana, tu dinero seguiría siendo tuyo. ¿Te enseño cómo se ven esos permisos?',
        opciones: [
          { label: 'Sí, enséñame',   q: 'permisos de gasto' },
          { label: 'Qué es Shield',  q: 'que es shield' },
          { label: 'Cómo empiezo',   q: 'como empiezo' }
        ]
      },
      {
        texto: 'Va un consejo que ahorra disgustos:\n\n**Empieza con poco.** Prueba una operación pequeña en Spot o una herramienta de Análisis antes de ir en serio. La prisa en esto sale cara.\n\n¿Te ayudo a dar el primer paso?',
        opciones: [
          { label: 'Sí, guíame',    q: 'como empiezo' },
          { label: 'Qué es esto',   q: 'que es aurex' },
          { label: '¿Es seguro?',   q: 'es seguro mi dinero' }
        ]
      }
    ],

    cierre: [
      'Perfecto. Aquí sigo por si te surge algo.',
      'De acuerdo. Cuando quieras, pregúntame.',
      'Sin problema. Estoy por aquí.',
      'Vale. Si más adelante te surge una duda, escríbeme.'
    ],

    quick: [
      { label: '¿Qué es esto?',      q: 'que es aurex' },
      { label: '¿Cómo empiezo?',      q: 'como empiezo' },
      { label: 'Qué es Spot',         q: 'que es spot' },
      { label: '¿Es seguro?',         q: 'es seguro mi dinero' },
      { label: '¿Cuánto cobran?',     q: 'comisiones' },
      { label: 'Hablar con alguien',  q: 'contacto' }
    ],

    connectors: {
      first: ['', 'Vamos por partes. ', 'Te contesto a las dos. '],
      next:  ['Y sobre lo otro: ', 'En cuanto a lo segundo: ', 'Respecto a lo demás: ']
    },

    clarify: [
      'No te he cogido bien. ¿Puedes decírmelo con otras palabras?',
      'No estoy seguro de qué me pides. Cuéntame un poco más.',
      'Se me escapa lo que quieres decir. ¿Me lo explicas de otra forma?'
    ],

    retry: [
      'Sigo sin pillarlo y no quiero hacerte perder el tiempo.\n\nUna persona te entenderá a la primera:',
      'Van dos veces que no acierto. Mejor te paso con alguien:'
    ],

    escalate: [
      'Antes de seguir en círculos, escríbeme directamente. Te respondo yo mismo:',
      'Esto se resuelve mejor hablando. Aquí me tienes:'
    ],

    redirect: {
      any:      ['Eso se sale de lo mío: yo estoy aquí para DecFreedom.\n\n¿Te ayudo con algo de la plataforma?'],
      nuevo:    ['De eso no sé, lo siento. Lo mío es la plataforma: Spot, Swap, Análisis, Shield, Launchpad, Rewards, Signals.\n\n¿Quieres que te cuente cómo funciona?'],
      experto:  ['Ahí no te puedo ayudar. Pregúntame de la plataforma y te respondo mejor.'],
      problema: ['Eso no lo llevo yo. Si tienes algún problema con DecFreedom, cuéntamelo y lo miramos.']
    },
    stillOffScope: [
      'Sigue sin ser lo mío, y por muchas vueltas que le demos no va a cambiar.\n\nSi es algo de DecFreedom, aquí estoy. Si no, mejor te lo resuelven en otro sitio.'
    ],

    triage: {
      any:      ['Para no adivinar: ¿es sobre **Spot o el Swap**, sobre **Análisis**, o sobre **algo que no te funciona**?'],
      nuevo:    ['¿Te cuento primero **qué es DecFreedom**, o prefieres ir directo a **cómo empezar**?'],
      experto:  ['¿De qué parte me hablas: Spot, Swap, Análisis, Shield…? Dime y te respondo al detalle.'],
      problema: ['Cuéntame qué está pasando exactamente y desde cuándo.']
    },

    nudges: {
      any:      ['¿Te aclaro algo más?', '¿Alguna otra duda?', '¿Necesitas algo más?'],
      nuevo:    ['¿Te queda alguna duda?', '¿Quieres que te lo explique de otra forma?'],
      experto:  ['¿Necesitas el detalle de algo?'],
      problema: ['¿Sigue el problema, o se resolvió?', '¿Te ayudo con algo más de eso?']
    },

    reflect: {
      full:      ['Dime qué más necesitas.'],
      workCity:  ['Dime qué más necesitas.'],
      workWhen:  ['Dime qué más necesitas.'],
      workOnly:  ['Cuéntame un poco más y te ayudo mejor.']
    },

    urgent: [
      'Si es urgente, no pierdas tiempo conmigo: escríbeme directo y te respondo yo:',
      'Para algo urgente, mejor por mensaje directo. Aquí me tienes:'
    ],

    afterSend: [
      'Listo. ¿Algo más en lo que te ayude?',
      'Hecho. Aquí sigo si necesitas otra cosa.'
    ],

    intentAnswers: {
      capability: {
        answer: [
          'Depende de lo que quieras hacer exactamente. Cuéntame y te digo si se puede.',
          'Puede que sí. Dime qué necesitas en concreto y te lo confirmo sin rodeos.'
        ]
      },
      need: {
        answer: [
          'Entendido. **¿Qué quieres hacer exactamente?** Con eso te digo por dónde empezar.',
          'Para eso estoy. **Cuéntame qué necesitas** y te guío.'
        ]
      },
      price: {
        answer: [
          'En Spot **no cobramos comisión**: solo pagas el gas de la red y la comisión del DEX. El Swap cobra un 0,10 %. La sección de Análisis cuesta **12 USD al mes o 100 USD al año**.',
          'Operar en Spot es sin comisión nuestra; el Swap, 0,10 %; listar un token, 25 USD una vez. El pase de Análisis lo ves en su sección. Nunca cobramos porcentaje de tus ganancias.'
        ]
      },
      time: {
        answer: [
          'En Spot la operación es **a mercado**: se ejecuta al momento cuando tú la firmas, no hay que esperar a ningún nivel.',
          'Todo pasa cuando tú firmas. No hay procesos en segundo plano esperando: tú decides el momento de comprar o vender.'
        ]
      },
      place: {
        answer: [
          'DecFreedom funciona desde cualquier país, sin registro ni papeles. Solo necesitas una wallet.',
          'Da igual dónde estés: es una web, y todo pasa en la blockchain. No pedimos documentación a nadie.'
        ]
      },
      person: {
        answer: [
          'Claro, te paso el contacto directo.',
          'Sin problema. Aquí tienes cómo hablar con una persona.'
        ],
        contactCard: true
      },
      proof: {
        answer: [
          'Todo es comprobable: los contratos son públicos y puedes ver cada operación en BscScan.\n\nNo te pedimos que confíes, te pedimos que lo verifiques.',
          'Puedes revisarlo tú mismo en la blockchain. Cada movimiento queda registrado y es público.'
        ]
      },
      problem: {
        answer: [
          'Cuéntame qué pasa exactamente y lo miramos.',
          'Vamos a verlo. ¿Qué te está ocurriendo?'
        ]
      },
      unsure: {
        answer: [
          'Sin prisa. ¿Quieres que te explique lo básico primero?',
          'Tranquilo, para eso estoy. Empezamos por donde quieras.'
        ]
      },
      explain: {
        answer: [
          'Dime qué parte quieres que te explique y lo vemos con calma.',
          'Claro. ¿De qué quieres que te hable: Spot, el Swap, Análisis, las comisiones, cómo empezar?'
        ]
      },
      experience: {
        answer: [
          'DecFreedom lleva funcionando con usuarios reales, y todo lo que hace queda registrado en la blockchain.\n\nLo que te puedo garantizar es que tu dinero es tuyo; lo que no te puedo garantizar son ganancias.',
          'La plataforma está en marcha y los contratos son públicos.\n\nY te lo digo claro: operar siempre tiene riesgo. Lo que sí garantizamos es que nadie toca tus fondos.'
        ]
      },
      intro: {
        answer: [
          'Soy Jesús, el asistente de DecFreedom. Estoy aquí para lo que necesites de la plataforma.',
          'Jesús, asistente de DecFreedom. Pregúntame lo que quieras sobre la plataforma.'
        ]
      },
      compare: {
        answer: [
          'La diferencia con un exchange normal es que **aquí no depositas nada**. Tu dinero sigue en tu wallet.\n\n¿Con qué lo estás comparando? Te digo las diferencias concretas.',
          'Frente a otras plataformas: sin registro, sin KYC y sin custodia. Tú mandas sobre tu dinero todo el tiempo.'
        ]
      }
    },

    contact: {
      telegram:   'https://t.me/JesusDevTrader',
      telegramTx: '@JesusDevTrader',
      whatsapp:   'https://wa.me/5358648458',
      grupo:      'https://t.me/DecFreedom',
      grupoTx:    'DecFreedom',
      correo:       'support@decfreedom.com',
      correoGmail:  'supportdecfreedom@gmail.com',
      redes: {
        telegram:  'https://t.me/DecFreedom',
        x:         'https://x.com/DecFreedom',
        instagram: 'https://www.instagram.com/decfreedom',
        threads:   'https://www.threads.com/@decfreedom',
        facebook:  'https://www.facebook.com/profile.php?id=61595121668424',
        facebook2: 'https://www.facebook.com/profile.php?id=61595479222906',
        youtube:   'https://www.youtube.com/@DecFreedom',
        linkedin:  'https://www.linkedin.com/in/DecFreedom'
      }
    }
  },

  flows: {},
  flowTalk: {
    cancel:  ['Dejamos eso entonces. ¿Algo más en lo que te ayude?'],
    thanks:  ['Listo. ¿Necesitas algo más?'],
    invalid: ['No me cuadra eso. ¿Puedes escribirlo de otra forma?']
  },

  /* ══════════════════════════════════════════════════════════
     GUÍAS PASO A PASO (un paso por mensaje)
     ══════════════════════════════════════════════════════════ */
  guias: {

    swap: {
      titulo: 'Swap',
      accion: 'swap',
      intro: 'Cambiar una moneda por otra. Es rápido.',
      pasos: [
        'En el menú de arriba, pulsa **Swap**.',
        'Arriba eliges la moneda que das y cuánta. Abajo, la que quieres recibir.',
        'Mira lo que te va a llegar y la comisión. Si te cuadra, pulsa **Intercambiar** y firma.'
      ],
      fin: 'Listo. La moneda nueva llega directamente a tu wallet.\n\nSi era la primera vez con esa moneda, habrás firmado dos veces: una para el permiso y otra para el cambio.',
      despues: [
        { label: 'Qué es Spot', q: 'que es spot' },
        { label: '¿Qué comisión?', q: 'comisiones del swap' }
      ]
    },

    launchpad: {
      titulo: 'Launchpad',
      accion: 'launchpad',
      intro: 'Crear tu propia moneda en unos minutos, sin saber programar.',
      pasos: [
        'En el menú de arriba, pulsa **Launchpad**.',
        'Pon el nombre, el símbolo, el logo y cuántas monedas quieres crear.',
        'Elige cuánta liquidez bloqueas y por cuánto tiempo. Eso le da confianza a quien compre.',
        'Revisa el coste (se paga una sola vez, en BNB) y firma. Tu contrato se despliega solo.'
      ],
      fin: 'Tu moneda queda creada y pública en BNB Smart Chain, a tu nombre.\n\nOjo: crear una moneda no le da valor ni asegura que alguien la compre. Eso depende de tu proyecto.',
      despues: [
        { label: '¿Cuánto cuesta?',        q: 'comision del launchpad' },
        { label: 'Listar mi token',        q: 'listar mi token' }
      ]
    },

    terminal: {
      titulo: 'Terminal',
      accion: 'terminal',
      intro: 'Una mesa de trading: gráfica en vivo, lector de seguridad de cualquier moneda y swap, todo en un sitio.',
      pasos: [
        'En el menú de arriba, pulsa **Terminal**.',
        'Busca una moneda por nombre o pega su contrato. Verás su gráfica al momento.',
        'Antes de comprar, mira el **lector de seguridad**: te dice si el contrato tiene trampas conocidas.',
        'Si te cuadra, cambia desde la propia ventana de swap y firma.'
      ],
      fin: 'Recuerda: un informe en verde quiere decir que no se vio ninguna trampa, no que vayas a ganar. El riesgo lo decides tú.',
      despues: [
        { label: '¿Es segura esta moneda?', q: 'como se si una moneda es segura' },
        { label: 'Proteger mi wallet',      q: 'que es wallet shield' }
      ]
    },

    spot: {
      titulo: 'Spot',
      accion: 'spot',
      intro: 'Comprar y vender a mercado desde tu propia wallet, sin que nadie te custodie el dinero.',
      pasos: [
        'En el menú de arriba, pulsa **Spot**.',
        'Elige la moneda y pon el capital que quieres usar.',
        'Revisa el aviso de impacto de precio si aparece, y firma la operación en tu wallet.',
        'Cuando quieras, cierras tú mismo la posición: **solo tú puedes cerrarla**.'
      ],
      fin: 'Tus fondos nunca salen de tu wallet hasta que firmas, y nadie más puede cerrar por ti. No cobramos comisión: solo el gas de la red y la comisión del DEX. El trading tiene riesgo: puedes perder parte de lo que pongas.',
      despues: [
        { label: '¿Qué comisión tiene?', q: 'comision del spot' },
        { label: 'Proteger mi wallet',   q: 'que es shield' }
      ]
    },

    shield: {
      titulo: 'Wallet Shield',
      accion: 'shield',
      intro: 'Revisar tu wallet y quitarle permisos peligrosos, detectar envenenamiento de direcciones y sacar tus fondos rápido si hace falta.',
      pasos: [
        'En el menú de arriba, pulsa **Shield**.',
        'Conecta tu wallet y deja que escanee: te lista cada permiso que diste y marca los peligrosos.',
        'Al lado de un permiso de riesgo, pulsa **revocar** y firma para cortarlo.',
        'Si algo huele mal, usa la evacuación para mover tus fondos a lugar seguro.'
      ],
      fin: 'Es la mejor costumbre de seguridad: revisar y quitar permisos viejos que ya no usas. Lo que no tiene permiso, no te lo pueden mover.',
      despues: [
        { label: 'Qué es Shield', q: 'que es shield' },
        { label: '¿Es segura esta moneda?',     q: 'como se si una moneda es segura' }
      ]
    },

    wallet: {
      titulo: 'Conectar tu wallet',
      accion: 'conectar',
      intro: 'Vamos a conectar tu wallet. Depende de si estás en el ordenador o en el móvil.',
      pasos: [
        '**Si estás en el ordenador:** pulsa **Conectar wallet** arriba a la derecha y acepta en la ventana de MetaMask.',
        '**Si estás en el móvil:** al pulsar **Conectar wallet** sale una ventana con **Abrir en MetaMask**, Trust o SafePal. Toca la tuya.\n\nSe abrirá DecFreedom dentro de tu wallet y conectará sola.',
        'Comprueba que arriba a la derecha aparece tu dirección (algo como 0x97e0…CA7d). Si la ves, ya estás dentro.'
      ],
      fin: 'Perfecto, wallet conectada.\n\nYa puedes operar en Spot, usar el Swap o abrir la sección de Análisis.',
      despues: [
        { label: 'Qué es Spot',      q: 'que es spot' },
        { label: 'Ver Análisis',     q: 'liquidity pools' }
      ]
    }
  },

  /* ══════════════════════════════════════════════════════════════
     BASE DE RESPUESTAS
     ══════════════════════════════════════════════════════════════ */
  kb: [
    {
      topic: 'referidos',
      keys: ['referidos', 'referido', 'referral', 'enlace de referido', 'link de referido', 'invitar amigos', 'programa de referidos', 'como gano por invitar', 'ganar invitando', 'comision por referido'],
      answer: [
        'DecFreedom tiene **programa de referidos**. Compartes tu **enlace** (se arma solo desde tu wallet) y quien entra por él queda ligado a tu wallet **on-chain**, de forma fija: nadie lo puede robar ni reasignar.\n\nGanas el **10% de cada pago** que hagan tus referidos, **en BNB y automáticamente**. Cuantos más traigas y más tiempo se queden, más ganas. Es no custodial: nosotros nunca tocamos los fondos.',
        'Tu **enlace de referido** sale de tu propia wallet, así que primero conéctala. Lo encuentras en el botón **Referral** (en Analysis) y en la Terminal. Quien llegue por tu enlace queda asociado a ti para siempre y tú cobras tu parte en BNB, sin reclamar nada a mano.'
      ],
      opciones: [{ label: '¿Cómo consigo mi enlace?', q: 'como consigo mi enlace de referido' }]
    },
    {
      topic: 'conseguir enlace de referido',
      keys: ['como consigo mi enlace de referido', 'donde esta mi enlace de referido', 'como obtengo mi link de referido', 'no me sale el enlace de referido'],
      answer: ['Conecta tu wallet y abre **Referral** (está en Analysis, junto al catálogo, y también en la Terminal). Ahí aparece tu enlace listo para copiar. **Sin la wallet conectada el enlace no está disponible**, porque se genera a partir de tu dirección.'],
      opciones: []
    },
    {
      topic: 'listar tu token',
      keys: ['listar mi token', 'listar token', 'list your token', 'como listo mi token', 'subir mi token', 'subir mi moneda', 'poner mi token a la venta', 'vender mi token', 'listing', 'como listar', 'quiero listar', 'publicar mi token', 'anadir mi token', 'añadir mi token', 'listar una moneda'],
      answer: [
        '**List Your Token** te deja poner tu propio token de BNB Smart Chain a la venta en DecFreedom. Indicas el contrato, el nombre, el logo, cuántos tokens vendes y el precio en dólares; los compradores lo encuentran en el **Swap** y te pagan el equivalente en BNB.\n\nListarlo cuesta **$25 (una sola vez, en BNB)**. Todo es no custodial: lo gestiona un contrato público y tú firmas desde tu wallet.',
        'En **List Your Token** subes tu moneda de BSC para venderla aquí. Pones contrato, precio en USD y cantidad, y queda publicada en el **Swap** para que cualquiera la compre con BNB.\n\nTiene un coste único de **$25 en BNB** y una **garantía de 30 días** para dar seguridad a los compradores.'
      ],
      opciones: [
        { label: '¿Cuánto cuesta?', q: 'cuanto cuesta listar un token' },
        { label: '¿Qué es la garantía?', q: 'que es la garantia del token listado' }
      ]
    },
    {
      topic: 'cuanto cuesta listar',
      keys: ['cuanto cuesta listar un token', 'cuanto cuesta listar', 'precio de listar', 'cuanto vale listar', 'coste de listar', 'es gratis listar', 'cuanto cuesta subir mi token'],
      answer: ['Listar tu token cuesta **$25 una sola vez**, que se pagan en BNB al publicarlo. No hay mensualidad por el listado. Después, cada compra la paga el comprador en BNB y tú retiras tus ganancias desde tu wallet.'],
      opciones: [{ label: '¿Qué es la garantía?', q: 'que es la garantia del token listado' }]
    },
    {
      topic: 'garantia del token listado',
      keys: ['que es la garantia del token listado', 'garantia del token', 'candado de 30 dias', 'proteccion de 30 dias', 'cuanto dura la garantia', 'dias de garantia', 'guaranteed'],
      answer: ['Al listar tu token hay una **garantía de 30 días**: durante ese tiempo tus ganancias quedan bloqueadas en el contrato, como protección para quien compra. Pasados los 30 días retiras con total libertad.\n\nArriba a la derecha, junto a tu wallet, ves los **días que te quedan** de esa garantía.'],
      opciones: []
    },
    {
      topic: 'liquidity pools',
      keys: ['liquidity pools', 'liquidity pool', 'que es liquidity pools', 'analisis', 'análisis', 'herramientas de analisis', 'que es analisis',
             'que es el liquidity pool', 'pool de liquidez', 'pools de liquidez',
             'mapa de liquidaciones', 'mapa de liquidez', 'para que sirve liquidity pools',
             'que hace liquidity pools', 'la herramienta de liquidez', 'liquidity'],
      answer: [
        '**Liquidity Pools** te enseña dónde está el dinero atrapado en el mercado.\n\nEn una gráfica normal ves el precio. Aquí ves además **los niveles donde hay posiciones esperando a ser liquidadas**: y el precio tiende a ir a buscarlas.\n\nEs una de las 17 herramientas de la sección de **Análisis**. Un solo pase las abre todas.',
        '**Liquidity Pools** es un mapa de calor sobre la gráfica.\n\nCada color te dice cuánta liquidez hay a ese precio: azul es poca, verde media, **rojo es un muro**. Esos muros funcionan como imanes, porque cuando el precio llega, se disparan liquidaciones en cadena.\n\nEs información que el gráfico normal no enseña.'
      ],
      opciones: [
        { label: 'Cómo se usa',   q: 'como uso liquidity pools' },
        { label: 'Qué significa', q: 'que significan los colores' },
        { label: 'Cuánto cuesta', q: 'cuanto cuesta liquidity pools' }
      ]
    },
    {
      topic: 'cómo usar liquidity pools',
      keys: ['como uso liquidity pools', 'como se usa liquidity pools',
             'no se usar liquidity pools', 'no se como usar la liquidity pool',
             'la compre pero no se usarla', 'compre liquidity pools y no se usarla',
             'ensename a usar liquidity pools', 'guiame con liquidity pools',
             'como leer el mapa de liquidez', 'como interpretar liquidity pools',
             'tengo dificultad con liquidity pools'],
      answer: [
        'Tranquilo, te lo explico en tres pasos.\n\n**1 · Busca el rojo.** Las zonas rojas son donde hay más liquidez acumulada. El precio tiende a moverse hacia ellas: funcionan como imanes.\n\n**2 · Mira dónde está el precio ahora.** Si hay un muro rojo arriba y nada abajo, el camino más probable es hacia arriba, porque ahí está el dinero.\n\n**3 · Desconfía de las zonas vacías.** Donde el mapa está oscuro no hay nada que frene al precio: las cruza rápido.\n\n¿Quieres que profundice en alguna?',
        'Te enseño lo esencial.\n\n**El precio va a buscar la liquidez**, esa es la idea de fondo. Y el mapa te dice dónde está.\n\n· **Rojo**: mucha liquidez. Zona de reacción fuerte.\n· **Amarillo**: acumulación importante.\n· **Verde y azul**: poca cosa, el precio pasa sin frenar.\n\nLo que hace la mayoría: mirar el muro rojo más cercano y entender que el precio probablemente vaya ahí antes de girar.'
      ],
      more: [
        'Un par de cosas más que marcan la diferencia:\n\n**El filtro de ruido.** Súbelo y el mapa deja solo las zonas fuertes. Es la forma más rápida de ver lo que importa cuando hay mucho color.\n\n**El apalancamiento.** Cambia entre x10 y x100. Las de x100 saltan primero y son las que provocan los movimientos bruscos: si ves un muro de x100 cerca del precio, espera volatilidad.\n\n**La temporalidad manda.** Los niveles del diario pesan más que los de 15 minutos. Mira primero en 4h para saber hacia dónde sopla el viento.'
      ],
      opciones: [
        { label: 'Los colores',    q: 'que significan los colores' },
        { label: 'Consejos',       q: 'consejos para liquidity pools' },
        { label: 'Abrir la herramienta', q: 'donde esta liquidity pools' }
      ]
    },
    {
      topic: 'colores de liquidity pools',
      keys: ['que significan los colores', 'colores del mapa de liquidez',
             'que significa el rojo en liquidity', 'que significa el azul',
             'para que sirven los colores', 'colores liquidity pools'],
      answer: [
        'Cada color te dice cuánta liquidez hay a ese precio:\n\n· **Azul**: poca. El precio pasa sin frenar.\n· **Verde**: acumulación media.\n· **Amarillo**: zona importante, empieza a haber peso.\n· **Naranja y rojo**: **muro de liquidación**. Aquí hay mucho dinero esperando.\n\n**Lo que hay que mirar es el rojo.** Ahí es donde el precio reacciona: rebota, acelera o gira. Los azules son solo contexto.'
      ],
      opciones: [
        { label: 'Cómo lo uso',  q: 'como uso liquidity pools' },
        { label: 'Consejos',     q: 'consejos para liquidity pools' }
      ]
    },
    {
      topic: 'consejos liquidity pools',
      keys: ['consejos para liquidity pools', 'trucos liquidity pools',
             'como sacar provecho a liquidity pools', 'consejos de liquidez',
             'como aprovechar liquidity pools'],
      answer: [
        'Lo que hace la gente que le saca partido:\n\n**1 · No entrar justo antes de un muro.** Si vas largo y hay rojo arriba muy cerca, el precio va a llegar ahí y muchas veces gira. Mejor esperar a ver qué hace cuando lo toque.\n\n**2 · Los barridos.** El mercado suele romper un nivel, recoger las liquidaciones y volver. Si ves una ruptura justo en un muro rojo, desconfía: puede ser el barrido, no el movimiento de verdad.\n\n**3 · Zona vacía = objetivo alcanzable.** Si tu objetivo está al otro lado de una zona oscura, es realista. Si está detrás de un muro rojo, cuesta mucho más.',
        'Tres cosas que marcan la diferencia:\n\n**Mira siempre la temporalidad alta primero.** En diario ves dónde está el dinero de verdad; en 15 minutos, solo lo de hoy.\n\n**El muro más cercano es el más probable.** El precio suele ir a por el que tiene más cerca antes que a por el grande de lejos.\n\n**Y lo más importante: esto es información, no una señal.** No te dice cuándo comprar. Te dice dónde está la liquidez para que decidas tú con más contexto.'
      ],
      opciones: [
        { label: 'Los colores', q: 'que significan los colores' },
        { label: 'Abrirla',     q: 'donde esta liquidity pools' }
      ]
    },
    {
      topic: 'dónde está liquidity pools',
      keys: ['donde esta liquidity pools', 'como abro liquidity pools',
             'como entro a liquidity pools', 'donde encuentro liquidity pools'],
      answer: [
        'En el menú de arriba, botón **Analysis** (o **Liquidity**).\n\nAl entrar verás las herramientas disponibles y los planes de acceso. Pulsas **Liquidity Pools** y ya estás dentro.\n\nUna vez ahí: eliges moneda arriba a la izquierda, la temporalidad al lado, y el mapa se dibuja solo.'
      ],
      opciones: [
        { label: 'Cómo se usa',   q: 'como uso liquidity pools' },
        { label: 'Cuánto cuesta', q: 'cuanto cuesta liquidity pools' }
      ]
    },
    {
      topic: 'precio de liquidity pools',
      keys: ['cuanto cuesta liquidity pools', 'precio de liquidity pools', 'cuanto cuesta analisis', 'precio de analisis', 'cuanto cuesta el pase',
             'cuanto vale liquidity pools', 'planes de liquidity',
             'suscripcion liquidity pools', 'suscripcion de analisis'],
      answer: [
        'La sección de **Análisis** va con una suscripción que **abre las 17 herramientas** de golpe: **12 USD al mes o 100 USD al año**. Se paga en **BNB o USDT** desde tu wallet, y si renuevas antes de que caduque, los días que te quedan se suman.\n\nAdemás tiene **programa de referidos**: compartes tu enlace y ganas el 10% de lo que paguen los que traigas.\n\nPara comparar: herramientas parecidas, por separado, cuestan 50 dólares al mes o más.'
      ],
      opciones: [
        { label: 'Qué incluye', q: 'liquidity pools' },
        { label: 'Cómo se usa', q: 'como uso liquidity pools' }
      ]
    },

    {
      topic: 'cuánto necesito para ganar X al mes',
      keys: [
             'cuanto necesito para ganar 50 al mes', 'cuanto necesito para ganar 100 al mes',
             'cuanto invertir para ganar 50 al mes', 'para ganar 50 dolares al mes',
             'para ganar 100 dolares al mes', 'cuanto pongo para ganar',
             'cuanto tengo que invertir para ganar','cuanto necesito para ganar', 'cuanto invierto para ganar', 'para ganar 50 al mes',
             'para ganar 100 al mes', 'cuanto debo invertir para ganar', 'quiero ganar al mes',
             'cuanto para ganar 50', 'cuanto para ganar 100', 'cuanto para ganar 200',
             'quiero ganar 50 dolares', 'quiero ganar 100 dolares', 'cuanto invertir para ganar'],
      answer: [
        'Te voy a ser honesto, porque prefiero eso a venderte humo:\n\n**No podemos garantizarte un rendimiento fijo, y aquí nadie opera por ti.** En Spot tú decides cuándo comprar y cuándo vender; las ganancias (o las pérdidas) dependen del mercado y de tus decisiones.\n\nLo que sí te damos son **herramientas** para decidir mejor: la sección de Análisis, con mapas de liquidez, Footprint y demás. Y un consejo: empieza con lo que puedas permitirte arriesgar.',
        'Ojalá pudiera darte una cifra, pero sería inventada.\n\n**No ofrecemos rendimiento fijo ni operamos por ti.** Esto es trading que haces tú en Spot; lo que ganes depende del mercado y de cómo operes.\n\nLo que sí te ayuda a decidir son las herramientas de Análisis. ¿Quieres que te cuente qué incluyen?'
      ],
      opciones: [
        { label: 'Ver Análisis', q: 'liquidity pools' },
        { label: 'Qué es Spot',  q: 'que es spot' }
      ]
    },
    {
      topic: 'cómo estás',
      keys: ['como estas', 'como estas tu', 'que tal estas', 'como te va', 'como andas',
             'que tal tu dia', 'como te ha ido', 'como va tu dia', 'que tal el dia',
             'como amaneciste', 'todo bien', 'que tal todo', 'como va todo',
             'que mas', 'que hay de nuevo', 'como te sientes'],
      answer: [
        'Muy bien, gracias por preguntar. ¿Y tú qué tal?\n\nCuéntame en qué andas y vemos si te puedo echar una mano.',
        'Aquí andamos, bien. ¿Tú cómo vas?\n\nSi tienes alguna duda de la plataforma, para eso estoy.',
        'Todo en orden por aquí. ¿Y tú?\n\nDime qué te trae y lo miramos.'
      ],
      opciones: [
        { label: 'Todo bien',      q: 'estoy bien' },
        { label: 'Tengo una duda', q: 'tengo una duda' }
      ]
    },
    {
      topic: 'estoy bien',
      keys: ['estoy bien', 'todo bien gracias', 'bien gracias', 'muy bien', 'aqui andamos',
             'vamos bien', 'de maravilla', 'todo tranquilo', 'ahi vamos', 'mas o menos'],
      answer: [
        'Me alegro. ¿En qué te puedo ayudar?',
        'Perfecto. Dime qué necesitas y vamos con ello.',
        'Bien entonces. ¿Qué te gustaría saber?'
      ],
      opciones: [
        { label: 'Qué es Spot', q: 'que es spot' },
        { label: 'Cómo empiezo',  q: 'como empiezo' },
        { label: 'Tengo un problema', q: 'tengo un problema' },
        { label: 'Qué es esto',   q: 'que es esto' }
      ]
    },
    {
      topic: 'con cuánto empiezo (sin contexto)',
      keys: ['con cuanto puedo empezar', 'con cuanto empiezo', 'cuanto necesito para empezar',
             'con cuanto se empieza', 'cuanto hace falta para empezar', 'con cuanto arranco',
             'cuanto se necesita para empezar', 'con cuanto puedo arrancar', 'con cuanto',
             'cuanto para empezar', 'cual es el minimo para empezar', 'minimo para empezar'],
      answer: [
        '¿Puedes darme un poco más de contexto? Aquí hay varias cosas y cada una funciona distinto:\n\n· **Spot**: operas tú a mercado, con el capital que quieras.\n· **Análisis**: herramientas de pago para decidir mejor.\n· **La Academia**: formación, con sus planes.\n\nEscoge una opción y te guío con detalle.',
        'Para responderte bien necesito saber a qué te refieres. Tienes:\n\n· **Spot**, para comprar y vender tú mismo.\n· **Análisis**, las herramientas profesionales.\n· **La Academia**, con sus planes de formación.\n\nDime cuál te interesa y te lo explico bien.'
      ],
      noNudge: true,
      opciones: [
        { label: 'Qué es Spot',   q: 'que es spot' },
        { label: 'Ver Análisis',  q: 'liquidity pools' },
        { label: 'La Academia',   q: 'cuanto cuesta la academia' }
      ]
    },
    {
      topic: 'no puedo entrar al grupo de la academia',
      keys: ['pague y no puedo entrar al grupo', 'pague la academia y no entro',
             'no puedo entrar al grupo de la academia', 'compre la academia y no entro',
             'no me deja entrar al grupo', 'como entro al grupo de la academia',
             'donde esta el contenido de la academia', 'ya pague la academia'],
      answer: [
        'Vamos a resolverlo ahora mismo. Casi siempre es una de estas:\n\n**1.** Tu cuenta **no tiene nombre de usuario** → Telegram → Ajustes → Nombre de usuario.\n**2.** Pusiste **otro usuario** al pagar.\n**3.** Tienes **restringido** que te añadan a grupos → Ajustes → Privacidad → Grupos y canales → **Todos**.\n\nSi ninguna es, escríbeme y te meto a mano.',
        'No te preocupes, esto se arregla siempre y has pagado, así que es cosa mía.\n\nPrimero: comprueba que tu cuenta tiene **nombre de usuario** y que es el mismo que escribiste al pagar. Es el 90% de los casos.\n\nSi está bien, escríbeme directo:'
      ],
      more: [
        'Paso a paso:\n\n**1.** Telegram → Ajustes → **Nombre de usuario**. Si está vacío, ponlo.\n**2.** Ajustes → Privacidad y seguridad → **Grupos y canales** → **Todos**.\n**3.** Escríbele **/estado** a nuestro bot: te dirá si te consta el acceso y hasta cuándo.\n**4.** Vuelve a pedir entrar al grupo.\n\nSi el bot dice que no te consta pero tú pagaste, mándame **el usuario que pusiste** y la captura del pago. Lo arreglo en minutos.'
      ],
      contactCard: true
    },

    /* ══════════════ CORTESÍA ══════════════ */
    {
      topic: 'saludo',
      noNudge: true,
      keys: ['hola', 'holaa', 'holaaa', 'hol', 'hla', 'ola', 'olaa', 'oa',
             'buenas', 'buenass', 'wenas', 'buenos dias', 'buenas tardes',
             'buenas noches', 'que tal', 'ke tal', 'q tal', 'qtal', 'saludos',
             'hey', 'hello', 'hi', 'oye', 'oiga', 'alo', 'hola como estas',
             'hol como ests', 'como estas', 'como esta', 'komo estas', 'como andas',
             'que onda', 'que hubo', 'saludo', 'holi'],
      answer: [
        'Hola. ¿En qué te ayudo?',
        '¡Hola! Dime qué necesitas.',
        'Buenas. Pregúntame lo que quieras sobre DecFreedom.',
        'Hola, ¿qué tal? ¿Qué te gustaría saber?'
      ]
    },
    {
      topic: 'gracias',
      noNudge: true,
      keys: ['gracias', 'muchas gracias', 'te lo agradezco', 'genial', 'perfecto', 'ok gracias'],
      answer: [
        'A ti. Aquí sigo si te surge otra cosa.',
        'Un placer. Pregunta lo que quieras cuando quieras.',
        'De nada. Cualquier otra duda, dímelo.'
      ]
    },
    {
      topic: 'despedida',
      noNudge: true,
      keys: ['adios', 'chao', 'hasta luego', 'nos vemos', 'bye', 'me voy'],
      answer: [
        'Hasta luego. Que te vaya bien.',
        'Nos vemos. Aquí estaré cuando vuelvas.',
        'Cuídate. Cualquier cosa, aquí me tienes.'
      ]
    },

    /* ══════════════ LA PREGUNTA MÁS IMPORTANTE ══════════════ */
    {
      topic: 'esto es una estafa',
      keys: ['estafa', 'es estafa', 'esto es una estafa', 'sera estafa', 'es fraude',
             'fraude', 'scam', 'me van a robar', 'timo', 'es un timo', 'engano',
             'no me fio', 'no me fio de esto', 'desconfio', 'esto es real',
             'es real', 'es de verdad', 'es legitimo', 'puedo confiar'],
      answer: [
        'Es la pregunta correcta, y me alegra que la hagas.\n\n**La respuesta corta: no puedo pedirte que confíes, y no lo voy a hacer.** Lo que sí puedo decirte es que aquí **no depositas tu dinero en ningún sitio**. Sigue en tu wallet. Si esto fuera una estafa, no habría nada que robarte.',
        'Haces bien en preguntar. En cripto hay muchísimo fraude.\n\nLo que nos diferencia: **nunca tocamos tu dinero**. No hay depósito, no hay saldo nuestro, no hay que confiar en que te devolvamos nada. Tu wallet es tuya todo el tiempo.',
        'Pregunta legítima. Te respondo sin marketing:\n\nNo custodiamos fondos. El contrato solo tiene permiso para mover la cantidad exacta que tú autorices, y **ese permiso lo quitas en un clic** desde Shield.\n\nAdemás, todo el código está publicado: cualquiera puede revisarlo.'
      ],
      more: [
        'Cómo comprobarlo tú mismo, sin fiarte de mí:\n\n**1.** Los contratos están en BscScan (botón Contracts). Puedes leer el código y ver cada operación.\n**2.** En Shield ves los permisos activos y los quitas cuando quieras.\n**3.** Empieza con poco. Si algo no te cuadra, no sigues.\n\nY una regla que vale para toda la cripto: **nadie legítimo te pedirá jamás tu frase de recuperación.** Nosotros tampoco.'
      ]
    },

    /* ══════════════ QUÉ ES DECFREEDOM ══════════════ */
    {
      topic: 'qué es DecFreedom',
      keys: [
        'que es decfreedom', 'decfreedom', 'que es decfreedom oficial', 'hablame de decfreedom', 'cuentame de decfreedom',
        'que es aurex', 'qué es aurex', 'que es esto', 'que es esta pagina', 'que es aurex finance',
        'que es este sitio', 'que es la plataforma', 'de que va', 'de que va esto',
        'de que se trata', 'que hacen', 'que hacen aqui', 'que ofrecen',
        'para que sirve', 'para que sirve esto', 'que puedo hacer aqui',
        'explicame la plataforma', 'explicame esto', 'como funciona la pagina',
        'como funciona aurex', 'como funciona esto', 'que tipo de plataforma es',
        'aurex', 'hablame de aurex', 'cuentame de aurex',
        'informacion', 'informame', 'quiero saber mas', 'de que trata',
        'que servicios tienen', 'que servicios ofrecen', 'que hay aqui',
        'esto que es', 'y esto', 'nunca habia visto esto', 'primera vez aqui'
      ],
      answer: [
        'DecFreedom es una **plataforma DeFi no custodial** sobre BNB Smart Chain: todo se firma desde tu propia wallet y nunca custodiamos tu dinero. Ni registro, ni KYC, ni depósitos.\n\nQué hay dentro: **Spot** (operar a mercado), **Swap**, **Launchpad**, **List Your Token**, **Terminal**, **Shield** (seguridad de tu wallet) y la sección de **Análisis** (17 herramientas profesionales). No hay bots ni trading automático: operas tú.',
        'Es un conjunto de herramientas cripto donde **tú siempre tienes la llave**: Spot, Swap, Launchpad, listado de tokens, Terminal, Shield, Análisis y Rewards. Cada acción es una transacción que firmas desde tu wallet, y los contratos están verificados en BscScan (botón Contracts).'
      ],
      opciones: [
        { label: 'Qué es Spot', q: 'que es spot' },
        { label: 'Análisis',    q: 'liquidity pools' },
        { label: '¿Es seguro?', q: 'es seguro mi dinero' }
      ]
    },
    {
      topic: 'no custodial',
      keys: [
             'es seguro mi dinero', 'no custodial', 'custodia', 'quien tiene mi dinero', 'donde esta mi dinero',
             'tienen mi dinero', 'me pueden robar', 'se quedan con mi dinero',
             'es seguro', 'seguridad', 'confiar', 'es confiable',
             'y si desaparecen', 'si desaparecen con mi dinero', 'y si se van con mi dinero',
             'puedo confiar', 'es de fiar',
             'donde veo que es real', 'como se que es real', 'como compruebo'],
      answer: [
        '**Tu dinero nunca sale de tu wallet.** No lo depositas en ningún sitio: sigue siendo tuyo todo el tiempo.\n\nLo que haces es dar permiso al contrato para mover una cantidad concreta cuando operas, y ese permiso lo puedes quitar cuando quieras desde **Shield**.',
        'No custodiamos nada. Ni yo ni nadie de DecFreedom puede tocar tus fondos.\n\nOperas con un permiso limitado que tú das y tú retiras. Lo gestionas en **Shield**.',
        'Aquí no hay depósitos. Tu dinero está en tu wallet, y solo se mueve cuando firmas una operación.\n\nEs la diferencia principal con un exchange centralizado.'
      ],
      more: [
        'Cómo protegerte, en concreto:\n\n**1.** Revisa y revoca permisos viejos en **Shield**.\n**2.** Los contratos son públicos: puedes verlos en BscScan (botón Contracts).\n**3.** Empieza con poco mientras conoces la plataforma.\n**4.** Nunca te pediremos tu frase de recuperación. **Nadie legítimo lo hace jamás.**'
      ]
    },

    /* ══════════════ EMPEZAR ══════════════ */
    {
      topic: 'cómo empezar',
      opciones: [
        { label: 'Conectar wallet', q: 'como conecto la wallet' },
        { label: 'Qué es Spot',     q: 'que es spot' },
        { label: 'Ver Análisis',    q: 'liquidity pools' }
      ],
      keys: [
             'dime por donde empezamos', 'por donde empezamos', 'por donde empiezo',
             'dime por donde empiezo', 'por donde empezar', 'por donde',
             'dime por donde', 'empezamos', 'empecemos', 'vamos a empezar',
             'como empiezo', 'como empezar', 'primeros pasos', 'soy nuevo',
             'quiero empezar', 'que necesito'],
      answer: [
        'Es sencillo:\n\n**1.** Conecta tu wallet (MetaMask, Trust o SafePal), arriba a la derecha.\n**2.** Ten un poco de BNB para el gas de la red.\n**3.** Elige qué hacer: operar en **Spot**, cambiar monedas en el **Swap** o abrir la sección de **Análisis**.\n\n¿Te explico alguno de los pasos?',
        'Necesitas una wallet con algo de BNB. Con eso ya puedes:\n\n· Operar a mercado en **Spot** (sin comisión nuestra).\n· Cambiar monedas en el **Swap**.\n· Usar las herramientas de **Análisis**.\n\n¿Por dónde quieres empezar?',
        'Lo primero es conectar tu wallet. Después tú decides: comprar o vender en Spot, usar el Swap, o abrir Análisis para estudiar el mercado.\n\n¿Quieres que te guíe para conectar la wallet?'
      ]
    },
    {
      topic: 'conectar la wallet',
      guia: 'wallet', guiaLabel: 'Guíame para conectarla',
      accion: 'conectar',
      keys: [
             'como conecto la wallet', 'no me conecta la wallet', 'conectar wallet', 'no conecta', 'no me conecta', 'conectar billetera',
             'metamask', 'trust wallet', 'safepal', 'no puedo conectar',
             'como conecto', 'walletconnect'],
      answer: [
        'En el ordenador: pulsa **Conectar wallet** y acepta en la extensión.\n\nEn el móvil: al pulsar sale una ventana con **"Abrir en MetaMask"**, "Trust" o "SafePal". Tócala y se abre DecFreedom dentro de tu wallet, donde conecta solo.',
        'Si estás en el móvil, lo más fiable es **abrir DecFreedom desde el navegador de tu wallet**. En la ventana de conexión tienes el botón directo.\n\n¿Te sale algún mensaje de error concreto?',
        'Toca "Conectar wallet". Si no funciona, prueba a abrir la página desde el navegador interno de MetaMask o Trust: ahí la conexión es automática.'
      ],
      more: [
        'Si sigue sin conectar, tenemos una página de diagnóstico que te dice el motivo exacto: añade **/diag.html** al final de la dirección.\n\nEnséñame lo que salga ahí y te digo qué pasa.'
      ]
    },
    {
      topic: 'gas',
      keys: [
             'como recargo el gas', 'gas', 'que es el gas', 'para que el gas', 'cuanto gas', 'me quedo sin gas',
             'recargar gas', 'bnb para gas', 'comision de red'],
      answer: [
        'El gas es lo que cuesta cada operación en la red (BNB Smart Chain). Lo paga tu wallet directamente al firmar, no es nuestro.\n\nCada operación cuesta unos céntimos. Con tener un poco de **BNB** en tu wallet, te sobra.',
        'Es la comisión de la red por cada transacción que firmas. Se paga en **BNB** y va a la red, no a DecFreedom.\n\nTen siempre un poco de BNB en la wallet para poder operar.',
        'Es lo que la blockchain cobra por procesar tu operación. Un céntimo o poco más por transacción. No es un saldo nuestro: sale de tu propia wallet cuando firmas.'
      ]
    },
    {
      topic: 'comisiones',
      keys: ['comision', 'comisiones', 'cuanto cobran', 'cuanto cobran de comision',
             'cuanto cuesta usar', 'suscripcion', 'cuota', 'cuota mensual', 'es gratis',
             'tarifas', 'que cobran', 'me cobran', 'hay que pagar', 'cuanto se paga'],
      answer: [
        'Te lo desgloso:\n\n· **Spot**: sin comisión nuestra. Solo el gas de la red y la comisión del DEX.\n· **Swap**: 0,10 %.\n· **List Your Token**: 25 USD una sola vez.\n· **Análisis**: 12 USD al mes o 100 USD al año.\n\n**Nunca cobramos un porcentaje de tus ganancias.**',
        'Operar en Spot no te cuesta comisión nuestra; solo el gas de la red y lo que cobra PancakeSwap. El Swap es 0,10 %. Las herramientas de Análisis van con suscripción, y listar un token son 25 USD una vez.\n\nEl gas lo paga tu wallet al firmar, y es de la red, no nuestro.'
      ]
    },

    /* ══════════════ OTRAS SECCIONES ══════════════ */
    {
      topic: 'marketplace retirado',
      boost: 1.5,
      keys: ['marketplace', 'market', 'p2p', 'comprar usdt', 'vender usdt', 'comprar cripto', 'cambiar a pesos', 'efectivo', 'transferencia',
             'que es el marketplace', 'que es el market', 'como funciona el marketplace', 'mercado', 'mercado p2p', 'p2p market', 'fianza', 'disputa'],
      answer: [
        'El **Mercado P2P se retiró** y ya no forma parte de DecFreedom. No hay compra ni venta entre personas en la plataforma.\n\nPara cambiar cripto dentro de tu wallet tienes el **Swap** (no custodial, 0,10 % de comisión). Y si lo que quieres es operar, está **Spot**. ¿Te explico alguno?'
      ],
      opciones: [{ label: 'Swap', q: 'swap' }, { label: 'Spot', q: 'spot' }]
    },
    {
      topic: 'swap',
      guia: 'swap', guiaLabel: 'Guíame para intercambiar',
      accion: 'swap',
      keys: [
             'comisiones del swap', 'swap', 'intercambiar', 'cambiar moneda', 'cambiar token', 'convertir'],
      answer: [
        'El swap te deja cambiar una moneda por otra al momento, desde tu propia wallet.\n\nFunciona sobre PancakeSwap, con una comisión del **0,10 %** por usar la plataforma.',
        'Intercambio directo entre monedas. Eliges qué das y qué quieres, y se hace en una operación. No custodial: la moneda nueva llega a tu wallet.'
      ]
    },
    {
      topic: 'launchpad',
      guia: 'launchpad', guiaLabel: 'Guíame para crear mi moneda',
      accion: 'launchpad',
      keys: ['launchpad', 'crear moneda', 'crear mi moneda', 'crear token', 'lanzar token', 'lanzar moneda',
             'crear una cripto', 'hacer mi moneda', 'sacar mi moneda', 'emitir token', 'crear criptomoneda',
             'que es el launchpad', 'como funciona el launchpad', 'comision del launchpad'],
      answer: [
        'El Launchpad te deja crear tu propia moneda en BNB Smart Chain en unos minutos, sin programar. Tú pones el nombre, el logo y cuánta liquidez bloqueas.\n\nEso sí: crear una moneda no le da valor por sí solo, eso depende de tu proyecto.',
        'Es una herramienta para lanzar tu propio token desde tu wallet, con bloqueo de liquidez para dar confianza. El contrato se despliega solo y queda a tu nombre.'
      ]
    },
    {
      topic: 'terminal',
      guia: 'terminal', guiaLabel: 'Enséñame la Terminal',
      accion: 'terminal',
      keys: ['terminal', 'que es la terminal', 'como funciona la terminal', 'lector de seguridad',
             'escaner de token', 'revisar una moneda', 'ver grafica', 'analizar token', 'chart'],
      answer: [
        'La Terminal es una mesa de trading: gráfica en vivo, un lector que revisa si una moneda tiene trampas conocidas, y una ventana de swap, todo junto.\n\nUn informe en verde no promete ganancias, solo que no se vio ninguna trampa.',
        'Es tu puesto de análisis: buscas una moneda, ves su gráfica, revisas su seguridad y cambias desde el mismo sitio, sin custodia.'
      ]
    },
    {
      topic: 'spot',
      guia: 'spot', guiaLabel: 'Guíame en el Spot',
      accion: 'spot',
      keys: ['spot', 'que es el spot', 'como funciona el spot', 'trading spot', 'comision del spot', 'comprar y vender al momento', 'operar a mercado'],
      answer: [
        'El Spot te deja **comprar y vender a mercado** desde tu propia wallet, sin custodia. Eliges la moneda, pones tu capital y firmas; la operación se ejecuta al momento.\n\n**Solo tú puedes cerrar tu posición**: nadie opera ni cierra por ti. **No cobramos comisión**, solo el gas de la red y la del DEX. El trading tiene riesgo: puedes perder.',
        'Es trading al momento y no custodial: compras o vendes tú, firmas desde tu wallet, y el resultado queda en tu wallet. Sin comisión nuestra. No hay órdenes automáticas ni nadie cerrando por ti: el control es tuyo.'
      ],
      opciones: [
        { label: '¿Qué comisión?', q: 'comisiones' },
        { label: '¿Y si baja?',    q: 'que pasa si el precio baja' }
      ]
    },
    {
      topic: 'staking',
      keys: ['staking', 'stake', 'aportar', 'rewards', 'recompensas', 'que es rewards', 'como funciona rewards', 'que es el staking', 'como funciona el staking',
             'rendimiento', 'ganar aportando', 'de donde salen las recompensas', 'poner fondos a trabajar', 'reclamar recompensas', 'cashback', 'de donde salen las recompensas del staking'],
      answer: [
        'El Staking ahora se llama **Rewards** y **ya no hay que depositar nada**.\n\nCada mes, la mitad de lo que la plataforma cobra en todos sus servicios va a un fondo. Ese fondo se reparte entre las wallets que **pagaron algún servicio ese mes**, en proporción a lo que pagaron. Al cerrar el mes, reclamas y recibes BNB en tu wallet. Sin depósitos, sin bloqueos, nadie guarda tu dinero.',
        'Rewards es un reparto de ingresos: usas un servicio de pago (Análisis, Shield, Launchpad, List Your Token, Swap) y ese mes participas del fondo según lo que pagaste. No es un rendimiento fijo: si la plataforma cobra poco, el fondo es pequeño. Todo se ve en el libro público de la sección.'
      ],
      opciones: [
        { label: 'Ver Análisis', q: 'liquidity pools' },
        { label: 'Qué es Spot',  q: 'que es spot' }
      ]
    },
    {
      topic: 'shield',
      guia: 'shield', guiaLabel: 'Guíame con el Shield',
      accion: 'shield',
      keys: ['shield', 'wallet shield', 'que es wallet shield', 'proteger wallet', 'quitar permisos',
             'revocar permisos', 'seguridad de la wallet', 'envenenamiento de direcciones', 'sacar mis fondos', 'escanear wallet'],
      answer: [
        'Wallet Shield revisa tu wallet, te lista los permisos que diste y te deja revocar los peligrosos. También detecta envenenamiento de direcciones y te ayuda a sacar tus fondos rápido.\n\nLo que no tiene permiso, no te lo pueden mover.',
        'Es tu capa de seguridad: escanea permisos, marca los de riesgo, los revocas firmando, y si algo huele mal sacas tus fondos a lugar seguro.'
      ]
    },
    {
      topic: 'signals',
      accion: 'signals',
      keys: ['signals', 'señales', 'senales', 'que es signals', 'señales de trading', 'analistas', 'analista', 'seguir a un trader', 'seguir trader',
             'copiar señal', 'copiar senal', 'trader verificado', 'traders certificados', 'pro traders program', 'programa de traders', 'mesa en vivo', 'live desk',
             'atlas', 'nova', 'helios', 'tide', 'forge', 'fair value gap', 'fvg', 'order block', 'barrido de liquidez', 'vwap', 'acierto', 'hit rate', 'rrb'],
      answer: [
        '**Signals** es el mercado de señales de trading de la plataforma.\n\nCinco analistas de la casa (Atlas en BTC, Nova en ETH, Helios en SOL, Tide en XRP y Forge en BNB) publican señales con entrada, objetivo y stop, cada uno con una estrategia distinta y escrita (fair value gap, barrido de liquidez, ruptura de compresión, VWAP diario y order block), en gráficas de 5 y 15 minutos. Cada señal se califica sola contra el precio real de Binance: ganada, perdida o caducada. Nadie puede editar el historial, porque tu propio navegador lo recalcula con las mismas velas públicas.\n\nPara ver una señal completa sigues al trader (señal suelta, mensual o anual, pagado desde tu wallet). En **Live desk** ves qué vigila cada analista ahora y a qué distancia está el precio de su entrada. Y si tú operas bien, el **Pro Traders Program** te deja publicar tus propias señales y quedarte con el 75 % de cada desbloqueo.',
        'Signals: señales con entrada, objetivo y stop, de cinco analistas de la casa y de traders verificados, calificadas automáticamente contra el precio real. El acierto solo se muestra a partir de 10 señales puntuadas; dos de dos no es un 100 %. No es asesoría financiera.'
      ],
      opciones: [
        { label: 'Cómo sigo a un trader', q: 'seguir a un trader' },
        { label: 'Qué es Shield', q: 'que es shield' }
      ]
    },
    {
      topic: 'seguir a un trader',
      accion: 'signals',
      keys: ['seguir a un trader', 'como sigo a un trader', 'como pago una señal', 'desbloquear señal', 'planes de signals', 'cuanto cuesta una señal', 'following'],
      answer: [
        'En Signals tocas **Follow** en la tarjeta de un trader (o en su nombre o foto) y eliges plan: señal suelta, mensual o anual, pagado desde tu wallet en BNB o USDT. Desde ese momento ves su entrada, objetivo, stop y explicación, sus señales aparecen en la pestaña **Following** y puedes activar la campana para que te avise cuando publique.\n\nAntes de pagar puedes ver gratis su historial: señales, ganadas, perdidas, horas a las que publica y, en los analistas de la casa, la estrategia paso a paso.'
      ]
    },
    {
      topic: 'instalar la app',
      accion: 'instalar',
      keys: ['instalar', 'app', 'aplicacion', 'descargar', 'tener en el movil',
             'instalar en el telefono', 'como la instalo'],
      answer: [
        'DecFreedom se puede instalar como aplicación. En el ordenador tienes el botón **Instalar** en el menú de arriba; en el móvil, desde el menú del navegador.\n\nSe abre con su icono, a pantalla completa, y funciona aunque la conexión vaya lenta.',
        'Sí, se instala. Busca **Instalar** en el menú.\n\nUn aviso: si la instalas en el móvil, la wallet no se puede conectar dentro de la app. Para operar desde el teléfono es mejor entrar por el navegador de MetaMask o Trust.'
      ]
    },

    /* ══════════════ QUIÉN ESTÁ DETRÁS ══════════════ */
    {
      topic: 'quién es el CEO',
      keys: ['quien es el ceo', 'el ceo', 'ceo', 'quien es el fundador', 'fundador',
             'quien es el dueno', 'quien es el dueño', 'el dueño', 'quien manda',
             'quien dirige', 'director', 'con quien hablo', 'quien es jesus',
             'quien eres tu', 'eres el dueño', 'eres una persona real',
             'como se llama el dueño', 'quien lo dirige', 'jefe', 'quien es el jefe'],
      answer: [
        'El CEO de DecFreedom es **Jesús**. Es quien dirige el proyecto y quien responde personalmente cuando hace falta.\n\nAquí tienes su contacto directo:',
        '**Jesús** lleva DecFreedom. No hay una empresa grande detrás con departamentos: hay una persona con la que puedes hablar directamente.\n\nEste es su contacto:',
        'Se llama **Jesús** y es el fundador. Puedes escribirle tú mismo, sin intermediarios ni tickets de soporte:'
      ],
      contactCard: true
    },
    {
      topic: 'quién está detrás',
      keys: ['quien esta detras', 'quien hizo esto', 'quien lo lleva', 'quienes son',
             'quien creo aurex', 'de quien es', 'hay un equipo',
             'es una empresa', 'sois una empresa'],
      answer: [
        'Detrás de DecFreedom hay un equipo pequeño, y el contacto directo soy yo. No somos una empresa grande ni queremos parecerlo.\n\nLo que sí puedes comprobar tú mismo: los contratos son públicos y están en la blockchain.',
        'Es un proyecto de un equipo reducido. Puedes hablar directamente con nosotros, sin pasar por diez filtros.\n\nY lo importante: aunque desapareciéramos mañana, **tu dinero sigue en tu wallet**. No lo tenemos nosotros.',
        'Un equipo pequeño, con contacto directo. Nada de call center.\n\nY la parte que de verdad importa: no custodiamos fondos, así que no dependes de que sigamos aquí.'
      ],
      more: [
        'Si quieres verificarlo por tu cuenta: en la web, cada contrato tiene enlace a BscScan (botón Contracts). Ahí ves el código, las operaciones y quién puede hacer qué.\n\nNo hace falta que confíes en mi palabra.'
      ],
      contactCard: true
    },
    {
      topic: 'qué pasa si el precio baja',
      keys: ['si el precio baja', 'que pasa si baja', 'y si baja mucho', 'si cae el precio',
             'puedo perder', 'aqui puedo perder', 'se puede perder', 'hay riesgo',
             'que riesgo hay', 'y si el mercado cae', 'si se desploma',
             'que pasa si el precio baja', 'que pasa si el precio baja mucho',
             'y si el precio baja', 'si baja el precio', 'y si cae', 'riesgos',
             'es arriesgado', 'puedo perderlo todo'],
      answer: [
        'Sí, se puede perder. Te lo digo sin rodeos porque prefiero que lo sepas antes.\n\nEn Spot compras una moneda; si su precio baja, tu posición vale menos. **Tú decides** si vendes asumiendo la pérdida o si esperas a que recupere. Nadie cierra por ti: el control (y el riesgo) es tuyo.',
        'Puede pasar, y conviene tenerlo claro. Si compras y el precio cae, pierdes valor mientras no suba.\n\nComo **solo tú cierras tu posición**, decides tú cuándo salir. Por eso conviene operar con dinero que puedas dejar quieto un tiempo.'
      ],
      more: [
        'Dos cosas que ayudan:\n\n**Estudiar antes de entrar.** Para eso está la sección de Análisis: mapas de liquidez, Footprint, estructura… te dan contexto para decidir mejor.\n\n**Monedas grandes** (BNB, BTC, ETH) tienen más probabilidad de recuperarse que una moneda pequeña.\n\nY nunca pongas dinero que necesites la semana que viene.'
      ]
    },
    {
      topic: 'diferencia con otros exchanges',
      keys: ['binance', 'diferencia con binance', 'que diferencia hay con binance',
             'comparado con binance', 'y binance', 'mejor que binance', 'vs binance',
             'diferencia con otros', 'por que aqui', 'que os diferencia',
             'comparado con otros', 'coinbase', 'kucoin', 'exchange', 'otros exchanges',
             'que diferencia hay'],
      answer: [
        'La diferencia grande: **en Binance depositas tu dinero en su plataforma. Aquí no depositas nada.**\n\nTu wallet sigue siendo tuya, y cuando operas das un permiso por una cantidad que tú fijas y puedes retirar.',
        'En un exchange normal les entregas el dinero y confías en que te lo devuelvan. Aquí eso no ocurre: **nunca sale de tu wallet**.\n\nAdemás, sin registro ni KYC. No pedimos documentos a nadie.',
        'Tres diferencias: no custodiamos tus fondos, no pedimos identificación, y no puedes ser bloqueado por tu país.\n\nA cambio, tú eres responsable de tu wallet: si pierdes tus claves, no hay atención al cliente que las recupere.'
      ]
    },
    {
      topic: 'cuánto dinero necesito',
      keys: ['cuanto dinero necesito', 'cuanto necesito', 'con cuanto empiezo',
             'minimo para empezar', 'cuanto hace falta', 'necesito mucho dinero',
             'puedo empezar con poco', 'con 50 dolares', 'con 100', 'cuanto invierto',
             'cuanto dinero hace falta', 'dinero necesito para empezar',
             'cuanto dinero necesito para empezar', 'inversion minima', 'monto minimo'],
      answer: [
        'No hace falta mucho para probar. En Spot operas con el capital que quieras, y para empezar lo sensato es poco: ve cómo funciona todo sin jugarte nada importante.\n\nSuma siempre un poco de **BNB** en la wallet para el gas de la red.',
        'Puedes empezar con poco. Mi consejo: pon lo que puedas permitirte arriesgar mientras conoces la plataforma, y ten algo de BNB para el gas.\n\n**El trading tiene riesgo**, así que nada de dinero que necesites pronto.'
      ]
    },
    {
      topic: 'cuánto voy a ganar',
      keys: ['cuanto gano', 'cuanto puedo ganar', 'cuanto se gana', 'cuanto ganaria',
             'cuanto voy a ganar', 'cuanto rinde', 'que rentabilidad', 'rentabilidad',
             'cuanto da al mes', 'cuanto genera', 'ganancia mensual', 'cuanto produce',
             'si invierto 1000', 'si invierto 100', 'si pongo 500', 'con 1000 dolares',
             'con 10000', 'cuanto con 1000', 'porcentaje mensual', 'apy', 'roi'],
      answer: [
        'Te respondo con honestidad, no con promesas.\n\n**No hay rendimiento garantizado y aquí nadie opera por ti.** En Spot compras y vendes tú; lo que ganes (o pierdas) depende del mercado y de tus decisiones. Quien te prometa un porcentaje mensual te está mintiendo.',
        'No te voy a dar un número, porque sería inventado. Esto es trading que haces tú, no un producto de rendimiento.\n\nLo que sí te damos son **herramientas para decidir mejor** (la sección de Análisis) y la garantía de que tu dinero es tuyo todo el tiempo.'
      ],
      more: [
        'Una cosa importante que conviene entender:\n\nDecFreedom te da el **lugar y las herramientas** para operar de forma no custodial, pero **las decisiones y el resultado son tuyos**. No hay bots ni nadie operando por ti.\n\nPor eso: capital que puedas permitirte arriesgar, y fórmate antes de ir en serio (para eso está la Academia).'
      ]
    },



    /* ══════════════ LA ACADEMIA ══════════════ */
    {
      topic: 'la academia',
      accion: 'academy',
      keys: [
             'planes de la academia', 'que incluye la academia', 'que es la academia', 'academy', 'curso', 'cursos', 'formacion', 'aprender', 'cuanto cuesta la academia',
             'clases', 'quiero aprender', 'ensename', 'estudiar', 'donde aprendo',
             'como aprendo a operar', 'aprender trading', 'curso de trading',
             'quiero aprender trading', 'me ensenas', 'hay formacion'],
      answer: [
        'Sí, tenemos **DecFreedom Academy**: clases con examen, audiolibros y mi estrategia completa, de cero a cien.\n\nLa idea es que **entiendas lo que haces** cuando operas en Spot: leer un gráfico, gestionar el riesgo y decidir con criterio. Es educación, nunca consejo financiero.',
        '**DecFreedom Academy** es la parte de formación. De cero: qué es una criptomoneda, qué es el spread, cómo leer un gráfico, hasta la estrategia que uso yo.\n\nCada clase tiene examen y hace falta aprobar para pasar. No es una carpeta de vídeos: es un camino.'
      ],
      more: [
        'Lo que hay dentro:\n\n· **Plan de gestión de riesgo** con software para aplicarlo\n· Clases de cero a cien, cada una con su examen\n· **Audiolibros** escogidos uno a uno\n· **Lógica Estructural Avanzada**: mi estrategia, en fases\n· Tutoriales y ejemplos sobre operaciones reales\n· **Certificado** al aprobar cada materia\n\nTiene varios planes (mes, trimestre y año); el precio lo ves en la sección.'
      ],
      opciones: [
        { label: 'Qué es Spot', q: 'que es spot' },
        { label: 'Ver Análisis', q: 'liquidity pools' }
      ]
    },

    /* ══════════════ SEGURIDAD Y PERMISOS ══════════════ */
    {
      topic: 'los permisos de gasto',
      keys: ['permisos', 'permiso', 'quitar permisos', 'revocar', 'revocar permisos',
             'allowance', 'aprobacion', 'approve', 'como quito los permisos',
             'por que quitar permisos', 'permisos de gasto', 'quitar acceso',
             'que puede mover el contrato', 'el contrato puede tocar mi dinero'],
      answer: [
        'Cuando operas en Spot o en el Swap le das al contrato permiso (approve) para mover una moneda desde tu wallet. **Solo se usa en la operación que tú firmas.**\n\nPuedes verlo y quitarlo cuando quieras en **Shield** o en BscScan (Token Approvals). Es lo más eficaz que puedes hacer por tu seguridad.',
        'Un permiso de gasto es lo que le permite a un contrato mover una moneda tuya **cuando tú firmas una operación**. Sin tu firma no se mueve nada.\n\nEn **Shield** ves cada permiso activo y lo cortas en un clic. Treinta segundos.',
        'Buen hábito: **cuando dejes de usar una sección, quítale el permiso.** Si vuelves, te lo pide otra vez. No pierdes nada.\n\nImportante: si usaste el Spot antiguo (contrato 0xfC3c…73c11, retirado en diciembre de 2026), **revoca sus permisos** desde Shield o BscScan.'
      ],
      more: [
        'Por qué esto importa tanto:\n\nLa mayoría de robos grandes en cripto no son por contratos rotos, sino por **permisos que la gente dejó abiertos años atrás**. Si un contrato se ve comprometido y tú le diste permiso hace seis meses, puede vaciarte.\n\nCosas que **nunca** debes hacer: dar tu frase de recuperación a nadie, ni firmar algo que no entiendas.'
      ]
    },

    /* ══════════════ PROBLEMA DE ACCESO AL GRUPO ══════════════ */
    {
      topic: 'no puedo entrar al grupo',
      keys: ['no puedo entrar al grupo', 'no me deja entrar', 'no me acepta el bot',
             'pague y no entro', 'pague y no puedo entrar', 'el bot no me agrega',
             'no me agrega al grupo', 'restriccion telegram', 'no puedo unirme',
             'me rechaza el grupo', 'no me llega la invitacion', 'privacidad telegram',
             'no puedo ser agregado a grupos', 'ya pague y nada'],
      answer: [
        'Vamos a resolverlo. Lo más habitual es una de estas tres:\n\n**1.** Tu cuenta **no tiene nombre de usuario**. Ponlo en Telegram → Ajustes → Nombre de usuario.\n**2.** Escribiste **otro usuario** al pagar. Revisa que sea exactamente el tuyo.\n**3.** Tienes la **privacidad restringida** para grupos.\n\n¿Cuál te suena?',
        'Tranquilo, esto se arregla siempre.\n\nPrimero comprueba que tu cuenta **tiene nombre de usuario** (Ajustes → Nombre de usuario) y que es el mismo que pusiste al pagar. Es el fallo del 90% de los casos.\n\nSi ya lo tienes bien, escríbeme directo y te meto a mano:'
      ],
      more: [
        'Paso a paso:\n\n**1.** Telegram → Ajustes → **Nombre de usuario**. Si está vacío, pon uno.\n**2.** Ajustes → Privacidad y seguridad → **Grupos y canales** → ponlo en **Todos**.\n**3.** Escríbele **/estado** a nuestro bot: te dice si te consta el acceso.\n**4.** Vuelve a pedir entrar al grupo.\n\n**Si aun así no entras, no te quedes atascado: escríbeme y lo soluciono a mano.** Has pagado, así que es problema mío, no tuyo.'
      ],
      contactCard: true
    },

    {
      topic: 'tengo un problema',
      keys: ['tengo un problema', 'necesito ayuda', 'ayuda', 'ayudame', 'algo va mal',
             'me pasa algo', 'no me funciona', 'no me funciona nada', 'estoy preocupado',
             'estoy perdido', 'no entiendo nada', 'estoy agobiado', 'no se que hacer',
             'tengo un lio', 'tengo una duda', 'me puedes ayudar', 'necesito una mano',
             'estoy trabado', 'no me sale', 'no puedo', 'hay un error', 'me da error',
             'algo no va', 'tengo dificultad', 'estoy atascado'],
      answer: [
        'Claro, para eso estoy. Dime en qué parte tienes el problema y lo miramos juntos:',
        'Vamos a resolverlo. ¿En cuál de estos tienes la dificultad?',
        'Cuéntame. Para ayudarte mejor, dime de qué parte se trata:',
        'Sin problema. Elige dónde está el lío y te guío paso a paso:'
      ],
      noNudge: true,
      opciones: [
        { label: 'Mi wallet',     q: 'problema con la wallet' },
        { label: 'Spot',          q: 'que es spot' },
        { label: 'El gas',        q: 'problema con el gas' },
        { label: 'Análisis',      q: 'problema con liquidity pools' },
        { label: 'La Academia',   q: 'problema con la academia' },
        { label: 'Otra cosa',     q: 'contacto' }
      ]
    },
    {
      topic: 'problema con la wallet',
      keys: ['problema con la wallet', 'no conecta la wallet', 'no me conecta',
             'no puedo conectar', 'la wallet no conecta', 'error al conectar'],
      answer: [
        'Lo vemos. Suele ser una de estas:\n\n**En el móvil:** hay que abrir la web **desde el navegador de tu wallet**, no desde Chrome. Pulsa Conectar y elige tu wallet: se abre sola.\n**En el ordenador:** revisa que MetaMask esté desbloqueada y en **BNB Smart Chain**.\n**Si conecta pero no ves nada:** puede que estés en otra red. La web te lo dirá y te ofrece cambiarla.\n\n¿Te guío paso a paso?'
      ],
      opciones: [
        { label: 'Guíame',        q: 'como conecto la wallet' },
        { label: '¿Es seguro?',   q: 'es seguro mi dinero' }
      ]
    },
    {
      topic: 'problema con el gas',
      keys: ['problema con el gas', 'no tengo gas', 'me quede sin gas', 'gas insuficiente',
             'no puedo recargar gas', 'error de gas'],
      answer: [
        'El gas es el BNB que paga cada operación en la red. Sin un poco de BNB en tu wallet, no puedes firmar operaciones.\n\n**La solución:** ten algo de **BNB** en tu wallet (con poco basta, cada operación cuesta céntimos). Ese BNB es tuyo y lo pagas tú al firmar; no es un saldo nuestro.'
      ],
      opciones: [
        { label: '¿Qué es el gas?', q: 'que es el gas' },
        { label: '¿Dónde compro BNB?', q: 'como consigo bnb' }
      ]
    },
    {
      topic: 'problema con liquidity pools',
      keys: ['problema con liquidity pools', 'no me carga liquidity', 'liquidity no funciona', 'problema con analisis', 'analisis no carga',
             'no veo el mapa de liquidez', 'el mapa no carga', 'problema con el mapa'],
      answer: [
        'Vamos a resolverlo. Suele ser una de estas:\n\n**No se ve el mapa, solo la gráfica.** Cambia de temporalidad y vuelve: se recarga solo. Si sigue igual, pulsa **Reintentar** en el mensaje que aparece.\n\n**Se ve todo del mismo color.** Sube el **filtro de ruido** de la barra: deja solo las zonas fuertes y se lee mucho mejor.\n\n**No puedo entrar.** Necesitas un plan activo. Entra en Análisis y elige uno abajo.\n\n**No sé interpretarlo.** Eso te lo explico yo encantado.'
      ],
      opciones: [
        { label: 'Enséñame a usarlo', q: 'como uso liquidity pools' },
        { label: 'Los planes',        q: 'cuanto cuesta liquidity pools' }
      ]
    },
    {
      topic: 'problema con la academia',
      keys: ['problema con la academia', 'no puedo entrar a la academia',
             'problema con el curso'],
      answer: [
        'Casi siempre es el usuario de Telegram. Comprueba tres cosas:\n\n**1 ·** Que tu cuenta **tenga nombre de usuario** (Ajustes → Nombre de usuario).\n**2 ·** Que sea **exactamente el mismo** que pusiste al pagar.\n**3 ·** Que tengas permitido que te añadan a grupos (Ajustes → Privacidad → Grupos → Todos).\n\nSi está todo bien y sigue sin funcionar, **escríbeme directo y te meto a mano**. Has pagado, así que es cosa mía.'
      ],
      contactCard: true
    },

    /* ══════════════ BOTS RETIRADOS ══════════════ */
    {
      topic: 'bots retirados',
      boost: 1.6,
      keys: ['bot', 'bots', 'grid bot', 'gridbot', 'rejilla', 'cuadricula', 'dca', 'acumulador', 'cash out', 'cashout', 'crear bot', 'mis bots',
             'trading automatico', 'bot de trading', 'bots de trading', 'robot de trading', 'configuraciones rentables', 'suscripcion del bot', 'abrir un bot', 'futuros', 'orden limite', 'take profit', 'stop loss'],
      answer: [
        'Los **bots de trading** (Smart Grid, DCA, Acumulador y Cash Out), los **futuros** y las **órdenes límite/TP/SL** se **retiraron en diciembre de 2026** y ya no forman parte de DecFreedom. **No hay trading automático**: operas tú.\n\nLo que hay hoy: **Spot** (a mercado, sin comisión nuestra, solo tú cierras), **Swap**, **Launchpad**, **List Your Token**, **Terminal**, **Shield** y la sección de **Análisis** (17 herramientas, un pase las abre todas: 12 USD al mes o 100 al año). Todo no custodial. ¿Te cuento de alguna?'
      ],
      opciones: [{ label: 'Qué es Spot', q: 'que es spot' }, { label: 'Ver Análisis', q: 'liquidity pools' }]
    },

    /* ══════════════ REDES Y CONTACTO ══════════════ */
    {
      topic: 'redes sociales',
      keys: ['redes', 'redes sociales', 'red social', 'social', 'social media', 'sus redes', 'vuestras redes', 'nuestras redes',
             'siguenos', 'os sigo', 'los sigo', 'donde los sigo', 'donde seguirlos', 'donde los encuentro', 'donde publican',
             'perfiles', 'cuentas oficiales', 'canales oficiales', 'follow', 'pasame las redes', 'dame las redes', 'todas las redes'],
      answer: [
        'Estas son nuestras **redes oficiales** del equipo DecFreedom:\n\n• Telegram (comunidad): https://t.me/DecFreedom\n• X: https://x.com/DecFreedom\n• Instagram: https://www.instagram.com/decfreedom\n• Threads: https://www.threads.com/@decfreedom\n• Facebook: https://www.facebook.com/profile.php?id=61595121668424\n• YouTube: https://www.youtube.com/@DecFreedom\n• LinkedIn: https://www.linkedin.com/in/DecFreedom\n\nDonde más activos estamos es en la **comunidad de Telegram**: ahí respondemos rápido.'
      ],
      opciones: []
    },
    {
      topic: 'instagram',
      keys: ['instagram', 'insta', 'el instagram', 'su instagram', 'vuestro instagram', 'tienen instagram', 'cuenta de instagram',
             'pasame el instagram', 'dame el instagram', 'ig oficial', 'instagram oficial', 'perfil de instagram'],
      answer: ['Nuestro **Instagram** oficial: https://www.instagram.com/decfreedom'],
      opciones: []
    },
    {
      topic: 'youtube',
      keys: ['youtube', 'canal de youtube', 'su youtube', 'vuestro youtube', 'tienen youtube', 'el youtube', 'youtube oficial',
             'pasame el youtube', 'dame el youtube', 'canal de videos', 'sus videos', 'donde ven videos'],
      answer: ['Nuestro canal de **YouTube**: https://www.youtube.com/@DecFreedom'],
      opciones: []
    },
    {
      topic: 'facebook',
      keys: ['facebook', 'face', 'el facebook', 'su facebook', 'vuestro facebook', 'tienen facebook', 'pagina de facebook',
             'perfil de facebook', 'pasame el facebook', 'dame el facebook', 'facebook oficial', 'fb oficial'],
      answer: ['Nuestro **Facebook**:\n\n• Página: https://www.facebook.com/profile.php?id=61595121668424\n• Perfil profesional: https://www.facebook.com/profile.php?id=61595479222906'],
      opciones: []
    },
    {
      topic: 'linkedin',
      keys: ['linkedin', 'linked in', 'el linkedin', 'su linkedin', 'vuestro linkedin', 'tienen linkedin', 'pagina de linkedin',
             'pasame el linkedin', 'dame el linkedin', 'linkedin oficial', 'perfil de linkedin'],
      answer: ['Nuestro **LinkedIn**: https://www.linkedin.com/in/DecFreedom'],
      opciones: []
    },
    {
      topic: 'threads',
      keys: ['threads', 'el threads', 'su threads', 'vuestro threads', 'tienen threads', 'pasame el threads', 'dame el threads', 'threads oficial'],
      answer: ['Nuestro **Threads**: https://www.threads.com/@decfreedom'],
      opciones: []
    },
    {
      topic: 'x twitter',
      keys: ['twitter', 'el twitter', 'su twitter', 'vuestro twitter', 'tienen twitter', 'pasame el twitter', 'dame el twitter',
             'cuenta de x', 'la red x', 'perfil de x', 'twitter oficial', 'equis oficial'],
      answer: ['Nuestra cuenta de **X** (antes Twitter): https://x.com/DecFreedom'],
      opciones: []
    },
    {
      topic: 'correo email',
      keys: ['correo', 'correos', 'email', 'e-mail', 'mail', 'su correo', 'vuestro correo', 'pasame el correo', 'dame el correo',
             'correo oficial', 'email oficial', 'escribirles por correo', 'correo electronico', 'gmail', 'por mail', 'tienen correo'],
      answer: [
        'Puedes escribirnos a cualquiera de nuestros **correos oficiales**:\n\n• support@decfreedom.com\n• supportdecfreedom@gmail.com\n\nEso sí: por correo **tardamos más** en responder. Si quieres respuesta rápida, mejor por la **comunidad de Telegram**: https://t.me/DecFreedom'
      ],
      opciones: []
    },
    {
      topic: 'contacto',
      keys: ['contacto', 'hablar con alguien', 'hablar con una persona', 'soporte',
             'ayuda humana', 'atencion al cliente', 'quien lleva esto', 'el dueno',
             'telegram', 'whatsapp', 'grupo', 'comunidad', 'no me resuelves'],
      answer: [
        'Claro. Puedes escribirme directamente o pasarte por la comunidad, donde hay más gente que usa la plataforma.',
        'Te dejo por dónde localizarnos. Si es algo de tu caso concreto, mejor por mensaje directo.',
        'Aquí tienes. En el grupo suele haber respuesta rápida, y para algo personal, escríbeme directo.'
      ],
      contactCard: true
    },
    {
      topic: 'no lo sé',
      keys: ['__fallback__'],
      answer: [
        'Eso no lo tengo claro y prefiero no inventarme una respuesta.\n\n¿Te paso el contacto para que lo preguntes directamente?',
        'No sabría decirte con seguridad. Prefiero decírtelo a darte un dato equivocado.\n\nEn la comunidad seguro que te lo resuelven.',
        'Buena pregunta, pero no tengo el dato confirmado.\n\nPregúntalo por Telegram y te responden.'
      ],
      contactCard: true
    }
  ]
};
