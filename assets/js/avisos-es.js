/* assets/js/avisos-es.js — Versión en español de los avisos legales de entrada (Swap, List Your Token, Launchpad,
   Terminal, Spot y el aviso de riesgo del lobby). Misma estructura y mismas clases que el aviso en inglés de cada
   módulo: cada aviso lo pinta su sección; aquí solo viven los textos. Clave = la misma `key` del aviso. */
export const AVISOS_ES = {
  df_swap_ack_v1: {
    titulo: 'Antes de usar el swap', ok: 'Entrar al swap', enlace: 'Transparencia total',
    firma: 'He leído y acepto los <b>Términos y Condiciones</b>. Entiendo que DecFreedom no verifica ningún token, no garantiza ningún resultado y que uso el swap bajo mi propio riesgo.',
    cuerpo: ''
      + '<p class="av-t"><span class="g">DecFreedom no garantiza el precio, la ejecución ni el resultado de ningún swap, y no responde por ninguna pérdida.</span> El swap es una interfaz no custodial sobre liquidez pública en BNB Smart Chain. Tus fondos no salen de tu wallet hasta que firmas, y cada transacción la ejecutan contratos públicos y verificables.</p>'
      + '<p class="av-t"><b>Cualquiera puede crear un token en BNB Smart Chain con cualquier nombre o logo,</b> incluidas copias falsas de tokens existentes y tokens que dicen representar proyectos que no tienen token. Un nombre, un símbolo o un logo no prueban nada. Si compras un token cualquiera puede que no puedas volver a venderlo: algunos tokens bloquean las ventas, cobran impuestos ocultos, limitan cuánto puedes transferir o permiten a su creador acuñar más o pausarlo.</p>'
      + '<ul class="av-li">'
      +   '<li><b>Tokens que importas o buscas.</b> Que un token aparezca aquí no significa que haya sido revisado, aprobado ni avalado. Solo tú eres responsable de revisar el contrato en BscScan antes de operar.</li>'
      +   '<li><b>Listados de la comunidad.</b> Los tokens marcados como Community listing los venden vendedores independientes al precio que ellos fijan, no DecFreedom. La garantía de devolución de 30 días es una regla del contrato, no una promesa sobre el valor, el proyecto ni el futuro de ese token.</li>'
      +   '<li><b>Precio y deslizamiento.</b> La cantidad que recibes es una estimación. La cantidad final depende de la liquidez y del estado de la red al ejecutarse, dentro del deslizamiento que aceptas. Las transacciones pueden fallar y el gas gastado en una transacción fallida no se devuelve.</li>'
      +   '<li><b>Tu wallet, tus llaves.</b> Nunca custodiamos tus activos y no podemos revertir, cancelar ni recuperar una transacción una vez firmada. Revisa cada firma que te muestre tu wallet.</li>'
      + '</ul>'
      + '<p class="av-t">Esto no es asesoría financiera, de inversión, legal ni fiscal. Al continuar confirmas que entiendes estos riesgos y que actúas por decisión propia.</p>'
  },
  df_listing_ack_v1: {
    titulo: 'Antes de listar un token', ok: 'Acepto, continuar', cancelar: 'Cancelar',
    firma: 'He leído y acepto los <b>Términos y Condiciones</b> de List your token. Entiendo que la tarifa no se reembolsa, que las ganancias quedan bloqueadas 30 días, que los compradores pueden devolver los tokens en ese periodo y que DecFreedom no responde por mi listado.',
    cuerpo: ''
      + '<p class="av-t"><span class="g">DecFreedom no es responsable de tu token, de sus ventas ni de su falta de ventas, y no asume ninguna responsabilidad por pérdidas derivadas de listarlo aquí.</span> List your token es una herramienta no custodial y de autoservicio que funciona sobre un contrato público (MercadoTokens). No revisamos, aprobamos, promocionamos ni avalamos ningún token, y no gestionamos los fondos de ninguna venta.</p>'
      + '<ul class="av-li">'
      +   '<li><b>Tú eres el vendedor.</b> Tú decides el nombre, el símbolo, el logo, la cantidad y el precio. Declaras que tienes derecho a vender esos tokens, que la información que introduces es cierta y que tu token no infringe los derechos de nadie. Listar un token que imita a otro proyecto, o engañar a los compradores de cualquier forma, es responsabilidad exclusivamente tuya.</li>'
      +   '<li><b>No se garantizan ventas.</b> Listar no crea demanda, no aporta liquidez y no coloca tu token en ningún exchange. Si nadie compra, no se te debe nada y la tarifa no se devuelve.</li>'
      +   '<li><b>Candado de seguridad de 30 días.</b> Lo que pagan los compradores queda bloqueado en el contrato durante 30 días desde que listas. No puedes retirar esas ganancias antes; nadie puede, ni siquiera los dueños de la plataforma. Hasta que las retires, cualquier comprador puede devolver los tokens y recuperar lo que pagó por ellos. Esta regla existe para proteger a los compradores y no se puede renunciar a ella.</li>'
      +   '<li><b>Tus tokens siguen siendo tuyos.</b> Los tokens no vendidos se pueden retirar en cualquier momento. Si tu token aplica un impuesto a las transferencias, bloquea transferencias a contratos o limita cantidades, el listado puede fallar o puedes recibir menos: eso es una propiedad de tu token, no de la plataforma.</li>'
      +   '<li><b>Retirada.</b> La plataforma puede ocultar o bloquear un listado reportado como fraudulento, que imite a otro token o que infrinja la ley, sin devolver la tarifa. Los datos en cadena no se pueden borrar.</li>'
      + '</ul>'
      + '<div class="av-cost">'
      +   '<p><span class="g">Tarifa.</span> Listar cuesta el equivalente a <b>$25 en BNB</b> al precio del oráculo cuando se ejecuta la transacción. Se cobra una sola vez, al listar, y no se reembolsa, se venda o no tu token. Tu wallet envía un pequeño margen extra que el contrato devuelve en la misma transacción.</p>'
      +   '<p><span class="g">Comisión de retiro.</span> Al retirar ganancias se aplica una <b>comisión del 5 %</b> sobre la cantidad retirada. Retirar tokens no vendidos es gratis, salvo el gas de la red.</p>'
      +   '<p>Al firmar abajo aceptas estos términos como vinculantes. Si no estás de acuerdo, no listes.</p>'
      + '</div>'
      + '<p class="av-t">Esto no es asesoría financiera, de inversión, legal ni fiscal. Todos los contratos son públicos y verificables en BscScan.</p>'
  },
  df_launchpad_ack_v1: {
    titulo: 'Antes de usar el Launchpad', ok: 'Launchpad', enlace: 'Transparencia total',
    firma: 'He leído y acepto los <b>Términos y Condiciones</b> del Launchpad. Entiendo que soy el único emisor de cualquier moneda que cree, que DecFreedom no la revisa, avala ni promociona, y que DecFreedom no responde por nada de lo que yo o cualquier otra persona haga con ella.',
    cuerpo: ''
      + '<p class="av-t"><span class="g">DecFreedom no es responsable de ninguna moneda creada aquí, de lo que su creador haga con ella, de lo que alguien pague por ella ni de ninguna pérdida derivada.</span> El Launchpad es una herramienta no custodial y de autoservicio que despliega un contrato inteligente público en BNB Smart Chain desde tu wallet, a tu nombre. DecFreedom no es parte de tu proyecto, no lo verifica, no lo avala y no lo promociona.</p>'
      + '<p class="av-t"><b>Cualquiera puede crear una moneda con cualquier nombre, símbolo o logo.</b> Una moneda creada aquí no está revisada, aprobada ni respaldada por DecFreedom. Un nombre, un logo o una página en este sitio no prueban nada sobre un proyecto, su equipo o sus intenciones. La mayoría de las monedas nuevas pierden todo su valor.</p>'
      + '<ul class="av-li">'
      +   '<li><b>Tú eres el emisor.</b> Si creas una moneda, solo tú respondes por ella: por que su nombre y logo no infrinjan a nadie, por lo que digas a los compradores, por cumplir las leyes que te apliquen y por cualquier consecuencia fiscal o legal. Emitir un token puede estar regulado donde vives.</li>'
      +   '<li><b>Sin valor, sin rendimientos.</b> Crear una moneda no le da valor y nada aquí promete ganancias, listados en exchanges ni demanda. Su precio depende solo de lo que otras personas estén dispuestas a pagar. Cualquier promesa de rendimientos garantizados hecha por un creador es del creador, no nuestra, y es una señal de alarma.</li>'
      +   '<li><b>El suelo es una reserva, no una promesa.</b> El precio suelo equivale a la reserva de BNB dentro de la moneda dividida entre su suministro. Sube con las ventas y nunca baja, pero no es una garantía del precio de mercado y no te protege de perder dinero.</li>'
      +   '<li><b>Lo bloqueado sigue bloqueado.</b> Los bloqueos de liquidez y de fundador los impone el contrato en las fechas elegidas al crear. Nadie puede desbloquearlos antes, ni el creador ni DecFreedom. Lee las fechas de bloqueo en la página pública de la moneda antes de comprar.</li>'
      +   '<li><b>Si compras una moneda creada aquí,</b> le compras a un pool público, no a DecFreedom. Verifica el contrato en BscScan. No confíes en un logo, una página o un mensaje. DecFreedom no puede reembolsar, revertir ni recuperar nada.</li>'
      +   '<li><b>Retirada.</b> DecFreedom puede ocultar de este sitio cualquier moneda reportada como fraudulenta, que imite a otro token o que infrinja la ley. Los datos en cadena no se pueden borrar.</li>'
      + '</ul>'
      + '<div class="av-cost">'
      +   '<p><span class="g">Tarifas.</span> Crear una moneda tiene una tarifa única de unos $5, cobrada en BNB al cambio del momento en la misma transacción (la cantidad exacta se muestra antes de firmar); el exceso se devuelve y además pagas el gas de la red. Cada venta a través del pool paga una <b>comisión del 0,5 %</b> sobre lo obtenido al ecosistema DecFreedom (0,20 % a cada dueño de la plataforma y 0,10 % a staking), en BNB o USDT, nunca en la propia moneda; comprar y transferir es gratis. El pool conserva una comisión de swap del 0,3 % en sus propias reservas. Si una transacción revierte, no se cobra nada salvo el gas.</p>'
      +   '<p><span class="g">No custodial.</span> Nunca custodiamos tus fondos ni tus monedas, no tenemos acceso a tus llaves y no podemos actuar en tu nombre. Revisa cada firma que te muestre tu wallet.</p>'
      + '</div>'
      + '<p class="av-t">Esto no es asesoría financiera, de inversión, legal ni fiscal. Al continuar confirmas que eres mayor de edad donde vives, que entiendes estos riesgos y que actúas por decisión propia.</p>'
  },
  df_terminal_ack_v1: {
    titulo: 'Antes de usar el Terminal', ok: 'Terminal', enlace: 'Transparencia total',
    firma: 'He leído y acepto los <b>Términos y Condiciones</b> del Terminal. Entiendo que todos los tokens que aparecen aquí los crean terceros, que cada herramienta (incluida la revisión de seguridad) es informativa y no una recomendación, que cada servicio se desbloquea y se paga por separado, y que DecFreedom no garantiza ningún resultado ni responde por ninguna pérdida.',
    cuerpo: ''
      + '<p class="av-t"><span class="g">DecFreedom no vende nada ni recomienda nada.</span> Construimos y prestamos las herramientas, las gráficas, el lector de seguridad y la ventana de swap, y nada más. No creamos, poseemos, revisamos, avalamos, promocionamos ni vendemos ningún token de los que aparecen aquí; todos los despliegan terceros anónimos con los que no tenemos relación ni control. El Terminal es una ventana no custodial y de autoservicio sobre datos públicos de la blockchain, y lo que decidas comprar o vender en él es decisión tuya únicamente.</p>'
      + '<p class="av-t"><b>Un veredicto verde no es nuestra palabra de que un token es bueno.</b> La Revisión de Seguridad es una lectura automática de datos públicos de la blockchain, nada más. Cuando dice que un token parece seguro significa que, en el momento de leerlo, no se detectaron las trampas habituales en cadena, no que hayamos validado, respaldado o bendecido el proyecto. Un contrato puede cambiar después de leerse, una fuente de datos puede equivocarse, y un token con informe limpio puede irse a cero o volverse en tu contra. <span class="g">DecFreedom no es responsable de ningún token de aquí, de quién lo creó, de lo que haga, ni de ninguna pérdida por comprarlo o venderlo.</span></p>'
      + '<p class="av-t"><b>Los tokens nuevos son el activo más arriesgado de cripto.</b> La mayoría pierde todo su valor en horas. Muchos están hechos para robar: honeypots que bloquean la venta, impuestos ocultos, liquidez que se retira, suministro que se acuña. La velocidad no los hace más seguros; hace los errores más rápidos.</p>'
      + '<ul class="av-li">'
      +   '<li><b>La revisión de seguridad es una lectura, no una garantía.</b> Lee lo que el contrato permite hoy (vender, impuestos, acuñar, pausar, propiedad, bloqueos de liquidez) a partir de datos públicos. Un contrato puede cambiarse después, un escáner puede equivocarse, y un token sin alertas puede irse a cero. "Seguro para operar" significa que no se encontró ninguna trampa, no que vayas a ganar dinero.</li>'
      +   '<li><b>Los precios se mueven en segundos.</b> La estimación que ves no es la cantidad que recibirás. El deslizamiento, los impuestos del token y otros operadores cambian el resultado. Fija tu deslizamiento a conciencia; un deslizamiento alto puede ser explotado por bots.</li>'
      +   '<li><b>Operas desde tu wallet.</b> Cada swap va de tu wallet, a través del contrato público del Terminal, a PancakeSwap y de vuelta a tu wallet en una sola transacción. DecFreedom no custodia, agrupa ni gestiona nada. No podemos reembolsar, revertir ni recuperar nada.</li>'
      +   '<li><b>Tú eres responsable.</b> De tus decisiones, de las leyes e impuestos que apliquen donde vives y de cada firma que apruebes en tu wallet. Operar tokens nuevos puede estar restringido en tu jurisdicción.</li>'
      + '</ul>'
      + '<p class="av-t"><b>Todas las herramientas son informativas y cada una se desbloquea por separado.</b> El Terminal se compone de servicios independientes, y cada uno se paga y se desbloquea individualmente: pagar uno no desbloquea los demás, y la tarifa es por el acceso a la herramienta, no por ningún resultado. Todas estas herramientas solo leen y presentan datos públicos de la blockchain. Ninguna es asesoría, recomendación ni promesa, y cualquiera puede equivocarse, retrasarse o no estar disponible.</p>'
      + '<ul class="av-li">'
      +   '<li><b>Prime Mover y Top Movers</b> ordenan monedas por su movimiento de precio público reciente, automáticamente. Una moneda que sube puede girar o desplomarse en el mismo minuto, y su aparición aquí nunca es una sugerencia de compra.</li>'
      +   '<li><b>La Revisión de Seguridad</b> (la vista rápida del lobby y el informe completo en Open Full Chart) es una lectura automática de datos públicos en un momento dado, no un veredicto, una auditoría ni una garantía. Un informe limpio puede irse a cero igual.</li>'
      +   '<li><b>Las alertas de precio</b> te avisan, mientras el Terminal está abierto, cuando un precio toca tu objetivo. Son una comodidad, no una orden: no compran ni venden por ti y pueden perderse, retrasarse o fallar.</li>'
      +   '<li><b>Posiciones</b> muestra tus tenencias y su ganancia o pérdida a partir de datos públicos en cadena. Las cifras pueden retrasarse o estar mal y son solo informativas.</li>'
      +   '<li><b>Protect</b> aplica ajustes de swap más seguros en una compra. Puede reducir algunos riesgos, pero no hace seguro un token ni garantiza ningún resultado.</li>'
      + '</ul>'
      + '<div class="av-cost">'
      +   '<p><span class="g">Cada servicio se paga por separado.</span> Algunas partes del Terminal se desbloquean con una pequeña tarifa en BNB, cobrada <b>por servicio</b> y renovada cada 30 días. La tarifa paga solo el acceso a esa herramienta durante ese periodo; no es un pago por ninguna ganancia, resultado ni desenlace, y no se reembolsa una vez concedido el periodo.</p>'
      +   '<p><span class="g">Comisiones.</span> Cada swap paga una <b>comisión del 1 %</b> en BNB al ecosistema DecFreedom (0,10 % a staking y 0,10 % a tu referidor, o 0,20 % a staking si no tienes referidor, más 0,80 % repartido entre los dos dueños de la plataforma), tomada dentro de la misma transacción por el contrato público del Terminal. PancakeSwap conserva su propia comisión de pool y tú pagas el gas de la red. Si una transacción revierte, no se cobra nada salvo el gas.</p>'
      +   '<p><span class="g">No custodial.</span> Nunca custodiamos tus fondos, no tenemos acceso a tus llaves y no podemos actuar en tu nombre. Revisa cada firma que te muestre tu wallet.</p>'
      + '</div>'
      + '<p class="av-t">Esto no es asesoría financiera, de inversión, legal ni fiscal. Al continuar confirmas que eres mayor de edad donde vives, que entiendes estos riesgos y que actúas por decisión propia.</p>'
  },
  df_spot_ack_v1: {
    titulo: 'Antes de operar en Spot', ok: 'Entrar a Spot', enlace: 'Transparencia total',
    firma: 'He leído y acepto los <b>Términos y Condiciones</b>. Entiendo que operar conlleva riesgo, que DecFreedom no garantiza ningún resultado y que opero bajo mi propio riesgo.',
    cuerpo: ''
      + '<p class="av-t"><span class="g">DecFreedom no garantiza el precio, la ejecución ni el resultado de ninguna operación, y no responde por ninguna pérdida.</span> Spot es una interfaz no custodial sobre contratos públicos en BNB Smart Chain. Tus fondos se quedan en tu wallet hasta que firmas, y cada orden la ejecutan contratos públicos y verificables.</p>'
      + '<p class="av-t"><b>Operar es arriesgado.</b> El precio de los activos digitales se mueve rápido y puede moverse en tu contra. Puedes perder parte o todo lo que comprometas en una posición. Nunca operes con dinero que no puedas permitirte perder.</p>'
      + '<ul class="av-li">'
      +   '<li><b>Solo órdenes a mercado.</b> Spot 2.0 no tiene órdenes límite, ni take profit, ni stop loss, ni keeper automático. Tú abres y tú cierras, y solo tú puedes cerrar tu posición. El contrato enruta por PancakeSwap V2 y V3 y elige la ruta con mejor salida.</li>'
      +   '<li><b>Órdenes a mercado y deslizamiento.</b> La cantidad que recibes es una estimación; la final depende de la liquidez al ejecutarse, dentro del deslizamiento que aceptas. Las transacciones pueden fallar y el gas de una transacción fallida no se devuelve.</li>'
      +   '<li><b>Tu wallet, tus llaves.</b> Nunca custodiamos tus activos y no podemos revertir, cancelar ni recuperar una transacción una vez firmada. Revisa cada firma que te muestre tu wallet.</li>'
      +   '<li><b>Datos de mercado.</b> Las gráficas y los precios se muestran solo a título informativo, tomados de un espejo público de datos de mercado, y pueden diferir del precio al que tu orden se ejecute realmente en cadena.</li>'
      + '</ul>'
      + '<div class="av-cost">'
      +   '<p><span class="g">Comisión.</span> Spot 2.0 <b>no cobra comisión</b>: nada por abrir, nada por cerrar y ninguna parte de la ganancia. Está escrito en el contrato, no en una política. El gas de la red siempre lo pagas tú a la blockchain, nunca a DecFreedom.</p>'
      +   '<p><span class="g">Contrato antiguo de Spot.</span> El proxy anterior de Spot (0xfC3c…73c11) se retiró el 23 de diciembre de 2026. Si alguna vez aprobaste tokens hacia él, revoca esa aprobación desde Shield o desde el comprobador de aprobaciones de BscScan. El contrato actual es 0x18f8…CfC6, listado en Transparencia.</p>'
      + '</div>'
      + '<p class="av-t">Esto no es asesoría financiera, de inversión, legal ni fiscal. Al continuar confirmas que entiendes estos riesgos y que actúas por decisión propia.</p>'
  },
  lobby: {
    titulo: 'Aviso de riesgo', ok: 'Entendido', enlace: 'Transparencia',
    p1: 'Esta es una plataforma descentralizada y nunca custodiamos ni movemos tus fondos: solo tú controlas tu wallet y tus llaves.',
    p2: 'Nada de lo que ofrecemos garantiza un rendimiento fijo, una ganancia ni la seguridad de tu capital, a corto ni a largo plazo. Cripto es un mercado volátil y variable y puedes perder parte o todo lo que pongas, así que usa solo dinero que puedas permitirte perder. Nuestras herramientas solo muestran información y ejecutan la operación exacta que firmas: no predicen el mercado ni aseguran ningún resultado, y los resultados pasados o simulados nunca garantizan los futuros.',
    p3: 'Esto no es asesoría financiera, de inversión, legal ni fiscal. Eres responsable de tus propias decisiones y de cómo usas estas herramientas, y no respondemos por tus pérdidas ni por ningún mal uso. Todos los contratos que operamos son públicos y verificables en BscScan.'
  }
  ,
  /* Ventanas informativas largas (no son avisos legales, pero tambien van en ES) */
  terminal_como: {
    titulo: 'Cómo funciona el Terminal', ok: 'Entendido',
    cuerpo: ''
      + '<p class="av-t">El Terminal es una mesa de trading no custodial para tokens recién nacidos en BNB Chain. Captura una moneda en el segundo en que su par sale a cotizar, le hace una radiografía al contrato antes de que arriesgues un centavo, y te deja graficarla, poner alertas y operarla desde tu propia wallet, sin salir de la página ni entregar tus llaves. <b>¿Nuevo en esto?</b> Un token nuevo es una moneda que acaba de crearse y apenas empieza a operarse. Sus primeros minutos tienen el mayor potencial y el mayor riesgo; el Terminal está hecho para que leas ese riesgo antes de actuar.</p>'
      + '<ul class="av-li">'
      +   '<li><b>Prime Mover y Top Movers.</b> La moneda que más sube en BNB Chain en este preciso momento arriba del todo, y justo debajo las que más suben en las últimas 24 horas, ambas en vivo. Ves el impulso mientras se forma, en vez de leerlo cuando ya pasó.</li>'
      +   '<li><b>New Pairs, el flujo en vivo.</b> Cada par nuevo de PancakeSwap contra BNB o USDT, cada moneda nacida en el Launchpad de DecFreedom y cualquier contrato que pegues, leídos directamente de la cadena en segundos. Aquí viven las oportunidades del primer minuto, y también sus riesgos.</li>'
      +   '<li><b>Filtros.</b> Acota ese flujo a tus propias reglas, por liquidez, compradores, volumen o edad, para ver solo los lanzamientos que encajan con tu estrategia y saltarte el ruido.</li>'
      +   '<li><b>Toca una moneda y abre el Full Chart.</b> La tarjeta lateral enseña un ejemplo en vivo de cómo se ve aquí una posición abierta. Tócala, o toca cualquier moneda del flujo, para abrirla en Open Full Chart: una gráfica de velas profesional con varias temporalidades, una regla que arrastras para medir el movimiento exacto entre dos puntos, el informe de seguridad completo a un lado y tu panel de operación al otro, todo en una pantalla.</li>'
      +   '<li><b>Revisión de Seguridad.</b> Un toque lee el contrato en vivo y lo sigue releyendo: si de verdad puedes vender, el impuesto real de compra y venta, si el dueño puede acuñar, pausar o cambiar las reglas, cuán concentrado está el suministro y si la liquidez está bloqueada o quemada. Cruza varias fuentes independientes en cadena a la vez y puntúa la wallet del creador contra un historial de estafas pasadas. El veredicto es un semáforo claro, verde, precaución o no comprar, con un informe completo que puedes descargar. Un explorador de bloques no te dirá que una moneda no se puede vender, que el impuesto es del 40 % o que quien la desplegó está ligado a diez rug pulls anteriores. Esto sí.</li>'
      +   '<li><b>Alertas de precio, incluido Tron.</b> Fija un precio objetivo, o un movimiento porcentual, y recibes una notificación en el instante en que el precio lo toca mientras el Terminal esté abierto, nunca antes. Puedes poner alertas también en monedas de Tron, no solo de BNB Chain, y todas las alertas que creas quedan listadas juntas para que ninguna se pierda. Clic derecho en la gráfica para poner una en el nivel exacto bajo el cursor.</li>'
      +   '<li><b>Posiciones e Historial.</b> Cada compra que haces aquí se convierte en una posición con su ganancia o pérdida en vivo según se mueve el precio, y salta directo a su gráfica para que pongas una alerta de tomar ganancia o cortar la pérdida. Tus swaps y órdenes quedan registrados en Historial, para que revises qué hiciste, cuándo y a qué precio.</li>'
      + '</ul>'
      + '<div class="av-cost">'
      +   '<p><span class="g">Tu wallet, siempre.</span> Cada operación va de tu wallet, a través de un contrato inteligente público, a PancakeSwap y de vuelta a ti en una sola transacción. Nada se agrupa, custodia ni gestiona por ti, y cada firma la apruebas tú.</p>'
      +   '<p><span class="g">Mirar es gratis; cada herramienta se desbloquea por separado.</span> El flujo en vivo y las gráficas están abiertos a todos. Los servicios de fondo se desbloquean uno a uno, cada uno por su pequeña tarifa en BNB: la Revisión de Seguridad rápida del lobby es una vista previa ligera, cerca del 10 % de la completa, y cuesta menos ($1); la Revisión de Seguridad completa dentro de Open Full Chart, Prime Mover, Top Movers, Recent Activity y Protect cuestan $2,50 cada una. Pagas solo lo que quieres usar. Pagar una no desbloquea las demás, cada una dura 30 días y luego vuelve a bloquearse, y lo que pagas se desbloquea al instante, sin recargar la página.</p>'
      + '</div>'
      + '<p class="av-t"><b>Sin promesas.</b> El Terminal te ayuda a encontrar movimientos temprano y a actuar sobre ellos, y hay gente que gana dinero real aquí, pero no garantizamos nada. No hay seguridad de que una moneda vaya a moverse, y un token nuevo puede perder todo su valor en minutos. Compra solo con dinero que estés totalmente dispuesto a perder. Te damos la información y las herramientas para actuar rápido; el riesgo de mercado, y la decisión, son completamente tuyos.</p>'
  },
  analysis_como: {
    h: 'La mesa de Analysis',
    p1: 'Una sección hecha para traders serios: análisis rápido y de nivel profesional con <b>{N} herramientas</b> hoy, y más en camino. Lo importante: <b>un solo pago desbloquea toda la mesa</b>. Paga cualquier herramienta y todas las demás se abren para ti automáticamente, durante el mismo periodo que pagaste, sin coste extra. Nunca pagas dos veces por la misma ventana de tiempo.',
    p2: 'Opera desde cualquier gráfica. Abre un largo o un corto a mercado de un toque, y la mesa lee lo que tienes y te muestra tu poder de compra ya convertido, en vivo, a la moneda en pantalla. Tu ganancia abierta se ve en la gráfica, y puedes arrastrar un take profit y un stop loss directamente sobre ella, con una alerta en cuanto el precio los alcance, para cerrar siempre en tus propios términos.',
    p3: 'Una aclaración sobre qué es esto. Estas herramientas son para analizar y aprender. <b>No son asesoría financiera</b> y no prometemos ninguna ganancia ni resultado. Operar conlleva riesgo real, cada decisión es solo tuya y eres la única persona responsable de lo que decidas hacer con tu dinero.',
    p4: 'Somos un equipo y lo leemos todo. Si algo se ve mal, si tienes una duda o quieres sugerir una mejora, escríbenos en nuestra <b>comunidad de Telegram</b>: ahí estamos más activos y ahí respondemos más rápido. También puedes escribirnos a <a href="mailto:support@decfreedom.com">support@decfreedom.com</a> o <a href="mailto:supportdecfreedom@gmail.com">supportdecfreedom@gmail.com</a>, aunque el correo nos lleva más tiempo. Solo dinos qué herramienta y qué pasó.',
    btn: 'Abrir nuestra comunidad de Telegram'
  },
  launchpad_info: {
    t: 'Resumen técnico',
    s: 'Qué despliega la fábrica, cómo funciona cada mecanismo y qué no puede cambiar nadie después. Si algo de esto no es cierto del contrato desplegado, es un error y es público.',
    secs: [
      ['Datos del contrato', [
        '<b>BEP-20 estándar</b> (ABI ERC-20), 18 decimales, suministro total fijo acuñado una sola vez al crear. Sin <code>mint</code>, sin cambios de suministro, nunca.',
        '<b>Token inmutable.</b> Sin proxy, sin ruta de actualización, sin <code>pause</code>, sin lista negra, sin bloqueo de transferencias. Las únicas acciones privilegiadas pertenecen a los mecanismos de abajo y están acotadas por los parámetros que fijas al crear.',
        '<b>Código verificado.</b> Cada token lo despliega la fábrica pública desde el mismo código, así que BscScan muestra el código completo desde el momento en que existe.',
        '<b>Comisión del ecosistema: 0,5 % de lo que recibe un vendedor, fija en el pool y pagada en el activo de cotización del pool (BNB o USDT), nunca en tu token.</b> La tasa no puede cambiar. Se reparte 0,20 % a cada uno de los dos dueños de la plataforma y 0,10 % al staking de DecFreedom; las wallets de destino se leen del contrato público del Launchpad, así que una rotación de wallet nunca toca tu token. Las compras y las transferencias entre wallets no pagan nada.',
        '<b>Eres dueño del 100 % de tu suministro.</b> Todo el suministro se acuña para ti, el creador: la parte que te quedas y la parte que se te va liberando con el tiempo. DecFreedom no tiene ninguna participación en tu moneda, ni ahora ni nunca, lo que te deja el control total de lo que hagas con ella.'
      ]],
      ['Mecanismos', [
        '<b>Precio suelo (respaldado por reserva).</b> En cada venta, la parte que elegiste (1 a 5 %) se convierte a BNB y se guarda dentro del token. <code>suelo = reserva / suministroCirculante</code>. Cualquier tenedor puede llamar a <code>redeem(cantidad)</code>: los tokens se queman y el tenedor recibe <code>cantidad × suelo</code> de la reserva. La reserva solo crece; el suelo no puede bajar. Es un límite inferior duro, no un precio de mercado.',
        '<b>Bloqueo de liquidez (en la fábrica).</b> El pool vive dentro del contrato público del Launchpad: producto constante, BNB o USDT como cotización. No hay tokens LP que tener ni que tirar; las reservas quedan bloqueadas hasta la fecha que elegiste (6, 12, 24 meses o para siempre). El retiro solo es posible después de la fecha, solo por el creador, y nadie puede acortar la fecha.',
        '<b>Liberación del fundador (lineal).</b> Tu parte (0 a 20 % del suministro) queda en el token bajo un calendario lineal de 3 a 24 meses. <code>reclamable = parte × transcurrido / duración − reclamado</code>. Sin cliff, sin liberación anticipada y sin anulación por administrador.',
        '<b>Guardia de lanzamiento (caduca sola).</b> La impone el pool durante las primeras 24 horas tras abrir: ninguna wallet puede comprar más del 1 % del suministro al pool, y comprar y vender en el mismo bloque se rechaza. Después, las comprobaciones se saltan por marca de tiempo del bloque. Tu token en sí nunca restringe transferencias.'
      ]],
      ['Lo que tú controlas', [
        'Nombre, ticker, suministro, logo y todos los parámetros de los mecanismos, una vez, al crear.',
        'Liquidez inicial en BNB o USDT, y el plazo de bloqueo.',
        'Quemar monedas de tu propia wallet; reclamar las monedas liberadas; retirar la LP tras la fecha de bloqueo.',
        'Tu página pública: logo, fotos y enlaces. La página en sí (precio, gráfica, operaciones, reserva, bloqueos) se lee de la cadena y no se puede editar.'
      ]],
      ['Lo que nadie controla', [
        'Suministro, tasa de comisión, parte del suelo, fechas de bloqueo y calendario de liberación tras el despliegue.',
        'La reserva: solo puede salir del contrato mediante <code>redeem</code>, pagada al tenedor que quema.',
        'Transferencias: ninguna dirección puede ser congelada, gravada de forma distinta ni bloqueada.'
      ]],
      ['Distribución', [
        'Listada en el Swap de DecFreedom por nombre, ticker o contrato desde el primer bloque.',
        'Página pública de la moneda con velas en cadena construidas a partir de los swaps del par, cinta de operaciones y estado de reserva, bloqueo y liberación.',
        'Widget de swap incrustable (un <code>iframe</code>) con tu par por defecto y la marca de DecFreedom. Todo el volumen pasa por el mismo pool público, así que cada venta alimenta tu suelo.'
      ]]
    ],
    nota: '<b>Coste.</b> Crear una moneda tiene una tarifa única de unos $5, cobrada en BNB al cambio del momento (la cantidad exacta se muestra antes de firmar) y con el exceso devuelto, más el gas de la red. Cuando alguien vende a través del pool, el 0,5 % de lo obtenido va al ecosistema (0,40 % plataforma, 0,10 % staking), pagado en BNB o USDT, y el pool conserva una comisión de swap del 0,3 % en sus propias reservas, que pertenecen a tu liquidez bloqueada. Compras y transferencias son gratis. Nada más: sin suscripción, sin tarifa de listado. Crear una moneda no le da valor; su precio es el que fije un pool público.',
    ok: 'Crear'
  }

};
