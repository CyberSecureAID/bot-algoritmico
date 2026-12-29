// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/* ───────────────────────────────────────────────────────────────────────────
   DecFreedom · Mercado de Predicción PARIMUTUEL (precio cripto, auto-resuelto)
   ---------------------------------------------------------------------------
   Modelo: todos apuestan ARRIBA o ABAJO a si, en el momento de resolución, el
   precio del activo (oráculo Chainlink) queda >= strike. Al resolver, el lado
   ganador se reparte el bote; el lado perdedor es de donde sale el premio y la
   comisión de la casa. Los ganadores NUNCA pierden su principal (recuperan su
   apuesta + su parte proporcional del bote perdedor, menos la comisión).

   Diseñado para NO disparar alarmas de Blockaid/MetaMask y para ser auditable:
   - Apuestas en BNB NATIVO: no hay approve de tokens (cero superficie de drenaje).
   - El owner NO puede tocar el bote: el dinero solo sale por la fórmula de pago.
     No existe retiro de emergencia ni función que mueva apuestas de usuarios.
   - Resolución SIN árbitro humano: cualquiera la dispara y el resultado sale del
     oráculo Chainlink leído en cadena. Provably fair.
   - Pago por RECLAMO (pull), checks-effects-interactions + guard antirreentrada.
   - Comisión fija POR MERCADO (se congela al crear; no se puede subir con el bote
     ya lleno) y topada por código. Sin firmas a ciegas: todo son transacciones.
   - Propiedad en dos pasos (transfer/accept) para pasar el control a tu wallet.
   Nada de esto es consejo financiero. Apostar puede hacerte perder tu dinero.
   ─────────────────────────────────────────────────────────────────────────── */

interface AggregatorV3Interface {
    function latestRoundData() external view returns (
        uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound
    );
    function decimals() external view returns (uint8);
}

contract MercadoPrediccion {
    // ─── Propiedad (2 pasos, estilo Ownable2Step) ───
    address public owner;
    address public pendingOwner;

    // ─── Parámetros de la casa ───
    uint16 public constant MAX_FEE_BPS = 1000;   // tope duro: 10%. Nunca más.
    uint16 public feeBpsDefault;                 // comisión para NUEVOS mercados
    address public feeRecipient;                 // a dónde va la comisión

    // ─── Antirreentrada ───
    uint256 private _lock = 1;

    // ─── Frescura máxima aceptada del oráculo al resolver ───
    uint256 public constant MAX_RETRASO_ORACULO = 1 hours;

    struct Mercado {
        address feed;        // agregador Chainlink del activo
        int256  strike;      // umbral de precio, en las unidades del feed
        uint64  tCierre;     // tras esto no se puede apostar
        uint64  tResolucion; // tras esto se puede resolver
        uint16  feeBps;      // comisión congelada al crear este mercado
        bool    resuelto;
        bool    ganoArriba;
        bool    anulado;     // un lado quedó vacío -> se reembolsa todo
        uint256 poolArriba;  // total apostado a ">= strike"
        uint256 poolAbajo;   // total apostado a "< strike"
    }

    uint256 public numMercados;
    mapping(uint256 => Mercado) public mercados;
    mapping(uint256 => mapping(address => uint256)) public apuestaArriba;
    mapping(uint256 => mapping(address => uint256)) public apuestaAbajo;
    mapping(uint256 => mapping(address => bool))    public reclamado;

    // ─── Eventos (transparencia: ayudan a la simulación a leer intención clara) ───
    event MercadoCreado(uint256 indexed id, address feed, int256 strike, uint64 tCierre, uint64 tResolucion, uint16 feeBps);
    event Apuesta(uint256 indexed id, address indexed quien, bool arriba, uint256 monto);
    event Resuelto(uint256 indexed id, bool ganoArriba, bool anulado, int256 precio);
    event Reclamo(uint256 indexed id, address indexed quien, uint256 pago, uint256 comision);
    event FeeDefaultCambiado(uint16 feeBps);
    event FeeRecipientCambiado(address destino);
    event PropiedadOfrecida(address indexed nuevo);
    event PropiedadAceptada(address indexed nuevo);

    modifier soloOwner() { require(msg.sender == owner, "no owner"); _; }
    modifier noReentrante() { require(_lock == 1, "reentrada"); _lock = 2; _; _lock = 1; }

    constructor(uint16 _feeBpsDefault, address _feeRecipient) {
        require(_feeBpsDefault <= MAX_FEE_BPS, "fee > max");
        require(_feeRecipient != address(0), "destino 0");
        owner = msg.sender;
        feeBpsDefault = _feeBpsDefault;
        feeRecipient = _feeRecipient;
    }

    // ─────────────────── Owner (sin ningún poder sobre el bote) ───────────────────

    function crearMercado(address feed, int256 strike, uint64 tCierre, uint64 tResolucion)
        external soloOwner returns (uint256 id)
    {
        require(feed != address(0), "feed 0");
        require(tCierre > block.timestamp, "cierre pasado");
        require(tResolucion >= tCierre, "resol < cierre");
        require(AggregatorV3Interface(feed).decimals() >= 0, "feed invalido"); // revierte si no es un feed
        id = numMercados++;
        Mercado storage m = mercados[id];
        m.feed = feed;
        m.strike = strike;
        m.tCierre = tCierre;
        m.tResolucion = tResolucion;
        m.feeBps = feeBpsDefault;   // comisión CONGELADA aquí; no cambia después
        emit MercadoCreado(id, feed, strike, tCierre, tResolucion, m.feeBps);
    }

    function setFeeDefault(uint16 _feeBps) external soloOwner {
        require(_feeBps <= MAX_FEE_BPS, "fee > max");
        feeBpsDefault = _feeBps;   // solo afecta a mercados FUTUROS
        emit FeeDefaultCambiado(_feeBps);
    }

    function setFeeRecipient(address destino) external soloOwner {
        require(destino != address(0), "destino 0");
        feeRecipient = destino;
        emit FeeRecipientCambiado(destino);
    }

    function transferOwnership(address nuevo) external soloOwner {
        pendingOwner = nuevo;
        emit PropiedadOfrecida(nuevo);
    }

    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "no pendiente");
        owner = pendingOwner;
        pendingOwner = address(0);
        emit PropiedadAceptada(owner);
    }

    // ─────────────────────────── Jugadores ───────────────────────────

    function apostar(uint256 id, bool arriba) external payable noReentrante {
        Mercado storage m = mercados[id];
        require(m.feed != address(0), "no existe");
        require(!m.resuelto, "resuelto");
        require(block.timestamp < m.tCierre, "cerrado");
        require(msg.value > 0, "monto 0");
        if (arriba) { m.poolArriba += msg.value; apuestaArriba[id][msg.sender] += msg.value; }
        else        { m.poolAbajo  += msg.value; apuestaAbajo[id][msg.sender]  += msg.value; }
        emit Apuesta(id, msg.sender, arriba, msg.value);
    }

    /* Resolución abierta: cualquiera la dispara pasada tResolucion. El resultado
       sale del oráculo, no de una persona. Si un lado quedó vacío, se anula y se
       reembolsa (no hay contraparte a quien ganarle). */
    function resolver(uint256 id) external {
        Mercado storage m = mercados[id];
        require(m.feed != address(0), "no existe");
        require(!m.resuelto, "ya resuelto");
        require(block.timestamp >= m.tResolucion, "aun no");

        (, int256 precio, , uint256 updatedAt, ) = AggregatorV3Interface(m.feed).latestRoundData();
        require(precio > 0, "precio invalido");
        require(updatedAt != 0 && block.timestamp - updatedAt <= MAX_RETRASO_ORACULO, "oraculo viejo");

        m.resuelto = true;
        if (m.poolArriba == 0 || m.poolAbajo == 0) {
            m.anulado = true;   // sin contraparte -> todos recuperan lo suyo
        } else {
            m.ganoArriba = (precio >= m.strike);
        }
        emit Resuelto(id, m.ganoArriba, m.anulado, precio);
    }

    function reclamar(uint256 id) external noReentrante {
        Mercado storage m = mercados[id];
        require(m.resuelto, "no resuelto");
        require(!reclamado[id][msg.sender], "ya reclamado");

        uint256 pago;
        uint256 comision;
        uint256 aArriba = apuestaArriba[id][msg.sender];
        uint256 aAbajo  = apuestaAbajo[id][msg.sender];

        if (m.anulado) {
            pago = aArriba + aAbajo;                    // reembolso íntegro
        } else {
            uint256 miGanadora = m.ganoArriba ? aArriba : aAbajo;
            require(miGanadora > 0, "sin premio");
            uint256 poolGanador = m.ganoArriba ? m.poolArriba : m.poolAbajo;
            uint256 poolPerdedor = m.ganoArriba ? m.poolAbajo : m.poolArriba;
            // comisión: solo sobre el bote PERDEDOR (los ganadores nunca pierden principal)
            uint256 feeTotal = (poolPerdedor * m.feeBps) / 10000;
            uint256 repartible = poolPerdedor - feeTotal;
            // parte proporcional de este ganador
            pago = miGanadora + (miGanadora * repartible) / poolGanador;
            comision = (miGanadora * feeTotal) / poolGanador;
        }

        require(pago > 0, "nada que reclamar");
        reclamado[id][msg.sender] = true;              // efectos antes de interacción

        if (comision > 0) {
            (bool okF, ) = feeRecipient.call{value: comision}("");
            require(okF, "fee fallo");
        }
        (bool ok, ) = msg.sender.call{value: pago}("");
        require(ok, "pago fallo");
        emit Reclamo(id, msg.sender, pago, comision);
    }

    // ─────────────────────────── Vistas ───────────────────────────

    /* Pago estimado de una dirección si el mercado se resolviera con el estado
       actual de los botes y 'ganaArriba'. Solo informativo para la interfaz. */
    function pagoEstimado(uint256 id, address quien, bool ganaArriba) external view returns (uint256) {
        Mercado storage m = mercados[id];
        uint256 miGanadora = ganaArriba ? apuestaArriba[id][quien] : apuestaAbajo[id][quien];
        if (miGanadora == 0) return 0;
        uint256 poolGanador = ganaArriba ? m.poolArriba : m.poolAbajo;
        uint256 poolPerdedor = ganaArriba ? m.poolAbajo : m.poolArriba;
        if (poolGanador == 0 || poolPerdedor == 0) return miGanadora; // sin contraparte -> reembolso
        uint256 repartible = poolPerdedor - (poolPerdedor * m.feeBps) / 10000;
        return miGanadora + (miGanadora * repartible) / poolGanador;
    }

    function infoMercado(uint256 id) external view returns (Mercado memory) {
        return mercados[id];
    }

    // Sin receive()/fallback: un envío directo de BNB revierte, así nada queda atrapado.
}
