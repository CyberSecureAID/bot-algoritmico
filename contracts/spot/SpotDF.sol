// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/* ─────────────────────────────────────────────────────────────────────────────
   SpotDF.sol · VERSION 2.0 (upgrade UUPS) — El contrato que opera la seccion Spot de
   DecFreedom y tambien la seccion de Analisis. Red: BNB Smart Chain.

   ░░ QUE CAMBIA EN 2.0 (y que NO) ░░
   · NO cambia nada de lo que ya funciona: TODAS las funciones de la 1.x siguen aqui con la
     misma firma y el mismo comportamiento (abrirLong, abrirShort, cerrar, crearLimite,
     ejecutarLimite, cancelarLimite, abandonar, setFloor, owners, keeper, comision, pausa...).
     El front y el keeper actuales siguen funcionando sin tocar nada.
   · NUEVO: el contrato puede operar por PancakeSwap V2 **o** V3 y, en cada swap, ELIGE
     donde hay mas liquidez (la ruta que devuelve MAS salida = MENOR impacto en el precio).
     La eleccion se hace ON CHAIN en la misma transaccion: cotiza V2 (getAmountsOut) y V3
     (QuoterV2) con las rutas candidatas que recibe y ejecuta la mejor. El minimo de salida
     (minOut / piso) lo sigue exigiendo el contrato: elegir mal nunca puede dar un peor llenado
     que el que el usuario acepto.
   · NUEVO: funciones *2 (abrirLong2, abrirShort2, cerrar2, ejecutarLimite2) que reciben
     `Rutas` = { v2: address[] , v3: bytes[] } en lugar de solo la ruta V2. `v2` puede ir
     vacia (solo V3) y `v3` puede ir vacia (solo V2). Como mucho 2 rutas V3 candidatas.
   · NUEVO: `cotizarMejor(...)` para que el front/keeper pregunten (por eth_call) cuanto
     sale y por donde, y `impacto(...)` que devuelve el desplazamiento de precio en bps de
     una compra concreta. Con eso la interfaz AVISA al usuario antes de operar: "esta moneda
     tiene poca liquidez, el desplazamiento sera del X %".
   · V3 viene ENCENDIDO al hacer el upgrade con calldata vacia: si el owner no fija
     direcciones, se usan las OFICIALES de PancakeSwap V3 en BSC (constantes abajo, tomadas
     del repo pancakeswap/pancake-v3-contracts, deployments/bscMainnet.json). El owner puede
     cambiarlas o apagar V3 con setV3 (vuelve al comportamiento 1.x).

   ░░ STORAGE ░░ append only: lo nuevo (routerV3, quoterV3, v3Apagado) consume 2 slots del
   __gap (35 -> 33). Ningun slot anterior se mueve. Verificado con el storageLayout del
   compilador contra LAS DOS versiones que pueden estar desplegadas en el proxy:
     · SpotDF_v1_desplegado.sol (con ordenes limite, __gap[35]) y
     · SpotDF_v0_plano_sin_limites.sol (la "SpotDF-plano.sol" de Remix: Fase B comision, sin
       ordenes limite, __gap[38]). Si el proxy corre esa, ordenesLim/ordenesLimDe/
       ordenesLimAbiertas simplemente nacen vacios en los slots 126-128: es el mismo paso
       append-only que ya daba la v1. Las tres versiones terminan en el slot 163.
   El upgrade se probo en EVM local desde ambas (contracts/spot/pruebas): TODO OK.

   ░░ NO CUSTODIAL (por pre-aprobacion / allowance) ░░ (sin cambios)
   Los fondos del usuario SIEMPRE viven en SU wallet. El contrato NUNCA guarda capital entre
   operaciones: en cada abrir o cerrar, el dinero entra de la wallet y sale a la wallet en la
   MISMA transaccion. El keeper SOLO puede cerrar respetando el piso (floorOut) del usuario.

     · LONG X: el capital se convierte a USDT y con el USDT se compra X; X va a la wallet del
       usuario. Al cerrar, el contrato tira X de la wallet, lo vende por USDT: la ganancia es en
       USDT. Si gana, 1% de la ganancia.
     · SHORT X: el capital se convierte a USDT y el USDT va a la wallet del usuario como
       colateral; se guarda cuanta X compraria ese USDT hoy (la referencia). Al cerrar, el
       contrato tira el USDT de la wallet y compra X: si bajo, compra MAS X que la referencia
       y esa diferencia es la ganancia (en la moneda). Si gana, 1% de esa X.

   Comision: 1% (tope fijo FEE_MAX_BPS), SOLO al cerrar en POSITIVO; se convierte a BNB por
   V2 y se reparte 10% Staking, 45% owner1, 45% owner2. Si la conversion de la comision no
   es posible, NO se cobra (el usuario nunca pierde por eso). Abrir una posicion es gratis
   (salvo la pizca fija de gas para la wallet keeper, Fase B).

   Anti-gap: todo swap exige minOut y deadline que fija quien llama. Nunca deja aprobaciones
   abiertas hacia los routers: aprueba lo justo de cada swap y lo deja en cero.

   Config de compilacion (CLAUDE.md): solc 0.8.24, optimizer runs=1, evmVersion shanghai,
   bytecodeHash none, OpenZeppelin 4.9.6. Upgrade en Remix: desplegar esta implementacion
   (Deploy with Proxy DESMARCADO, sin inicializar) y en el proxy -> Write as Proxy ->
   upgradeToAndCall(nuevaImpl, 0x).

   AVISO: maneja ordenes de pago de usuarios por allowance. Exige auditoria profesional
   independiente y pruebas en testnet de BSC antes de mainnet con dinero real.
   ───────────────────────────────────────────────────────────────────────────── */

interface IRouterV2 {
    function WETH() external pure returns (address);
    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts);
    function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external payable;
    function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external;
    function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external;
}
/* PancakeSwap V3 (periferia oficial): SwapRouter.exactInput y QuoterV2.quoteExactInput.
   path V3 = token(20 bytes) | fee(3 bytes) | token(20 bytes) [ | fee | token ... ] */
interface IRouterV3 {
    struct ExactInputParams { bytes path; address recipient; uint256 deadline; uint256 amountIn; uint256 amountOutMinimum; }
    function exactInput(ExactInputParams calldata params) external payable returns (uint256 amountOut);
}
interface IQuoterV3 {
    function quoteExactInput(bytes memory path, uint256 amountIn) external returns (uint256 amountOut, uint160[] memory sqrtPriceX96AfterList, uint32[] memory initializedTicksCrossedList, uint256 gasEstimate);
}
interface IWBNB { function deposit() external payable; }
interface IContabilidadS { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }
interface IOraculoS { function precioUSD(address token) external view returns (uint256); } // precioUSD(address(0)) = USD por 1 BNB (18 dec)

contract SpotDF is Initializable, UUPSUpgradeable {
    using SafeERC20 for IERC20;

    /* ─────────── Roles e interconexion (molde de TerminalSwap) ─────────── */
    mapping(address => bool) public esOwner;
    address[] private ownersList;
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esKeeper;   // puede disparar cierres (TP/SL), respetando el piso del usuario
    address public staking;
    address public contabilidad;
    address public oraculo;
    address public router;                        // PancakeSwap V2 Router
    address public wbnb;                          // leido del router al inicializar
    address public usdt;                          // base de cuenta de las posiciones

    /* ─────────── Comision ─────────── */
    uint256 public constant BPS = 10000;
    uint256 public constant FEE_MAX_BPS = 100;    // 1%: tope fijo en el codigo
    uint256 public feeBps;                         // comision SOBRE LA GANANCIA al cerrar en positivo
    uint256 public stakingBps;                     // parte de la comision al staking (1000 = 10%)
    bytes32 public constant CLAVE_CONT = keccak256("spot");

    mapping(address => uint256) public saldoRetirable; // pull: BNB que un destino no pudo recibir
    bool public pausado;
    bool private _entrada;

    /* ─────────── Posiciones (solo registro; los fondos viven en la wallet del usuario) ─────────── */
    struct Pos {
        address user;      // dueño (en su wallet estan los fondos)
        address coin;      // moneda operada (la de la grafica)
        bool    esShort;   // false = long, true = short
        uint256 qty;       // long: cantidad de coin del usuario comprometida (en su wallet)
        uint256 costo;     // long: USDT invertido (base de coste). short: USDT colateral (en su wallet)
        uint256 refQty;    // short: cantidad de coin de referencia (lo que el USDT compraba al abrir)
        uint256 floorOut;  // minimo de salida que el usuario acepta en un cierre por keeper
        uint40  t;         // apertura
        bool    abierta;
    }
    Pos[] public posiciones;                       // id = indice
    mapping(address => uint256[]) public posDe;    // wallet => ids
    uint256 public abiertasTotal;

    /* Parametros para abrir (1.x, solo V2). Se mantiene tal cual. */
    struct Abrir {
        address coin; address input; uint256 pagar;
        address[] rutaAUsdt; uint256 minUsdt;
        address[] rutaCoin; uint256 minCoin;
        uint256 floorOut; uint256 deadline;
    }

    /* ─────────── Estadisticas ─────────── */
    uint256 public comisionBNB;    // comision total convertida a BNB
    uint256 public cierresGanadores;
    uint256 public operaciones;

    /* ─────────── Fase B · Comision de gas autosustentable ─────────── */
    address public walletKeeper;   // destino de la comision de gas (la wallet que firma los cierres)
    uint256 public feeAperturaWei; // comision fija en BNB por apertura (ej. 0.001 BNB = 1e15)

    /* ─────────── Fase B · Ordenes limite on-chain (NO custodial) ─────────── */
    struct OrdenLim {
        address user;
        address coin;
        address input;      // == usdt
        uint256 pagar;      // USDT a usar como capital
        bool    esShort;
        uint256 minSalida;  // piso del usuario: long = min coin a recibir; short = min refQty
        uint256 floorOut;   // piso de cierre por keeper de la posicion resultante
        uint40  expira;     // vencimiento de la orden
        bool    activa;
    }
    OrdenLim[] public ordenesLim;
    mapping(address => uint256[]) public ordenesLimDe;
    uint256 public ordenesLimAbiertas;

    /* ─────────── 2.0 · PancakeSwap V3 (nuevas; consumen __gap, nada se mueve) ─────────── */
    address public routerV3;       // SwapRouter V3 (0 = usar V3_ROUTER_BSC)
    address public quoterV3;       // QuoterV2 V3   (0 = usar V3_QUOTER_BSC)
    bool    public v3Apagado;      // false por defecto = V3 ENCENDIDO desde el upgrade
    // Oficiales de PancakeSwap V3 en BNB Smart Chain (pancake-v3-contracts/projects/v3-periphery/deployments/bscMainnet.json)
    address public constant V3_ROUTER_BSC = 0x1b81D678ffb9C0263b24A97847620C99d213eB14;
    address public constant V3_QUOTER_BSC = 0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997;
    uint8 internal constant VENUE_NINGUNO = 0; uint8 internal constant VENUE_V2 = 2; uint8 internal constant VENUE_V3 = 3;   // venue: 0 ninguna, 2 = V2, 3 = V3

    /* Rutas candidatas de un swap from->to. v2: una ruta PancakeSwap V2 (puede ir vacia).
       v3: hasta 2 paths codificados de V3 (pueden ir vacios). El contrato cotiza todas y ejecuta la mejor. */
    struct Rutas { address[] v2; bytes[] v3; }
    /* Parametros para abrir en 2.0 (igual que Abrir pero con Rutas). */
    struct Abrir2 {
        address coin; address input; uint256 pagar;
        Rutas aUsdt; uint256 minUsdt;
        Rutas aCoin; uint256 minCoin;
        uint256 floorOut; uint256 deadline;
    }

    /* ─────────── Eventos ─────────── */
    event Abierta(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 costoUsdt, uint256 qty, uint256 refQty);
    event Cerrada(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 salida, uint256 ganancia, uint256 feeCobrado, address porQuien);
    event Abandonada(uint256 indexed id, address indexed user);
    event ComisionRepartida(uint256 aStaking, uint256 aOwner1, uint256 aOwner2, bool stakingOk);
    event PisoCambiado(uint256 indexed id, uint256 floorOut);
    event OwnerCambiado(address indexed quien, bool esOwner);
    event OwnerPropuesto(uint8 cual, address propuesto);
    event KeeperCambiado(address indexed quien, bool v);
    event ParamCambiado(string nombre, address valor);
    event ComisionConfigurada(uint256 feeBps, uint256 stakingBps);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);
    event FeeAperturaCobrada(address indexed user, uint256 montoBnb, bool okEnvio);
    event FeeAperturaConfig(address walletKeeper, uint256 feeWei);
    event LimiteCreado(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 pagarUsdt);
    event LimiteEjecutado(uint256 indexed id, address indexed user, address porQuien);
    event LimiteCancelado(uint256 indexed id, address indexed user);
    event SwapPor(uint8 venue, address indexed from, address indexed to, uint256 entrada, uint256 salida);   // 2.0: por donde salio cada swap
    event V3Config(address routerV3, address quoterV3, bool apagado);

    error NoAutorizado(); error Reentrada(); error Pausado(); error Params(); error Cantidad(); error Ruta(); error Vencido(); error NoAbierta();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier noReentrada() { if (_entrada) revert Reentrada(); _entrada = true; _; _entrada = false; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _owner1, address _owner2, address _staking, address _contabilidad, address _oraculo, address _router, address _usdt) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _router == address(0) || _usdt == address(0)) revert Params();
        owner1 = _owner1; owner2 = _owner2;
        staking = _staking; contabilidad = _contabilidad; oraculo = _oraculo;
        router = _router; usdt = _usdt;
        wbnb = IRouterV2(_router).WETH();
        feeBps = 100;        // 1% de la ganancia
        stakingBps = 1000;   // 10% de la comision va al staking
        _addOwner(_owner1); _addOwner(_owner2);
        emit ComisionConfigurada(feeBps, stakingBps);
    }

    function _authorizeUpgrade(address) internal override soloOwner {}

    /* ═══════════════════════════════════════════════════════════════════════════
       1.x · ABRIR / CERRAR por V2 (sin cambios de comportamiento). Internamente usan el
       mismo motor que 2.0 con Rutas = { v2: ruta, v3: [] }, asi no hay dos codigos distintos.
       ═══════════════════════════════════════════════════════════════════════════ */
    function abrirLong(Abrir calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(_a2(q), false); }
    function abrirShort(Abrir calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(_a2(q), true); }
    /** Abrir (1.x) -> Abrir2 con rutas solo V2. */
    function _a2(Abrir calldata q) internal pure returns (Abrir2 memory a) {
        a.coin = q.coin; a.input = q.input; a.pagar = q.pagar; a.minUsdt = q.minUsdt; a.minCoin = q.minCoin; a.floorOut = q.floorOut; a.deadline = q.deadline;
        a.aUsdt = _soloV2(q.rutaAUsdt); a.aCoin = _soloV2(q.rutaCoin);
    }
    function cerrar(uint256 id, address[] calldata ruta, uint256 minOut, uint256 deadline) external noReentrada {
        _cerrar(id, _soloV2(ruta), minOut, deadline);
    }
    function ejecutarLimite(uint256 id, address[] calldata rutaCoin, uint256 deadline) external activo noReentrada {
        _ejecutarLimite(id, _soloV2(rutaCoin), deadline);
    }

    /* ═══════════════════════════════════════════════════════════════════════════
       2.0 · ABRIR / CERRAR eligiendo V2 o V3 (la ruta con MAS salida gana).
       ═══════════════════════════════════════════════════════════════════════════ */
    function abrirLong2(Abrir2 calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(q, false); }
    function abrirShort2(Abrir2 calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(q, true); }
    function cerrar2(uint256 id, Rutas calldata r, uint256 minOut, uint256 deadline) external noReentrada {
        _cerrar(id, r, minOut, deadline);
    }
    function ejecutarLimite2(uint256 id, Rutas calldata rutaCoin, uint256 deadline) external activo noReentrada {
        _ejecutarLimite(id, rutaCoin, deadline);
    }

    /* ─────────── Motor comun ─────────── */
    function _abrir(Abrir2 memory q, bool esShort) internal returns (uint256 id) {
        if (q.coin == address(0) || q.coin == usdt) revert Params();
        if (block.timestamp > q.deadline) revert Vencido();
        uint256 bnbCap = _cobrarApertura(q.input);
        uint256 enUsdt = _recibirComoUsdt(q.input, q.pagar, q.aUsdt, q.minUsdt, q.deadline, bnbCap);
        if (enUsdt == 0) revert Cantidad();
        if (!esShort) {
            uint256 qty = _swapToken(usdt, q.coin, enUsdt, q.minCoin, q.aCoin, q.deadline);
            if (qty == 0) revert Cantidad();
            IERC20(q.coin).safeTransfer(msg.sender, qty);       // la moneda va a la WALLET del usuario (no custodia)
            id = _registrarPara(msg.sender, q.coin, false, qty, enUsdt, 0, q.floorOut);
        } else {
            (uint256 refQty, ) = _mejor(enUsdt, usdt, q.coin, q.aCoin);   // referencia: lo que ese USDT compraria HOY por la mejor ruta
            if (refQty == 0) revert Cantidad();
            IERC20(usdt).safeTransfer(msg.sender, enUsdt);     // el USDT (colateral) va a la WALLET del usuario
            id = _registrarPara(msg.sender, q.coin, true, 0, enUsdt, refQty, q.floorOut);
        }
    }

    /* Lo puede llamar el dueño (en cualquier momento) o un keeper (solo TP/SL y SIEMPRE respetando el
       piso floorOut). minOut lo fija quien llama (anti-gap); si no es el dueño, minOut debe ser >= floorOut.
       Rutas: long = coin->USDT; short = USDT->coin. */
    function _cerrar(uint256 id, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        if (id >= posiciones.length) revert Params();
        Pos storage p = posiciones[id];
        if (!p.abierta) revert NoAbierta();
        if (block.timestamp > deadline) revert Vencido();
        if (msg.sender != p.user) {
            if (!esKeeper[msg.sender]) revert NoAutorizado();
            if (minOut < p.floorOut) revert Cantidad();     // un keeper nunca cierra por debajo del piso
        }
        p.abierta = false;                                   // efecto antes de interaccion
        abiertasTotal -= 1; operaciones += 1;
        if (!p.esShort) _cerrarLong(id, p, r, minOut, deadline);
        else            _cerrarShort(id, p, r, minOut, deadline);
    }

    function _cerrarLong(uint256 id, Pos storage p, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        uint256 antes = IERC20(p.coin).balanceOf(address(this));
        IERC20(p.coin).safeTransferFrom(p.user, address(this), p.qty);   // desde la wallet del usuario (approve previo)
        uint256 tengo = IERC20(p.coin).balanceOf(address(this)) - antes;
        if (tengo == 0) revert Cantidad();
        uint256 proceeds = _swapToken(p.coin, usdt, tengo, minOut, r, deadline);
        uint256 ganancia = proceeds > p.costo ? (proceeds - p.costo) : 0;
        uint256 cobrado = 0;
        if (ganancia > 0) { cobrado = _cobrarFee(usdt, ganancia * feeBps / BPS, p.user, deadline); if (cobrado > 0) cierresGanadores += 1; }
        uint256 alUsuario = proceeds - cobrado;
        if (alUsuario > 0) IERC20(usdt).safeTransfer(p.user, alUsuario);
        emit Cerrada(id, p.user, p.coin, false, proceeds, ganancia, cobrado, msg.sender);
    }

    function _cerrarShort(uint256 id, Pos storage p, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        IERC20(usdt).safeTransferFrom(p.user, address(this), p.costo);   // el colateral, desde la wallet del usuario
        uint256 nuevaQty = _swapToken(usdt, p.coin, p.costo, minOut, r, deadline);
        uint256 ganancia = nuevaQty > p.refQty ? (nuevaQty - p.refQty) : 0;   // ganancia EN la moneda
        uint256 cobrado = 0;
        if (ganancia > 0) { cobrado = _cobrarFee(p.coin, ganancia * feeBps / BPS, p.user, deadline); if (cobrado > 0) cierresGanadores += 1; }
        uint256 alUsuario = nuevaQty - cobrado;
        if (alUsuario > 0) IERC20(p.coin).safeTransfer(p.user, alUsuario);
        emit Cerrada(id, p.user, p.coin, true, nuevaQty, ganancia, cobrado, msg.sender);
    }

    /** El usuario descarta una posicion SIN mover fondos. Solo limpia el registro. */
    function abandonar(uint256 id) external {
        Pos storage p = posiciones[id];
        if (msg.sender != p.user) revert NoAutorizado();
        if (!p.abierta) revert NoAbierta();
        p.abierta = false; abiertasTotal -= 1;
        emit Abandonada(id, msg.sender);
    }

    /* ═══════════════════════════════════════════════════════════════════════════
       FASE B · Ordenes limite on-chain (NO custodial). Sin cambios; ejecutarLimite2 añade V3.
       ═══════════════════════════════════════════════════════════════════════════ */
    function crearLimite(address coin, uint256 pagarUsdt, bool esShort, uint256 minSalida, uint256 floorOut, uint40 expira)
        external payable activo noReentrada returns (uint256 id)
    {
        if (coin == address(0) || coin == usdt) revert Params();
        if (pagarUsdt == 0 || minSalida == 0) revert Cantidad();
        if (expira <= block.timestamp) revert Vencido();
        _cobrarApertura(usdt);   // input=usdt: exige msg.value == fee (0 si apagado). No custodia capital.
        id = ordenesLim.length;
        ordenesLim.push(OrdenLim({ user: msg.sender, coin: coin, input: usdt, pagar: pagarUsdt, esShort: esShort,
            minSalida: minSalida, floorOut: floorOut, expira: expira, activa: true }));
        ordenesLimDe[msg.sender].push(id);
        ordenesLimAbiertas += 1;
        emit LimiteCreado(id, msg.sender, coin, esShort, pagarUsdt);
    }

    /* El keeper pasa las rutas USDT->coin; el precio lo protege el piso minSalida de la orden. */
    function _ejecutarLimite(uint256 id, Rutas memory rutaCoin, uint256 deadline) internal {
        if (!esKeeper[msg.sender] && !esOwner[msg.sender]) revert NoAutorizado();
        if (id >= ordenesLim.length) revert Params();
        OrdenLim storage o = ordenesLim[id];
        if (!o.activa) revert NoAbierta();
        if (block.timestamp > o.expira) revert Vencido();
        if (block.timestamp > deadline) revert Vencido();
        o.activa = false; ordenesLimAbiertas -= 1;
        uint256 antes = IERC20(usdt).balanceOf(address(this));
        IERC20(usdt).safeTransferFrom(o.user, address(this), o.pagar);
        uint256 enUsdt = IERC20(usdt).balanceOf(address(this)) - antes;
        if (enUsdt == 0) revert Cantidad();
        if (!o.esShort) {
            uint256 qty = _swapToken(usdt, o.coin, enUsdt, o.minSalida, rutaCoin, deadline);
            if (qty == 0) revert Cantidad();
            IERC20(o.coin).safeTransfer(o.user, qty);
            _registrarPara(o.user, o.coin, false, qty, enUsdt, 0, o.floorOut);
        } else {
            (uint256 refQty, ) = _mejor(enUsdt, usdt, o.coin, rutaCoin);
            if (refQty < o.minSalida) revert Cantidad();
            IERC20(usdt).safeTransfer(o.user, enUsdt);
            _registrarPara(o.user, o.coin, true, 0, enUsdt, refQty, o.floorOut);
        }
        emit LimiteEjecutado(id, o.user, msg.sender);
    }

    function cancelarLimite(uint256 id) external {
        OrdenLim storage o = ordenesLim[id];
        if (msg.sender != o.user) revert NoAutorizado();
        if (!o.activa) revert NoAbierta();
        o.activa = false; ordenesLimAbiertas -= 1;
        emit LimiteCancelado(id, msg.sender);
    }

    function ordenLimInfo(uint256 id) external view returns (OrdenLim memory) { return ordenesLim[id]; }
    function ordenesLimiteDe(address w) external view returns (uint256[] memory) { return ordenesLimDe[w]; }
    function totalOrdenesLim() external view returns (uint256) { return ordenesLim.length; }

    /* ═══════════════════════════════════════════════════════════════════════════
       2.0 · Cotizacion y eleccion de ruta (V2 vs V3)
       ═══════════════════════════════════════════════════════════════════════════ */
    function _rV3() internal view returns (address) { return routerV3 == address(0) ? V3_ROUTER_BSC : routerV3; }
    function _qV3() internal view returns (address) { return quoterV3 == address(0) ? V3_QUOTER_BSC : quoterV3; }

    function _soloV2(address[] calldata ruta) internal pure returns (Rutas memory r) { r.v2 = ruta; r.v3 = new bytes[](0); }

    /** Extremos (primer y ultimo token) de un path V3; revierte si el formato no es token(20)+k*(fee3+token20). */
    function _extremosV3(bytes memory p) internal pure returns (address a, address b) {
        uint256 n = p.length;
        if (n < 43 || (n - 20) % 23 != 0 || n > 20 + 23 * 3) revert Ruta();
        assembly {
            a := shr(96, mload(add(p, 32)))
            b := shr(96, mload(add(add(p, 32), sub(n, 20))))
        }
    }

    /** Cotiza TODAS las rutas candidatas y devuelve la mejor salida y por donde (2 = V2, 3 = V3, 0 = ninguna).
        Lectura por eth_call desde el front/keeper; dentro de una tx la usa el propio swap. NO es view porque
        el QuoterV2 de V3 simula el swap (revert-and-catch) y Solidity no lo deja declarar view. */
    function _mejor(uint256 amountIn, address from, address to, Rutas memory r) internal returns (uint256 mejorOut, uint8 venue) {
        (mejorOut, venue, ) = _mejorIdx(amountIn, from, to, r);
    }
    function _mejorIdx(uint256 amountIn, address from, address to, Rutas memory r) internal returns (uint256 mejorOut, uint8 venue, uint256 idxV3) {
        if (amountIn == 0) return (0, VENUE_NINGUNO, 0);
        if (r.v2.length >= 2) {
            if (r.v2.length > 4 || r.v2[0] != from || r.v2[r.v2.length - 1] != to) revert Ruta();
            try IRouterV2(router).getAmountsOut(amountIn, r.v2) returns (uint256[] memory a) {
                uint256 o = a[a.length - 1];
                if (o > mejorOut) { mejorOut = o; venue = VENUE_V2; }
            } catch {}
        }
        if (!v3Apagado && r.v3.length > 0) {
            if (r.v3.length > 2) revert Ruta();
            address q = _qV3();
            for (uint256 i = 0; i < r.v3.length; i++) {
                if (r.v3[i].length == 0) continue;
                (address a0, address a1) = _extremosV3(r.v3[i]);
                if (a0 != from || a1 != to) revert Ruta();
                try IQuoterV3(q).quoteExactInput{gas: 600000}(r.v3[i], amountIn) returns (uint256 o, uint160[] memory, uint32[] memory, uint256) {
                    if (o > mejorOut) { mejorOut = o; venue = VENUE_V3; idxV3 = i; }
                } catch {}
            }
        }
    }

    /** Para el front/keeper (eth_call): mejor salida y por donde. */
    function cotizarMejor(uint256 amountIn, address from, address to, Rutas calldata r) external returns (uint256 salida, uint8 venue) {
        return _mejor(amountIn, from, to, r);
    }
    /** Desplazamiento de precio (bps) de una compra de `amountIn` frente al precio marginal (1/1000 de esa
        cantidad), por la MEJOR ruta de cada tamaño. 100 = 1 %. Es lo que la interfaz muestra como aviso de
        liquidez antes de operar. Devuelve tambien la salida y el venue de la compra grande. */
    function impacto(uint256 amountIn, address from, address to, Rutas calldata r) external returns (uint256 bps, uint256 salida, uint8 venue) {
        (salida, venue) = _mejor(amountIn, from, to, r);
        uint256 chico = amountIn / 1000; if (chico == 0) chico = 1;
        (uint256 oChico, ) = _mejor(chico, from, to, r);
        if (salida == 0 || oChico == 0) return (BPS, salida, venue);                  // sin liquidez util = 100 %
        // precio grande = amountIn/salida ; precio chico = chico/oChico ; bps = (pGrande/pChico - 1) * 10000
        uint256 num = amountIn * oChico; uint256 den = salida * chico;
        bps = num > den ? (num - den) * BPS / den : 0;
    }

    /* ═══════════════════════════════════════════════════════════════════════════
       Internos de fondos
       ═══════════════════════════════════════════════════════════════════════════ */

    /** Cobra la comision FIJA de gas al abrir y la envia a la wallet keeper (Fase B, sin cambios). */
    function _cobrarApertura(address input) internal returns (uint256 bnbCapital) {
        uint256 fee = (walletKeeper != address(0)) ? feeAperturaWei : 0;
        if (input == address(0)) {           // paga con BNB: msg.value = capital + fee
            if (msg.value <= fee) revert Cantidad();
            bnbCapital = msg.value - fee;
        } else {                             // paga con token/USDT: msg.value debe ser EXACTO el fee (0 si apagado)
            if (msg.value != fee) revert Params();
            bnbCapital = 0;
        }
        if (fee > 0) {
            (bool ok, ) = payable(walletKeeper).call{value: fee, gas: 30000}("");
            if (!ok) saldoRetirable[walletKeeper] += fee;   // pull si el envio directo falla
            emit FeeAperturaCobrada(msg.sender, fee, ok);
        }
    }

    /** Recibe el pago del usuario (BNB o token, con approve previo si es token) y lo deja en USDT dentro del
        contrato SOLO durante esta tx. Elige V2 o V3 para la conversion. Devuelve el USDT obtenido (medido). */
    function _recibirComoUsdt(address input, uint256 pagar, Rutas memory r, uint256 minUsdt, uint256 deadline, uint256 bnbIn) internal returns (uint256) {
        uint256 antes = IERC20(usdt).balanceOf(address(this));
        if (input == address(0)) {
            if (bnbIn == 0) revert Cantidad();
            (uint256 out, uint8 venue, uint256 ix) = _mejorIdx(bnbIn, wbnb, usdt, r);
            if (venue == VENUE_V2) {
                IRouterV2(router).swapExactETHForTokensSupportingFeeOnTransferTokens{value: bnbIn}(minUsdt, r.v2, address(this), deadline);
            } else if (venue == VENUE_V3) {
                IWBNB(wbnb).deposit{value: bnbIn}();                       // V3 no acepta BNB nativo: se envuelve a WBNB
                _swapV3(wbnb, bnbIn, minUsdt, r.v3[ix], deadline);
            } else revert Ruta();
            emit SwapPor(venue, wbnb, usdt, bnbIn, out);
        } else if (input == usdt) {
            if (pagar == 0) revert Cantidad();
            IERC20(usdt).safeTransferFrom(msg.sender, address(this), pagar);
        } else {
            if (pagar == 0) revert Cantidad();
            uint256 antesIn = IERC20(input).balanceOf(address(this));
            IERC20(input).safeTransferFrom(msg.sender, address(this), pagar);
            uint256 rec = IERC20(input).balanceOf(address(this)) - antesIn;
            if (rec == 0) revert Cantidad();
            _swapToken(input, usdt, rec, minUsdt, r, deadline);
        }
        uint256 got = IERC20(usdt).balanceOf(address(this)) - antes;
        if (got < minUsdt) revert Cantidad();
        return got;
    }

    /** Swap token->token (el contrato ya tiene `amount`) por la MEJOR ruta (V2 o V3), midiendo la salida real. */
    function _swapToken(address from, address to, uint256 amount, uint256 minOut, Rutas memory r, uint256 deadline) internal returns (uint256) {
        if (amount == 0) revert Cantidad();
        (, uint8 venue, uint256 ix) = _mejorIdx(amount, from, to, r);
        uint256 antes = IERC20(to).balanceOf(address(this));
        if (venue == VENUE_V2) {
            IERC20(from).forceApprove(router, amount);
            IRouterV2(router).swapExactTokensForTokensSupportingFeeOnTransferTokens(amount, minOut, r.v2, address(this), deadline);
            IERC20(from).forceApprove(router, 0);
        } else if (venue == VENUE_V3) {
            _swapV3(from, amount, minOut, r.v3[ix], deadline);
        } else revert Ruta();
        uint256 got = IERC20(to).balanceOf(address(this)) - antes;
        if (got < minOut) revert Cantidad();
        emit SwapPor(venue, from, to, amount, got);
        return got;
    }

    /** Ejecuta un exactInput en PancakeSwap V3 con aprobacion justa y vuelta a cero. */
    function _swapV3(address from, uint256 amount, uint256 minOut, bytes memory path, uint256 deadline) internal {
        if (path.length == 0) revert Ruta();
        address rv3 = _rV3();
        IERC20(from).forceApprove(rv3, amount);
        IRouterV3(rv3).exactInput(IRouterV3.ExactInputParams({ path: path, recipient: address(this), deadline: deadline, amountIn: amount, amountOutMinimum: minOut }));
        IERC20(from).forceApprove(rv3, 0);
    }

    /** Toma `feeAmt` de `feeAsset`, lo convierte a BNB (V2) y lo reparte. Devuelve el feeAsset REALMENTE
        cobrado: feeAmt si todo salio bien, 0 si no se pudo convertir (NO se cobra al usuario). Sin cambios. */
    function _cobrarFee(address feeAsset, uint256 feeAmt, address user, uint256 deadline) internal returns (uint256) {
        if (feeAmt == 0) return 0;
        address[] memory ruta;
        if (feeAsset == usdt) { ruta = new address[](2); ruta[0] = usdt; ruta[1] = wbnb; }
        else { ruta = new address[](3); ruta[0] = feeAsset; ruta[1] = usdt; ruta[2] = wbnb; }
        uint256 minBnb;
        try IRouterV2(router).getAmountsOut(feeAmt, ruta) returns (uint256[] memory a) { minBnb = a[a.length - 1] * 90 / 100; } catch { return 0; }
        if (minBnb == 0) return 0;
        uint256 antes = address(this).balance;
        IERC20(feeAsset).forceApprove(router, feeAmt);
        try IRouterV2(router).swapExactTokensForETHSupportingFeeOnTransferTokens(feeAmt, minBnb, ruta, address(this), deadline) {
            IERC20(feeAsset).forceApprove(router, 0);
            uint256 feeBnb = address(this).balance - antes;
            if (feeBnb == 0) return 0;
            comisionBNB += feeBnb;
            _repartir(feeBnb);
            _reportar(user, feeBnb);
            return feeAmt;
        } catch {
            IERC20(feeAsset).forceApprove(router, 0);
            return 0;
        }
    }

    function _registrarPara(address user, address coin, bool esShort, uint256 qty, uint256 costo, uint256 refQty, uint256 floorOut) internal returns (uint256 id) {
        id = posiciones.length;
        posiciones.push(Pos({ user: user, coin: coin, esShort: esShort, qty: qty, costo: costo, refQty: refQty, floorOut: floorOut, t: uint40(block.timestamp), abierta: true }));
        posDe[user].push(id);
        abiertasTotal += 1; operaciones += 1;
        emit Abierta(id, user, coin, esShort, costo, qty, refQty);
    }

    /* ═══════════ Reparto de la comision: 10% staking, 45% owner1, 45% owner2 ═══════════ */
    function _repartir(uint256 fee) internal {
        if (fee == 0) return;
        uint256 aStk = fee * stakingBps / BPS;
        uint256 resto = fee - aStk;
        uint256 a1 = resto / 2;
        uint256 a2 = resto - a1;
        bool okS = false;
        if (aStk > 0 && staking != address(0)) {
            (okS,) = staking.call{value: aStk}(abi.encodeWithSignature("depositarRecompensaBNB(uint16)", uint16(10000)));
        }
        if (!okS && aStk > 0) { a1 += aStk / 2; a2 += aStk - aStk / 2; aStk = 0; }
        _enviarSeguro(owner1, a1);
        _enviarSeguro(owner2, a2);
        emit ComisionRepartida(aStk, a1, a2, okS);
    }

    function _enviarSeguro(address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        (bool ok,) = payable(a).call{value: m, gas: 30000}("");
        if (!ok) saldoRetirable[a] += m;
    }

    function retirar() external noReentrada {
        uint256 m = saldoRetirable[msg.sender];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: m}("");
        require(ok, "retiro");
        emit Retiro(msg.sender, m);
    }

    /* ═══════════ Contabilidad (nunca rompe el flujo) ═══════════ */
    function _reportar(address wallet, uint256 feeBNB) internal {
        if (contabilidad == address(0)) return;
        uint256 usd = _bnbAUsd(feeBNB);
        uint256 aStk = usd * stakingBps / BPS;
        try IContabilidadS(contabilidad).reportar(wallet, CLAVE_CONT, usd, aStk, usd - aStk) {} catch {}
    }
    function _bnbAUsd(uint256 bnb) internal view returns (uint256) {
        if (oraculo == address(0) || bnb == 0) return 0;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) { return bnb * p / 1e18; } catch { return 0; }
    }

    /* ═══════════ Lecturas ═══════════ */
    function posicionInfo(uint256 id) external view returns (Pos memory) { return posiciones[id]; }
    function posicionesDe(address w) external view returns (uint256[] memory) { return posDe[w]; }
    function totalPosiciones() external view returns (uint256) { return posiciones.length; }

    /** El usuario sube o baja su piso de cierre por keeper (no afecta a su cierre manual). */
    function setFloor(uint256 id, uint256 floorOut) external {
        Pos storage p = posiciones[id];
        if (msg.sender != p.user) revert NoAutorizado();
        if (!p.abierta) revert NoAbierta();
        p.floorOut = floorOut;
        emit PisoCambiado(id, floorOut);
    }

    /* ═══════════ Owners (molde exacto de TerminalSwap) ═══════════ */
    function owners() external view returns (address[] memory) { return ownersList; }
    function addOwner(address a) external soloOwner { _addOwner(a); }
    function removeOwner(address a) external soloOwner {
        if (!esOwner[a] || a == owner1 || a == owner2) revert Params();
        esOwner[a] = false;
        for (uint256 k = 0; k < ownersList.length; k++) if (ownersList[k] == a) { ownersList[k] = ownersList[ownersList.length - 1]; ownersList.pop(); break; }
        emit OwnerCambiado(a, false);
    }
    function _addOwner(address a) internal { if (a == address(0)) revert Params(); if (!esOwner[a]) { esOwner[a] = true; ownersList.push(a); emit OwnerCambiado(a, true); } }
    function setOwner1(address a) external soloOwner { if (a == address(0)) revert Params(); owner1 = a; _addOwner(a); emit ParamCambiado("owner1", a); }
    function setOwner2(address a) external soloOwner { if (a == address(0)) revert Params(); owner2 = a; _addOwner(a); emit ParamCambiado("owner2", a); }
    function proponerOwner1(address a) external soloOwner { if (a == address(0)) revert Params(); owner1Propuesto = a; emit OwnerPropuesto(1, a); }
    function aceptarOwner1() external { if (msg.sender != owner1Propuesto) revert NoAutorizado(); owner1 = msg.sender; _addOwner(msg.sender); owner1Propuesto = address(0); emit ParamCambiado("owner1", msg.sender); }
    function proponerOwner2(address a) external soloOwner { if (a == address(0)) revert Params(); owner2Propuesto = a; emit OwnerPropuesto(2, a); }
    function aceptarOwner2() external { if (msg.sender != owner2Propuesto) revert NoAutorizado(); owner2 = msg.sender; _addOwner(msg.sender); owner2Propuesto = address(0); emit ParamCambiado("owner2", msg.sender); }

    /* ═══════════ Keeper y parametros ═══════════ */
    function setKeeper(address a, bool v) external soloOwner { if (a == address(0)) revert Params(); esKeeper[a] = v; emit KeeperCambiado(a, v); }
    function setWalletKeeper(address a) external soloOwner { walletKeeper = a; emit FeeAperturaConfig(a, feeAperturaWei); }
    function setFeeApertura(uint256 weiPorApertura) external soloOwner { if (weiPorApertura > 0.02 ether) revert Params(); feeAperturaWei = weiPorApertura; emit FeeAperturaConfig(walletKeeper, weiPorApertura); }
    function setStaking(address a) external soloOwner { staking = a; emit ParamCambiado("staking", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit ParamCambiado("contabilidad", a); }
    function setOraculo(address a) external soloOwner { oraculo = a; emit ParamCambiado("oraculo", a); }
    function setRouter(address a) external soloOwner { if (a == address(0)) revert Params(); router = a; wbnb = IRouterV2(a).WETH(); emit ParamCambiado("router", a); }
    function setUsdt(address a) external soloOwner { if (a == address(0)) revert Params(); usdt = a; emit ParamCambiado("usdt", a); }
    /** 2.0: direcciones de V3 (0 = oficiales de BSC) e interruptor. apagado=true vuelve al comportamiento 1.x (solo V2). */
    function setV3(address _routerV3, address _quoterV3, bool apagado) external soloOwner { routerV3 = _routerV3; quoterV3 = _quoterV3; v3Apagado = apagado; emit V3Config(_routerV3, _quoterV3, apagado); }
    function setComision(uint256 _feeBps, uint256 _stakingBps) external soloOwner {
        if (_feeBps > FEE_MAX_BPS || _stakingBps > BPS) revert Params();
        feeBps = _feeBps; stakingBps = _stakingBps;
        emit ComisionConfigurada(_feeBps, _stakingBps);
    }
    function pausar(bool v) external soloOwner { pausado = v; emit Pausa(v); }

    /* El BNB solo entra desde el router V2 (al convertir la comision a BNB). El pago de un abrir llega como
       msg.value a abrir*, no por aqui. Asi nada de BNB se atasca.
       2.0: se permite una llamada VACIA sin valor. Motivo: en OpenZeppelin 4.9 upgradeToAndCall(impl, 0x) SIEMPRE
       hace un delegatecall vacio a la nueva implementacion; con la 1.x eso caia en este receive() y revertia
       (Cantidad), asi que el upgrade por Remix fallaba. Recibir 0 BNB no tiene ningun efecto. */
    receive() external payable { if (msg.value > 0 && msg.sender != router) revert Cantidad(); }

    uint256[33] private __gap;   // era 35; -2 slots (routerV3 | quoterV3+v3Apagado empaquetados). Termina en el mismo slot que antes.
}
