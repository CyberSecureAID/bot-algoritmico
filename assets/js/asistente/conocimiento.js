/* ================================================================
   JESÚS — Asistente de DecFreedom
   SOLO EN ESPAÑOL, a propósito. Mantener dos idiomas obliga a duplicar
   cada respuesta y a que las dos versiones se desincronicen con el
   tiempo. Quien lo necesite en otro idioma tiene el traductor del
   navegador, que hoy funciona muy bien.
   Base de conocimiento. ÚNICO archivo a editar para cambiar lo que
   sabe o lo que dice. El motor (motor.js) no se toca.

   ── CÓMO ESCRIBIR AQUÍ ──────────────────────────────────────
   1. CORTO. Dos o tres frases. Lo demás se ofrece con "more".
   2. VARIANTES. Mínimo tres por respuesta: quien vuelva mañana no
      debe oír el mismo disco.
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

    /* Cada saludo se presenta y termina llevando al usuario a un terreno
       donde sabemos responder. Los botones hacen el resto: en vez de
       dejarle escribiendo a ciegas, le damos por dónde tirar. */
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

    /* ── CUANDO EL USUARIO DICE "SÍ" Y NO HAY MÁS QUE CONTAR ──────
       Antes se quedaba en blanco y la conversación moría. Ahora se le
       cuenta algo que de verdad le sirve, y se le dan opciones. */
    sugerencias: [
      {
        /* Va primera a propósito. Cuando alguien dice "sí" o "dime por
           dónde empezamos", lo que quiere es que le orienten, no que le
           suelten un bot al azar. Se le pregunta y él elige. */
        texto: 'Claro. Para no soltarte un ladrillo, dime qué te encaja mejor:',
        opciones: [
          { label: 'Soy nuevo del todo', q: 'como empiezo' },
          { label: 'Qué es Spot', q: 'que es spot' },
          { label: '¿Cuánto necesito?',  q: 'cuanto dinero necesito' },
          { label: '¿Es seguro?',        q: 'es seguro mi dinero' }
        ]
      },
      {
        texto: 'Mira, algo que mucha gente no sabe:\n\nEl **Accumulator** puede ganar dinero incluso cuando el precio no para de caer. Suena raro, pero tiene sentido: **cuanto más baja, más compra**, y cada compra abarata tu precio medio. Así no necesitas que el mercado vuelva a lo más alto para recuperar; basta con que suba un poco desde tu promedio.\n\n¿Te lo explico con números, o prefieres ver otro bot?',
        opciones: [
          { label: 'Con números', q: 'explicame el acumulador con numeros' },
          { label: 'Qué es Spot', q: 'que es spot' },
          { label: 'Cómo empiezo',            q: 'como empiezo' }
        ]
      },
      {
        texto: 'Te cuento lo que más le sorprende a la gente:\n\nEl **Smart Grid** no necesita que el precio suba para ganar. Le basta con que **se mueva**. Compra cuando baja un escalón y vende cuando sube al siguiente, una y otra vez. Un día lateral, de esos que parecen aburridos, es su mejor día.\n\n¿Quieres que te enseñe cómo se configura?',
        opciones: [
          { label: 'Sí, enséñame',      q: 'como funciona el smart grid' },
          { label: 'Algo más simple', q: 'que es el cash out' },
          { label: 'Cuánto necesito',   q: 'cuanto dinero necesito' }
        ]
      },
      {
        texto: 'Una cosa que conviene saber desde el principio:\n\nAquí **no depositas tu dinero en ningún sitio**. Se queda en tu wallet. El bot solo tiene permiso para mover una cantidad que tú fijas, y ese permiso lo quitas cuando quieras.\n\nEso significa que aunque nosotros desapareciéramos mañana, tu dinero seguiría siendo tuyo.\n\n¿Te enseño cómo se ven esos permisos?',
        opciones: [
          { label: 'Sí, enséñame',   q: 'permisos de gasto' },
          { label: 'Cómo empiezo',   q: 'como empiezo' },
          { label: 'Qué es Spot', q: 'que es spot' }
        ]
      },
      {
        texto: 'Va un consejo que ahorra disgustos:\n\n**Empieza con poco.** Con 50 USDT ya ves cómo se comporta un bot, y con eso decides si meter más. La prisa en esto sale cara.\n\n¿Te ayudo a montar el primero?',
        opciones: [
          { label: 'Sí, guíame',        q: 'guiame a montar mi bot' },
          { label: 'Cuéntame más', q: 'que es aurex' },
          { label: '¿Es seguro?',        q: 'es seguro mi dinero' }
        ]
      }
    ],

    /* Cuando dice que no quiere saber más: cerrar sin insistir. */
    cierre: [
      'Perfecto. Aquí sigo por si te surge algo.',
      'De acuerdo. Cuando quieras, pregúntame.',
      'Sin problema. Estoy por aquí.',
      'Vale. Si más adelante te surge una duda, escríbeme.'
    ],

    /* Atajos del menú: las preguntas que más se hacen, a un toque. */
    quick: [
      { label: '¿Qué es esto?',        q: 'que es aurex' },
      { label: '¿Cómo empiezo?',        q: 'como empiezo' },
      { label: 'Qué es Spot', q: 'que es spot' },
      { label: '¿Es seguro?',           q: 'es seguro mi dinero' },
      { label: '¿Cuánto cobran?',       q: 'comisiones' },
      { label: 'Hablar con alguien', q: 'contacto' }
    ],

    /* ── FRASES DEL MOTOR ────────────────────────────────────────
       El motor las usa en situaciones concretas: cuando no entiende,
       cuando la conversación se atasca, cuando alguien pregunta algo
       que no es de aquí. Los perfiles (nuevo / experto / problema) son
       los que definimos en el motor. */

    /* Une varias respuestas cuando preguntan dos cosas a la vez. */
    connectors: {
      first: ['', 'Vamos por partes. ', 'Te contesto a las dos. '],
      next:  ['Y sobre lo otro: ', 'En cuanto a lo segundo: ', 'Respecto a lo demás: ']
    },

    /* Cuando no se entiende lo que escribieron. */
    clarify: [
      'No te he cogido bien. ¿Puedes decírmelo con otras palabras?',
      'No estoy seguro de qué me pides. Cuéntame un poco más.',
      'Se me escapa lo que quieres decir. ¿Me lo explicas de otra forma?'
    ],

    /* Cuando falla dos veces seguidas: mejor una persona. */
    retry: [
      'Sigo sin pillarlo y no quiero hacerte perder el tiempo.\n\nUna persona te entenderá a la primera:',
      'Van dos veces que no acierto. Mejor te paso con alguien:'
    ],

    /* Cuando la conversación da vueltas. */
    escalate: [
      'Antes de seguir en círculos, escríbeme directamente. Te respondo yo mismo:',
      'Esto se resuelve mejor hablando. Aquí me tienes:'
    ],

    /* Cuando preguntan algo que no tiene nada que ver. */
    redirect: {
      any:      ['Eso se sale de lo mío: yo estoy aquí para DecFreedom.\n\n¿Te ayudo con algo de la plataforma?'],
      nuevo:    ['De eso no sé, lo siento. Lo mío es la plataforma: Spot, Swap, Análisis, Staking, Launchpad.\n\n¿Quieres que te cuente cómo funciona?'],
      experto:  ['Ahí no te puedo ayudar. Pregúntame de la plataforma y te respondo mejor.'],
      problema: ['Eso no lo llevo yo. Si tienes algún problema con DecFreedom, cuéntamelo y lo miramos.']
    },
    stillOffScope: [
      'Sigue sin ser lo mío, y por muchas vueltas que le demos no va a cambiar.\n\nSi es algo de DecFreedom, aquí estoy. Si no, mejor te lo resuelven en otro sitio.'
    ],

    /* Preguntas para saber por dónde ayudar. */
    triage: {
      any:      ['Para no adivinar: ¿es sobre **Spot o el Swap**, sobre **el marketplace**, o sobre **algo que no te funciona**?'],
      nuevo:    ['¿Te cuento primero **qué es DecFreedom**, o prefieres ir directo a **cómo empezar**?'],
      experto:  ['¿De qué bot me hablas, y qué configuración tienes puesta?'],
      problema: ['Cuéntame qué está pasando exactamente y desde cuándo.']
    },

    /* Empujoncitos para seguir la conversación. Suaves, nunca vendedores. */
    /* Los empujoncitos NO son para vender. Son para no dejar al usuario
       mirando la pantalla sin saber qué escribir. Preguntan si le queda
       alguna duda, no le ofrecen productos. Quien llega aquí suele venir
       con un problema, y lo último que necesita es que le vendan algo. */
    nudges: {
      any:      ['¿Te aclaro algo más?', '¿Alguna otra duda?', '¿Necesitas algo más?'],
      nuevo:    ['¿Te queda alguna duda?', '¿Quieres que te lo explique de otra forma?'],
      experto:  ['¿Necesitas el detalle de algo?'],
      problema: ['¿Sigue el problema, o se resolvió?', '¿Te ayudo con algo más de eso?']
    },

    /* Recapitula lo que entendió (del flujo de datos, que aquí no usamos). */
    reflect: {
      full:      ['Dime qué más necesitas.'],
      workCity:  ['Dime qué más necesitas.'],
      workWhen:  ['Dime qué más necesitas.'],
      workOnly:  ['Cuéntame un poco más y te ayudo mejor.']
    },

    /* Si dicen que es urgente. */
    urgent: [
      'Si es urgente, no pierdas tiempo conmigo: escríbeme directo y te respondo yo:',
      'Para algo urgente, mejor por mensaje directo. Aquí me tienes:'
    ],

    /* Cierre después de pasar el contacto. */
    afterSend: [
      'Listo. ¿Algo más en lo que te ayude?',
      'Hecho. Aquí sigo si necesitas otra cosa.'
    ],

    /* ── RESPUESTAS POR INTENCIÓN ────────────────────────────────
       Cuando alguien pregunta algo que no encaja en ningún tema pero SÍ
       se entiende qué quiere (un precio, una prueba, ayuda con un
       problema), se responde por aquí en vez de soltar el "no lo sé". */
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
          'Hay una suscripción mensual en BNB y una comisión pequeña en el swap. El importe exacto lo ves en tu perfil.\n\nEl gas de cada operación sale de tu saldo, no de tu inversión.',
          'El coste está en tu perfil, sección **Suscripción y gas**: ahí ves la cuota y lo que cuesta cada operación.\n\nNo cobramos porcentaje de tus ganancias.'
        ]
      },
      time: {
        answer: [
          'Depende del mercado. Un bot solo actúa cuando el precio llega a uno de tus niveles: puede ser en horas o en días.',
          'No hay un tiempo fijo. El bot espera a que el precio toque tus cuadrículas. En la gráfica ves cuánto falta para la más cercana.'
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
          'Claro. ¿De qué quieres que te hable: Spot, el Swap, las comisiones, cómo empezar?'
        ]
      },
      experience: {
        answer: [
          'DecFreedom lleva funcionando con usuarios reales, y todo lo que hace queda registrado en la blockchain.\n\nLo que te puedo garantizar es que tu dinero es tuyo; lo que no te puedo garantizar son ganancias.',
          'La plataforma está en marcha y los contratos son públicos.\n\nY te lo digo claro: ningún bot garantiza ganar. Lo que sí garantizamos es que nadie toca tus fondos.'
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

    /* Contacto real del proyecto. Sin números de teléfono a la vista. */
    contact: {
      telegram:   'https://t.me/JesusDevTrader',
      telegramTx: '@JesusDevTrader',
      /* ⚠️ WHATSAPP DESACTIVADO HASTA TENER EL NÚMERO.
         wa.me SOLO admite números de teléfono, nunca nombres de usuario.
         Por eso el botón no funcionaba: la dirección era imposible.

         PARA ACTIVARLO: pon aquí el número con prefijo de país y sin signos
         ni espacios. Ejemplo para España: 'https://wa.me/34612345678'
         Para Cuba: 'https://wa.me/5351234567'
         Mientras esté vacío, el botón sencillamente no aparece. */
      whatsapp:   'https://wa.me/5358648458',
      grupo:      'https://t.me/DecFreedom',
      grupoTx:    'DecFreedom',
      /* Redes y correos OFICIALES (los mismos del footer del sitio). El equipo responde
         mucho más rápido por la comunidad de Telegram; el correo tarda más. */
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

  /* Los "flujos" del bot original recogían datos del cliente para pasarlos
     a un comercial. Aquí no hacen falta: no pedimos datos a nadie, y para
     hablar con una persona está el botón de Telegram. Van vacíos para que
     el motor los encuentre y no falle. */
  flows: {},
  flowTalk: {
    cancel:  ['Dejamos eso entonces. ¿Algo más en lo que te ayude?'],
    thanks:  ['Listo. ¿Necesitas algo más?'],
    invalid: ['No me cuadra eso. ¿Puedes escribirlo de otra forma?']
  },

  /* ══════════════════════════════════════════════════════════
     GUÍAS PASO A PASO
     Un paso por mensaje. El usuario escribe "listo" y sigue. Nada de
     párrafos de treinta líneas que nadie lee.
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
        { label: 'Venderla en el mercado', q: 'como vendo en el marketplace' }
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
      intro: 'Comprar y vender al momento, con órdenes límite, toma de ganancia y stop de pérdida, sin que nadie te custodie el dinero.',
      pasos: [
        'En el menú de arriba, pulsa **Spot**.',
        'Elige la moneda y si quieres Long (comprar) o Short (ganar si baja).',
        'Pon tu capital y, si quieres, el precio límite, el TP (toma de ganancia) y el SL (stop de pérdida).',
        'Firma. Un ayudante automático ejecuta tus órdenes, siempre dentro de los límites que firmaste.'
      ],
      fin: 'Tus fondos nunca salen de tu wallet hasta que firmas, y el ayudante solo puede cerrar respetando lo que marcaste. El trading tiene riesgo: puedes perder parte de lo que pongas.',
      despues: [
        { label: '¿Qué comisión tiene?', q: 'comision del spot' },
        { label: 'Qué es Spot', q: 'que es spot' }
      ]
    },

    aportar: {
      titulo: 'Staking',
      accion: 'aportar',
      intro: 'Aportar fondos y recibir una parte de lo que genera la plataforma, repartido entre quienes participan.',
      pasos: [
        'En el menú de arriba, pulsa **Staking**.',
        'Mira cuánto hay aportado y elige cuánto quieres poner.',
        'Firma el depósito. Tus fondos entran a un contrato público y verificable.',
        'Cuando quieras, retiras según las reglas del contrato.'
      ],
      fin: 'Las recompensas son variables y nunca están prometidas: dependen de cuánto genere la plataforma y de cuánta gente aporte. Ningún número es una promesa de ganancia futura.',
      despues: [
        { label: '¿De dónde salen las recompensas?', q: 'de donde salen las recompensas del staking' },
        { label: 'Qué es Spot', q: 'que es spot' }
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
      fin: 'Perfecto, wallet conectada.\n\nAhora ya puedes cargar gas y montar tu primer bot.',
      despues: [
        { label: 'Montar un bot', q: 'guiame a montar el smart grid' },
        { label: '¿Qué es el gas?',      q: 'que es el gas' }
      ]
    }
  },

  /* ══════════════════════════════════════════════════════════════
     PREGUNTAS SIN CONTEXTO
     "¿Con cuánto puedo empezar?" no tiene una sola respuesta: depende
     de si habla de bots, del marketplace o de la academia. Antes se
     adivinaba y salía cualquier cosa. Ahora se repregunta y se lleva al
     usuario a elegir, que es donde el bot sí sabe responder bien.
     Van PRIMERO para que ganen a los temas generales.
     ══════════════════════════════════════════════════════════════ */
  kb: [
    {
      topic: 'referidos',
      keys: ['referidos', 'referido', 'referral', 'enlace de referido', 'link de referido', 'invitar amigos', 'programa de referidos', 'como gano por invitar', 'ganar invitando', 'comision por referido'],
      answer: [
        'DecFreedom tiene **programa de referidos**. Compartes tu **enlace** (se arma solo desde tu wallet) y quien entra por él queda ligado a tu wallet **on-chain**, de forma fija: nadie lo puede robar ni reasignar.\n\nGanas el **10% de cada pago** que hagan tus referidos, **en BNB y automáticamente**, en cada pago. Si toman el plan **mensual ($12)** ganas **$1.20** por referido; si toman el **anual ($100)** ganas **$10** por referido. Cuantos más traigas y más tiempo se queden, más ganas. Es no custodial: nosotros nunca tocamos los fondos.',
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
      keys: ['liquidity pools', 'liquidity pool', 'que es liquidity pools',
             'que es el liquidity pool', 'pool de liquidez', 'pools de liquidez',
             'mapa de liquidaciones', 'mapa de liquidez', 'para que sirve liquidity pools',
             'que hace liquidity pools', 'la herramienta de liquidez', 'liquidity'],
      answer: [
        '**Liquidity Pools** te enseña dónde está el dinero atrapado en el mercado.\n\nEn una gráfica normal ves el precio. Aquí ves además **los niveles donde hay posiciones esperando a ser liquidadas**: y el precio tiende a ir a buscarlas.\n\nEs una herramienta que en otras plataformas cuesta más de 50 dólares al mes. Aquí entra en el paquete completo.',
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
        'En el menú de arriba, botón **Liquidity**.\n\nAl entrar verás las herramientas disponibles y los planes de acceso. Pulsas **Liquidity Pools** y ya estás dentro.\n\nUna vez ahí: eliges moneda arriba a la izquierda, la temporalidad al lado, y el mapa se dibuja solo.'
      ],
      opciones: [
        { label: 'Cómo se usa',   q: 'como uso liquidity pools' },
        { label: 'Cuánto cuesta', q: 'cuanto cuesta liquidity pools' }
      ]
    },
    {
      topic: 'precio de liquidity pools',
      keys: ['cuanto cuesta liquidity pools', 'precio de liquidity pools',
             'cuanto vale liquidity pools', 'planes de liquidity',
             'suscripcion liquidity pools'],
      answer: [
        'Hay tres planes, y dan acceso a **todas** las herramientas:\n\n· **3 USD**: una semana\n· **10 USD**: un mes\n· **20 USD**: tres meses *(el recomendado)*\n\nSe paga en **BNB o USDT** desde tu wallet. Y si renuevas antes de que caduque, los días que te quedan se suman.\n\nPara comparar: herramientas parecidas cuestan 50 dólares al mes o más.'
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
        'Te voy a ser honesto, porque prefiero eso a venderte humo:\n\n**No podemos garantizarte un rendimiento fijo.** Nadie puede, y quien lo haga te está mintiendo. Esto depende del mercado, y el mercado unos meses se mueve mucho y otros se queda plano.\n\nLo que sí puedo decirte: **el bot gana cuando el precio se mueve**. Así que si buscas más actividad, opera con monedas volátiles: DOGE, SHIB, SOL, antes que con las tranquilas.\n\nY empieza con lo que puedas dejar quieto. La prisa en esto sale cara.',
        'Ojalá pudiera darte una cifra, pero sería inventada.\n\n**Nosotros no ofrecemos rendimiento fijo**: el bot gana según cuánto se mueva el precio, y eso no lo controla nadie. En 30 días puedes tener muchas vueltas o casi ninguna.\n\nLo que sí está en tu mano: **elegir monedas que se muevan**. Una moneda volátil da más vueltas que una estable, y cada vuelta es ganancia.\n\n¿Te explico cómo se calcula lo que deja cada vuelta?'
      ],
      more: [
        'Lo que sí puedo explicarte es **cómo se genera el beneficio**.\n\nCada vez que el bot completa una vuelta, compra abajo, vende arriba, se queda con la diferencia, ya descontadas las comisiones.\n\n**Cuantas más vueltas, más beneficio.** Y las vueltas las pone el mercado: un mes movido da muchas, uno plano da pocas.\n\nPor eso conviene operar con monedas que se muevan, y por eso nadie serio te va a prometer un porcentaje fijo.'
      ],
      opciones: [
        { label: 'Monedas volátiles', q: 'que monedas son mas volatiles' },
        { label: 'Ver los números',   q: 'cuanto puedo ganar' }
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
      topic: 'monedas volátiles',
      keys: ['que monedas son mas volatiles', 'monedas volatiles', 'que moneda me recomiendas',
             'con que moneda opero', 'cual moneda es mejor', 'que moneda uso',
             'mejor moneda para el bot', 'con que cripto opero'],
      answer: [
        'Depende de lo que busques:\n\n**Si quieres más movimiento** (más vueltas, más riesgo): DOGE, SHIB, SOL. Se mueven mucho y el bot trabaja más.\n\n**Si quieres tranquilidad** (menos vueltas, más estable): BNB, BTCB, ETH. Suben y bajan menos, pero son las de siempre.\n\nUn consejo: **si es tu primera vez, empieza con BNB.** Es la moneda de la red, la vas a necesitar igual para el gas, y se mueve lo justo.'
      ],
      opciones: [
        { label: 'Montar un bot',   q: 'guiame a montar mi bot' },
        { label: '¿Y si baja?',     q: 'que pasa si el precio baja' }
      ]
    },
    {
      topic: 'con cuánto empiezo (sin contexto)',
      keys: ['con cuanto puedo empezar', 'con cuanto empiezo', 'cuanto necesito para empezar',
             'con cuanto se empieza', 'cuanto hace falta para empezar', 'con cuanto arranco',
             'cuanto se necesita para empezar', 'con cuanto puedo arrancar', 'con cuanto',
             'cuanto para empezar', 'cual es el minimo para empezar', 'minimo para empezar'],
      answer: [
        '¿Puedes darme un poco más de contexto? Te lo pregunto porque aquí hay varios servicios y cada uno funciona distinto:\n\n· **Los bots** operan por ti en el mercado\n· **El Marketplace** es para comprar y vender cripto con otras personas\n· **La Academia** tiene planes de formación\n\nEscoge una opción y te guío con detalle.',
        'Déjame entender bien qué buscas, porque tenemos varias cosas y el mínimo no es el mismo en cada una:\n\n· **Bots de trading**: pones capital y operan solos\n· **Marketplace**: vendes tus criptos a quien te las compre\n· **Academia**: formación de cero a cien\n\nDime cuál te interesa y te lo explico bien.',
        'Para responderte bien necesito saber a qué te refieres. Aquí tienes:\n\n· **Los bots**, que operan con tu capital\n· **El Marketplace**, para comprar y vender entre personas\n· **La Academia**, con sus planes\n\nEscoge una de las opciones y seguimos.'
      ],
      noNudge: true,
      opciones: [
        { label: 'Qué es Spot', q: 'que es spot' },
        { label: 'El Marketplace', q: 'cuanto necesito para el marketplace' },
        { label: 'La Academia',    q: 'cuanto cuesta la academia' }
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
      /* Las erratas del saludo son las más frecuentes y las más cortas,
         demasiado para que el corrector automático las cace. Se listan. */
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

    /* ══════════════ LA PREGUNTA MÁS IMPORTANTE ══════════════
       Va primero a propósito: mucha gente llega desconfiando, y con razón.
       Merece una respuesta directa, no un rodeo. */
    {
      topic: 'esto es una estafa',
      keys: ['estafa', 'es estafa', 'esto es una estafa', 'sera estafa', 'es fraude',
             'fraude', 'scam', 'me van a robar', 'timo', 'es un timo', 'engano',
             'no me fio', 'no me fio de esto', 'desconfio', 'esto es real',
             'es real', 'es de verdad', 'es legitimo', 'puedo confiar'],
      answer: [
        'Es la pregunta correcta, y me alegra que la hagas.\n\n**La respuesta corta: no puedo pedirte que confíes, y no lo voy a hacer.** Lo que sí puedo decirte es que aquí **no depositas tu dinero en ningún sitio**. Sigue en tu wallet. Si esto fuera una estafa, no habría nada que robarte.',
        'Haces bien en preguntar. En cripto hay muchísimo fraude.\n\nLo que nos diferencia: **nunca tocamos tu dinero**. No hay depósito, no hay saldo nuestro, no hay que confiar en que te devolvamos nada. Tu wallet es tuya todo el tiempo.',
        'Pregunta legítima. Te respondo sin marketing:\n\nNo custodiamos fondos. El contrato solo tiene permiso para mover la cantidad exacta que tú autorices, y **ese permiso lo quitas en un clic** desde tu perfil.\n\nAdemás, todo el código está publicado: cualquiera puede revisarlo.'
      ],
      more: [
        'Cómo comprobarlo tú mismo, sin fiarte de mí:\n\n**1.** Los contratos están en BscScan. Puedes leer el código y ver cada operación.\n**2.** En tu perfil ves los permisos activos y los quitas cuando quieras.\n**3.** Empieza con 50 USDT. Si algo no te cuadra, cancelas y recuperas.\n\nY una regla que vale para toda la cripto: **nadie legítimo te pedirá jamás tu frase de recuperación.** Nosotros tampoco.'
      ]
    },

    /* ══════════════ QUÉ ES AUREX ══════════════ */
    {
      topic: 'qué es DecFreedom',
      keys: [
        'que es decfreedom', 'que es decfreedom', 'decfreedom', 'decfreedom',
        'que es decfreedom oficial', 'hablame de decfreedom', 'cuentame de decfreedom',
        'que es aurex', 'qué es aurex', 'que es esto', 'que es esta pagina',
        'que es aurex finance',
        'que es este sitio', 'que es la plataforma', 'de que va', 'de que va esto',
        'de que se trata', 'que hacen', 'que hacen aqui', 'que ofrecen',
        'para que sirve', 'para que sirve esto', 'que puedo hacer aqui',
        'explicame la plataforma', 'explicame esto', 'como funciona la pagina',
        'como funciona aurex', 'como funciona esto', 'que tipo de plataforma es',
        'que es aurex finance', 'aurex', 'hablame de aurex', 'cuentame de aurex',
        'informacion', 'informame', 'quiero saber mas', 'de que trata',
        'que servicios tienen', 'que servicios ofrecen', 'que hay aqui',
        'esto que es', 'y esto', 'nunca habia visto esto', 'primera vez aqui'
      ],
      answer: [
        'DecFreedom es una **plataforma DeFi no custodial** sobre BNB Smart Chain: todo se firma desde tu propia wallet y nunca custodiamos tu dinero. Ni registro, ni KYC, ni depósitos.\n\nQué hay dentro: **Swap**, **Launchpad**, **List Your Token**, **Terminal**, **Spot** y la sección de **Análisis** (herramientas profesionales de análisis con capa gratis y capa de pago). No hay bots de trading ni trading automático.',
        'Es un conjunto de herramientas cripto donde **tú siempre tienes la llave**: Swap, Launchpad, listado de tokens, Terminal, Spot y Análisis. Cada acción es una transacción que firmas desde tu wallet, y los contratos están verificados en BscScan (botón Contracts).'
      ],
      opciones: [
        { label: 'Análisis',  q: 'liquidity pools' },
        { label: 'Swap',      q: 'swap' },
        { label: 'Spot',      q: 'spot' }
      ]
    },
    {
      topic: 'no custodial',
      keys: [
             'es seguro mi dinero', 'no custodial', 'custodia', 'quien tiene mi dinero', 'donde esta mi dinero',
             'tienen mi dinero', 'me pueden robar', 'se quedan con mi dinero',
             'es seguro', 'seguridad', 'confiar', 'es confiable', 'es estafa', 'scam',
             'esto es una estafa', 'es una estafa', 'sera estafa', 'es fraude',
             'y si desaparecen', 'si desaparecen con mi dinero', 'y si se van con mi dinero',
             'me van a robar', 'puedo confiar', 'es de fiar', 'no me fio',
             'donde veo que es real', 'como se que es real', 'como compruebo'],
      answer: [
        '**Tu dinero nunca sale de tu wallet.** No lo depositas en ningún sitio: sigue siendo tuyo todo el tiempo.\n\nLo que haces es dar permiso al contrato para mover una cantidad concreta, y ese permiso lo puedes quitar cuando quieras desde tu perfil.',
        'No custodiamos nada. Ni yo ni nadie de DecFreedom puede tocar tus fondos.\n\nEl bot funciona con un permiso limitado que tú das y tú retiras. Está en tu perfil, sección **Permisos de gasto**.',
        'Aquí no hay depósitos. Tu dinero está en tu wallet, y solo se mueve cuando el contrato ejecuta una operación que tú configuraste.\n\nEs la diferencia principal con un exchange centralizado.'
      ],
      more: [
        'Cómo protegerte, en concreto:\n\n**1.** Los permisos son por cantidad exacta, nunca ilimitados.\n**2.** Puedes revocarlos en tu perfil, en un clic.\n**3.** Los contratos son públicos: puedes verlos en BscScan.\n**4.** Nunca te pediremos tu frase de recuperación. **Nadie legítimo lo hace jamás.**'
      ]
    },

    /* ══════════════ LOS BOTS ══════════════ */
    
    

    /* ══════════════ EMPEZAR ══════════════ */
    {
      topic: 'cómo empezar',
      opciones: [
        { label: 'Conectar wallet',  q: 'como conecto la wallet' },
        { label: '¿Cuánto pongo?', q: 'cuanto dinero necesito' },
        { label: 'Guíame', q: 'guiame a montar mi bot' }
      ],
      keys: [
             'dime por donde empezamos', 'por donde empezamos', 'por donde empiezo',
             'dime por donde empiezo', 'por donde empezar', 'por donde',
             'dime por donde', 'empezamos', 'empecemos', 'vamos a empezar',
             'guiame a montar mi bot', 'por donde empiezo', 'por donde empezamos', 'dime por donde empezamos', 'como empiezo', 'como empezar', 'primeros pasos', 'soy nuevo',
             'como creo un bot', 'como hago un bot', 'quiero empezar', 'que necesito'],
      answer: [
        'Tres pasos:\n\n**1.** Conecta tu wallet (MetaMask, Trust o SafePal).\n**2.** Deposita un poco de BNB para el gas de las operaciones.\n**3.** Elige un bot, toca "Configuraciones rentables" y escoge una.\n\n¿Te explico alguno de los pasos?',
        'Necesitas una wallet con algo de BNB y las monedas que quieras operar.\n\nLuego eliges el bot, pulsas **Configuraciones rentables** y el sistema te propone opciones ya calculadas para que ganen de verdad.',
        'Lo primero es conectar tu wallet. Después, cargar un poco de gas (con 0,01 BNB tienes para muchas operaciones) y crear tu primer bot.\n\nSi no sabes cuál elegir, el **Equilibrado** del Smart Grid es buen punto de partida.'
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
             'recargar gas', 'depositar gas', 'bnb para gas', 'comision de red'],
      answer: [
        'El gas es lo que cuesta cada operación en la red. Lo depositas una vez y de ahí van saliendo las compras y ventas de tus bots.\n\nCada operación cuesta unos **0,00002 BNB** (un céntimo). Con 0,01 BNB tienes para cientos.',
        'Es el combustible de tus bots. Sin gas, no pueden operar.\n\nLo cargas desde la pantalla principal y **es tuyo**: puedes retirarlo cuando quieras.',
        'Es un saldo tuyo dentro del contrato para pagar las operaciones en la red. Un saldo único que comparten todos tus bots.\n\nCon poco alcanza: cada operación cuesta alrededor de un céntimo.'
      ]
    },
    {
      topic: 'comisiones',
      keys: ['comision', 'comisiones', 'cuanto cobran', 'cuanto cobran de comision',
             'cuanto cuesta usar', 'suscripcion', 'cuota', 'cuota mensual', 'es gratis',
             'tarifas', 'que cobran', 'me cobran', 'hay que pagar', 'cuanto se paga'],
      answer: [
        'Hay una **suscripción mensual en BNB** para usar los bots, y una comisión pequeña en el swap.\n\nEl coste de cada operación (el gas) sale de tu saldo, no de tu inversión. Lo ves exacto en tu perfil.',
        'Puedes ver el importe exacto de la cuota en tu perfil, sección **Suscripción y gas**. Y también cuánto cuesta cada operación.\n\nNo cobramos porcentaje de tus ganancias.',
        'Suscripción mensual para los bots y comisión en el swap. El gas de red va aparte y es lo que cuesta operar en la blockchain, no es nuestro.'
      ]
    },

    /* ══════════════ PROBLEMAS ══════════════ */
    ,
    {
      topic: 'perdí dinero',
      keys: ['perdi dinero', 'perdi plata', 'perdi', 'estoy en perdida', 'voy perdiendo',
             'me esta dando perdida', 'perdida', 'bajo mi inversion', 'estoy negativo',
             'estoy perdiendo', 'me hizo perder', 'perdi mi dinero', 'voy en rojo'],
      answer: [
        'Te lo digo con franqueza: **los bots no garantizan ganancias**. Funcionan bien cuando el mercado se mueve dentro de un rango, y mal cuando se va en una sola dirección y no vuelve.\n\n¿Me cuentas qué bot es y qué configuración pusiste? Miramos si hay algo ajustable.',
        'Es posible perder, y conviene tenerlo claro desde el principio.\n\nSi el precio se salió del rango, el bot se queda esperando con la moneda comprada. No has perdido el dinero: está en forma de moneda, valiendo menos hasta que recupere.\n\nCuéntame tu caso y lo vemos.',
        'Lo siento. El mercado no siempre acompaña.\n\nUna cosa importante: si el bot no ha vendido, la pérdida no está cerrada. Tienes la moneda, y su precio puede volver. Cancelar ahora sí la haría real.'
      ],
      contactCard: true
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
        'El swap te deja cambiar una moneda por otra al momento, desde tu propia wallet.\n\nFunciona sobre PancakeSwap, con una comisión pequeña por usar la plataforma.',
        'Intercambio directo entre monedas. Eliges qué das y qué quieres, y se hace en una operación.'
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
        'Es una herramienta para lanzar tu propio token desde tu wallet, con bloqueos de liquidez para dar confianza. El contrato se despliega solo y queda a tu nombre.'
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
      keys: ['spot', 'que es el spot', 'como funciona el spot', 'orden limite', 'take profit', 'stop loss',
             'tp y sl', 'long', 'short', 'trading spot', 'comision del spot', 'comprar y vender al momento'],
      answer: [
        'El Spot te deja comprar y vender con órdenes límite, toma de ganancia (TP) y stop de pérdida (SL). Un ayudante automático las ejecuta, siempre dentro de los límites que firmaste.\n\nTus fondos no salen de tu wallet hasta que firmas. El trading tiene riesgo: puedes perder.',
        'Es trading al momento, no custodial: pones tu límite, tu TP y tu SL, firmas, y el sistema cierra respetando eso. Cobra 1% solo sobre la ganancia.'
      ]
    },
    {
      topic: 'staking',
      accion: 'aportar',
      keys: ['staking', 'stake', 'aportar', 'rewards', 'recompensas', 'que es rewards', 'como funciona rewards', 'que es el staking', 'como funciona el staking',
             'rendimiento', 'ganar aportando', 'de donde salen las recompensas', 'poner fondos a trabajar', 'reclamar recompensas', 'cashback'],
      answer: [
        'El Staking ahora se llama **Rewards** y ya no hay que depositar nada.\n\nCada mes, la mitad de lo que la plataforma cobra en todos sus servicios va a un fondo. Ese fondo se reparte entre las wallets que **pagaron algún servicio ese mes**, en proporción a lo que pagaron. Al cerrar el mes, reclamas y recibes BNB en tu wallet. Sin depósitos, sin bloqueos, nadie guarda tu dinero.',
        'Rewards es un reparto de ingresos: usas un servicio de pago (Análisis, Shield, Terminal, Launchpad, List Your Token, Swap) y ese mes participas del fondo según lo que pagaste. No es un rendimiento fijo: si la plataforma cobra poco, el fondo es pequeño. Todo se ve en el libro público de la sección.'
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
      topic: 'instalar la app',
      accion: 'instalar',
      keys: ['instalar', 'app', 'aplicacion', 'descargar', 'tener en el movil',
             'instalar en el telefono', 'como la instalo'],
      answer: [
        'DecFreedom se puede instalar como aplicación. En el ordenador tienes el botón **Instalar** en el menú de arriba; en el móvil, desde el menú del navegador.\n\nSe abre con su icono, a pantalla completa, y funciona aunque la conexión vaya lenta.',
        'Sí, se instala. Busca **Instalar** en el menú.\n\nUn aviso: si la instalas en el móvil, la wallet no se puede conectar dentro de la app. Para operar desde el teléfono es mejor entrar por el navegador de MetaMask o Trust.'
      ]
    },

    /* ══════════════ LO QUE SALIÓ EN LA AUDITORÍA ══════════════
       Preguntas reales que la gente hizo y el asistente no supo responder. */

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
             'quien es el dueno', 'quien creo aurex', 'de quien es', 'hay un equipo',
             'es una empresa', 'sois una empresa'],
      answer: [
        'Detrás de DecFreedom hay un equipo pequeño, y el contacto directo soy yo. No somos una empresa grande ni queremos parecerlo.\n\nLo que sí puedes comprobar tú mismo: los contratos son públicos y están en la blockchain.',
        'Es un proyecto de un equipo reducido. Puedes hablar directamente con nosotros, sin pasar por diez filtros.\n\nY lo importante: aunque desapareciéramos mañana, **tu dinero sigue en tu wallet**. No lo tenemos nosotros.',
        'Un equipo pequeño, con contacto directo. Nada de call center.\n\nY la parte que de verdad importa: no custodiamos fondos, así que no dependes de que sigamos aquí.'
      ],
      more: [
        'Si quieres verificarlo por tu cuenta: en la web, cada contrato tiene enlace a BscScan. Ahí ves el código, las operaciones y quién puede hacer qué.\n\nNo hace falta que confíes en mi palabra.'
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
        'Sí, se puede perder. Te lo digo sin rodeos porque prefiero que lo sepas antes.\n\nSi el precio baja, el bot compra y **espera**. No vende con pérdida: se queda con la moneda hasta que recupere. Tu dinero no desaparece, pero está ahí abajo esperando.',
        'Puede pasar, y conviene tenerlo claro. Si el mercado cae por debajo de tu rango, el bot deja de operar y se queda con la moneda comprada.\n\nNo pierdes el dinero de golpe: lo tienes en forma de moneda, valiendo menos hasta que suba.',
        'Se puede perder, sí. Estos bots funcionan bien cuando el precio se mueve dentro de un rango, y mal cuando se va en una dirección y no vuelve.\n\nPor eso conviene usar dinero que puedas dejar quieto un tiempo.'
      ],
      more: [
        'Dos cosas que ayudan:\n\n**Un rango amplio** aguanta caídas mayores sin salirse.\n**Monedas grandes** (BNB, BTC, ETH) tienen más probabilidad de recuperarse que una moneda pequeña.\n\nY nunca pongas dinero que necesites la semana que viene.'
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
        'La diferencia grande: **en Binance depositas tu dinero en su plataforma. Aquí no depositas nada.**\n\nTu wallet sigue siendo tuya, y el bot solo tiene permiso para mover una cantidad que tú fijas y puedes retirar.',
        'En un exchange normal les entregas el dinero y confías en que te lo devuelvan. Aquí eso no ocurre: **nunca sale de tu wallet**.\n\nAdemás, sin registro ni KYC. No pedimos documentos a nadie.',
        'Tres diferencias: no custodiamos tus fondos, no pedimos identificación, y no puedes ser bloqueado por tu país.\n\nA cambio, tú eres responsable de tu wallet: si pierdes tus claves, no hay atención al cliente que las recupere.'
      ]
    },
    {
      topic: 'guiarme paso a paso',
      keys: ['me puedes guiar', 'guiarme', 'ayudame a montar', 'como monto mi bot',
             'ayudame a crear', 'paso a paso', 'que hago primero', 'y despues que hago',
             'cual me recomiendas', 'que me recomiendas', 'que bot me conviene',
             'no se cual elegir', 'ayudame a elegir'],
      answer: [
        'Vamos por pasos.\n\n**1.** Conecta tu wallet arriba a la derecha.\n**2.** Carga un poco de gas: con 0,01 BNB tienes para cientos de operaciones.\n**3.** Elige el bot **Smart Grid** y pulsa **Configuraciones rentables**.\n**4.** Escoge **Equilibrado** y dale a Encender.\n\n¿Por cuál vas?',
        'Te guío. Si es tu primera vez, lo más sencillo:\n\nConecta la wallet → carga gas → elige **Cash Out**, que solo hace una venta y se entiende a la primera.\n\nCuando le cojas el aire, pasas al Smart Grid. ¿Empezamos?',
        'Claro. Lo primero es la wallet conectada y algo de gas cargado.\n\nDespués: **Smart Grid** con la configuración **Equilibrado** es el punto de partida más razonable. Ya viene calculada para que cada vuelta deje beneficio.\n\n¿Tienes ya la wallet conectada?'
      ],
      more: [
        'Un consejo de arranque: **empieza con poco**. 50 o 100 USDT bastan para ver cómo se comporta.\n\nY mira la gráfica del bot un par de días antes de meter más. Ahí ves las cuadrículas y cuánto falta para que dispare.'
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
        'Puedes empezar con **50 USDT** tranquilamente. Las configuraciones están calculadas para que rindan incluso con esa cantidad.\n\nY aparte, un poco de BNB para el gas: con 0,01 tienes para cientos de operaciones.',
        'No hace falta mucho. Con 50 o 100 USDT ya funciona, y es lo que te recomiendo para empezar: poco, ver cómo se comporta, y luego decidir.\n\nSuma un poquito de BNB para el gas y listo.',
        'Puedes arrancar con poco: el sistema es flexible y no te pone trabas.\n\nEso sí, **el beneficio va en proporción al capital**. Con una cantidad pequeña el bot opera igual, pero lo que gane será pequeño también.\n\nMi consejo: pon lo que puedas dejar quieto unos meses, y elige monedas que se muevan.'
      ]
    },

    /* ══════════════ PREGUNTAS DE DINERO ══════════════
       Las que más se hacen. Se responden con números reales y sin
       prometer nada: es la única forma de que confíen. */
    {
      topic: 'cuánto voy a ganar',
      keys: ['cuanto gano', 'cuanto puedo ganar', 'cuanto se gana', 'cuanto ganaria',
             'cuanto voy a ganar', 'cuanto rinde', 'que rentabilidad', 'rentabilidad',
             'cuanto da al mes', 'cuanto genera', 'ganancia mensual', 'cuanto produce',
             'si invierto 1000', 'si invierto 100', 'si pongo 500', 'con 1000 dolares',
             'con 10000', 'cuanto con 1000', 'porcentaje mensual', 'apy', 'roi'],
      answer: [
        'Te respondo con números reales, no con promesas.\n\n**Cada vuelta del Smart Grid deja entre un 2% y un 4%** de lo que mueve esa cuadrícula, ya sin comisiones. Cuántas vueltas dé depende del mercado: un día movido puede dar varias, uno plano ninguna.\n\n**Nadie puede decirte cuánto vas a ganar al mes**, y quien te lo diga te está mintiendo.',
        'Lo que sí puedo decirte es cómo funciona:\n\n**El bot gana cuando el precio se mueve.** Cada vuelta completa deja su beneficio, y cuantas más vueltas dé, mejor te va.\n\n**Cuántas vueltas habrá no lo decide nadie más que el mercado.** Por eso no hay porcentaje mensual garantizado: hay una mecánica que funciona y un mercado que marca el ritmo.',
        'No te voy a dar un porcentaje mensual, porque sería inventado.\n\nLo real: cada operación completa deja **entre 2% y 4%** de lo que mueve, después de comisiones. La frecuencia la pone el mercado.\n\nHay meses buenos y meses en que el bot apenas opera.'
      ],
      more: [
        'Una cosa importante que conviene entender:\n\n**El bot necesita que el precio suba y baje.** Si el mercado se mueve dentro de un rango, va completando vueltas y cada una deja beneficio.\n\n**Si el precio se va en línea recta y no vuelve**, el bot deja de operar y espera. No pierdes tu dinero: lo tienes en forma de moneda. Pero puede tardar en recuperar.\n\nPor eso: capital que puedas dejar quieto, y monedas con movimiento.'
      ]
    },
    {
      topic: 'cuánto me recomiendas invertir',
      keys: ['cuanto me recomiendas', 'que cantidad recomiendas', 'cuanto deberia invertir',
             'con 300 esta bien', 'con 500 esta bien', 'esta bien empezar con',
             'es suficiente', 'me alcanza con', 'que me recomiendas invertir',
             'cuanto pongo', 'cuanto meto', 'es poco', 'es mucho'],
      answer: [
        'Mi recomendación sincera: **empieza con lo que no te duela dejar quieto tres meses.**\n\nPara la mayoría eso son 100-300 USDT. No porque con más no funcione, sino porque así aprendes cómo se comporta sin jugarte nada importante.',
        'Con **300 USDT** vas perfectamente. De hecho es una cantidad muy razonable: suficiente para que las comisiones no pesen, y poco para dormir tranquilo.\n\nLa regla de oro: **nunca dinero que necesites pronto.**',
        'Depende menos de la cantidad y más de una cosa: que sea dinero que puedas **dejar quieto**. Estos bots trabajan con el tiempo.\n\nCon 100 ya funciona. Con 300 va cómodo. Y lo que no haría es empezar con todo lo que tienes.'
      ],
      more: [
        'Un consejo práctico:\n\n**Elige monedas que se muevan.** DOGE, SHIB o SOL oscilan bastante más que las tranquilas, y cada oscilación es una oportunidad para el bot.\n\nY otro: **no toques el bot los primeros días.** Estos sistemas trabajan con el tiempo. La gente que cancela a la semana suele hacerlo justo antes de que el mercado se mueva.'
      ]
    },



    /* ══════════════ LA ACADEMIA ══════════════ */
    {
      topic: 'la academia',
      accion: 'academy',
      keys: [
             'planes de la academia', 'que incluye la academia', 'que es la academia', 'academy', 'curso', 'cursos', 'formacion', 'aprender',
             'clases', 'quiero aprender', 'ensename', 'estudiar', 'donde aprendo',
             'como aprendo a operar', 'aprender trading', 'curso de trading',
             'quiero aprender trading', 'me ensenas', 'hay formacion'],
      answer: [
        'Sí, tenemos **DecFreedom Academy**: 17 clases con examen, 20 audiolibros y mi estrategia completa en tres fases.\n\nLa idea es que no dependas de los bots para siempre. Está bien que trabajen por ti, pero **entender lo que hacen es lo que te da tranquilidad**.',
        '**DecFreedom Academy** es la parte de formación. De cero: qué es una criptomoneda, qué es el spread, cómo leer un gráfico, hasta la estrategia que uso yo.\n\nCada clase tiene examen y hacen falta 80 puntos para pasar. No es una carpeta de vídeos: es un camino.',
        'Hay academia, sí. Y te digo por qué merece la pena aunque uses bots:\n\nEl bot opera por ti, pero **eres tú quien decide el rango, la moneda y cuándo parar**. Esas decisiones se toman mejor sabiendo qué miras.\n\nDesde 10 USD al mes.'
      ],
      more: [
        'Lo que hay dentro:\n\n· **Plan de gestión de riesgo** con software para aplicarlo\n· **17 clases** de cero a cien, cada una con su examen de 20 preguntas\n· **20 audiolibros** escogidos uno a uno\n· **Lógica Estructural Avanzada**: mi estrategia, en tres fases\n· Tutoriales y ejemplos sobre operaciones reales\n· **Certificado** al aprobar cada materia\n\nTres planes: 10 USD al mes, 20 el trimestre o 50 el año.'
      ],
      opciones: [
        { label: 'Ver los planes',   q: 'planes de la academia' },
        { label: '¿Qué incluye?',    q: 'que incluye la academia' },
        { label: 'Qué es Spot', q: 'que es spot' }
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
        { label: 'Los bots',      q: 'problema con los bots' },
        { label: 'Mi wallet',     q: 'problema con la wallet' },
        { label: 'El Marketplace', q: 'problema con el marketplace' },
        { label: 'El gas',        q: 'problema con el gas' },
        { label: 'La Academia',   q: 'problema con la academia' },
        { label: 'Liquidity',     q: 'problema con liquidity pools' },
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
        { label: 'Guíame',        q: 'guiame para conectar la wallet' },
        { label: 'No tengo wallet', q: 'que wallet necesito' }
      ]
    },
    {
      topic: 'problema con el gas',
      keys: ['problema con el gas', 'no tengo gas', 'me quede sin gas', 'gas insuficiente',
             'no puedo recargar gas', 'error de gas'],
      answer: [
        'El gas es el BNB que paga cada operación del bot. Sin él, el bot no puede comprar ni vender.\n\n**Para recargarlo:** en la tarjeta de Gas, escribe la cantidad y pulsa Recargar. Con **0,01 BNB** tienes para muchas operaciones.\n\n**Y algo que conviene saber:** ese BNB **sigue siendo tuyo**. Puedes retirarlo cuando quieras desde la misma tarjeta.'
      ],
      opciones: [
        { label: '¿Cuánto cargo?', q: 'cuanto gas necesito' },
        { label: '¿Dónde compro BNB?', q: 'como consigo bnb' }
      ]
    },
    {
      topic: 'problema con liquidity pools',
      keys: ['problema con liquidity pools', 'no me carga liquidity', 'liquidity no funciona',
             'no veo el mapa de liquidez', 'el mapa no carga', 'problema con el mapa'],
      answer: [
        'Vamos a resolverlo. Suele ser una de estas:\n\n**No se ve el mapa, solo la gráfica.** Cambia de temporalidad y vuelve: se recarga solo. Si sigue igual, pulsa **Reintentar** en el mensaje que aparece.\n\n**Se ve todo del mismo color.** Sube el **filtro de ruido** de la barra: deja solo las zonas fuertes y se lee mucho mejor.\n\n**No puedo entrar.** Necesitas un plan activo. Entra en Liquidity y elige uno abajo.\n\n**No sé interpretarlo.** Eso te lo explico yo encantado.'
      ],
      opciones: [
        { label: 'Enséñame a usarlo', q: 'como uso liquidity pools' },
        { label: 'Los planes',        q: 'cuanto cuesta liquidity pools' }
      ]
    },
    {
      topic: 'problema con la academia',
      keys: ['problema con la academia', 'no puedo entrar a la academia',
             'problema con el curso', 'no me deja entrar al grupo'],
      answer: [
        'Casi siempre es el usuario de Telegram. Comprueba tres cosas:\n\n**1 ·** Que tu cuenta **tenga nombre de usuario** (Ajustes → Nombre de usuario).\n**2 ·** Que sea **exactamente el mismo** que pusiste al pagar.\n**3 ·** Que tengas permitido que te añadan a grupos (Ajustes → Privacidad → Grupos → Todos).\n\nSi está todo bien y sigue sin funcionar, **escríbeme directo y te meto a mano**. Has pagado, así que es cosa mía.'
      ],
      contactCard: true
    },

    /* ══════════════ CONTACTO ══════════════ */
    {
      topic: 'bots retirados',
      boost: 1.6,
      keys: ['bot', 'bots', 'grid bot', 'gridbot', 'rejilla', 'cuadricula', 'dca', 'acumulador', 'cash out', 'cashout', 'crear bot', 'mis bots',
             'trading automatico', 'bot de trading', 'bots de trading', 'robot de trading', 'configuraciones rentables', 'suscripcion del bot', 'abrir un bot'],
      answer: [
        'Los **bots de trading** (Smart Grid, DCA, Acumulador y Cash Out) se **retiraron en diciembre de 2026** y ya no forman parte de DecFreedom. No hay trading automático en la plataforma.\n\nLo que hay hoy: **Swap**, **Launchpad**, **List Your Token**, **Terminal**, **Spot** y la sección de **Análisis** (herramientas profesionales de análisis con suscripción: 12 USD al mes o 100 USD al año, un pago abre todas). Todo no custodial: cada operación la firmas tú desde tu wallet. ¿Te cuento de alguna?'
      ],
      opciones: [{ label: '¿Qué es Análisis?', q: 'liquidity pools' }, { label: 'Swap', q: 'swap' }]
    },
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
