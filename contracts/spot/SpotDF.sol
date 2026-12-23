// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/* ─────────────────────────────────────────────────────────────────────────────
   SpotDF.sol · VERSION 2.0 (upgrade UUPS) — El contrato que opera la seccion Spot de
   DecFreedom y las compras/ventas desde las graficas de Analisis. Red: BNB Smart Chain.

   ░░ QUE HACE ░░
   Posiciones LONG y SHORT sobre cualquier moneda de la grafica, pagando con CUALQUIER
   activo que el usuario tenga en su wallet de BSC (BNB, USDT o cualquier token con ruta):
     · LONG X: el pago se convierte a USDT, con el USDT se compra X y X va a la wallet del
       usuario. Al cerrar, X se vende por USDT: la ganancia es en USDT.
     · SHORT X: el pago se convierte a USDT y el USDT va a la wallet del usuario como
       colateral; se guarda cuanta X compraria ese USDT hoy (la referencia). Al cerrar se
       compra X con ese USDT: si X bajo, se compra MAS X que la referencia y esa diferencia
       es la ganancia, EN la moneda (asi un short sirve para acumular mas de esa moneda).
   Una sola firma por operacion (dos solo la PRIMERA vez que se usa un token, por el
   approve que exige el propio token; con BNB siempre es una).

   ░░ 2.0: PancakeSwap V2 **y** V3 ░░
   En cada swap el contrato cotiza V2 (getAmountsOut) y V3 (QuoterV2) con las rutas
   candidatas que recibe y EJECUTA LA QUE DEVUELVE MAS (= menor impacto en el precio),
   on chain, en la misma transaccion. El minimo de salida (minOut) que fija el usuario se
   exige siempre: elegir ruta nunca puede dar un llenado peor que el aceptado.
   cotizarMejor(...) e impacto(...) permiten al front avisar antes de operar cuando una
   moneda tiene poca liquidez (desplazamiento de precio) y recomendar el precio de venta.
   V3 viene ENCENDIDO al hacer el upgrade (direcciones oficiales de PancakeSwap V3 en BSC
   como valores por defecto; setV3 para cambiarlas o apagarlo).

   ░░ QUE SE QUITA EN 2.0 ░░ (decision de producto: no hay nada que dispare cierres
   automaticos sin un keeper, y no habra keeper ni Cloudflare)
     · Ordenes limite, take profit y stop loss automaticos: FUERA. Quien quiere comprar
       compra y quien quiere tomar ganancia vende, con su firma.
     · Keeper: FUERA. Solo el dueño de una posicion puede cerrarla.
     · Comision de apertura para la wallet keeper: FUERA.
     · Comision del 1% sobre la ganancia: FUERA. Spot NO cobra NADA: ni al abrir ni al cerrar.
       Todo lo que sale del swap va integro a la wallet del usuario. (El 1% existia para
       sostener el keeper; sin keeper no tiene razon de ser.)

   ░░ STORAGE ░░ append only y CON LA BASE CORRECTA. El proxy en produccion fue escrito por un
   SpotDF 1.x compilado con OpenZeppelin 5 (Initializable y UUPS con almacenamiento por espacios de
   nombres ERC-7201): las variables del contrato EMPIEZAN EN EL SLOT 0 (esOwner=0, ownersList=1,
   owner1=2, owner2=3, ... router=10, wbnb=11, usdt=12, feeBps=13, stakingBps=14, posiciones=17,
   posDe=18, ... ordenesLim=25, ordenesLimDe=26, ordenesLimAbiertas=27). Leido slot a slot de la
   cadena el 19 dic 2026 (pruebas/layout-vivo.md). Por eso esta version se compila con OZ 5: una
   build con OZ 4.9 (gaps de 50 slots) corre las variables al slot 101 y lee ceros (eso rompio el
   primer intento de 2.0: router/usdt a cero). Las variables de lo retirado (esKeeper, walletKeeper,
   feeAperturaWei, ordenesLim*, floorOut, feeBps, stakingBps, staking, contabilidad, oraculo,
   comisionBNB, cierresGanadores) quedan como LEGADO. Lo nuevo (routerV3, quoterV3, v3Apagado) va
   al final: slots 28 y 29, y despues un __gap.

   ░░ NO CUSTODIAL ░░ Los fondos del usuario SIEMPRE viven en SU wallet. El contrato nunca
   guarda capital entre operaciones: entra de la wallet y sale a la wallet en la misma tx.
   Anti-gap: todo swap exige minOut y deadline. Nunca deja aprobaciones abiertas hacia los
   routers: aprueba lo justo de cada swap y lo deja en cero.

   Compilacion (CLAUDE.md): solc 0.8.24, optimizer runs=1, evmVersion shanghai, bytecodeHash
   none, OpenZeppelin 5.x (contracts-upgradeable 5.6.1). Upgrade en Remix: desplegar esta
   implementacion (Deploy with Proxy DESMARCADO, sin inicializar) y en el proxy -> upgradeToAndCall(impl, 0x).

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

contract SpotDF is Initializable, UUPSUpgradeable {
    using SafeERC20 for IERC20;

    /* ─────────── Roles e interconexion (molde de TerminalSwap) ─────────── */
    mapping(address => bool) public esOwner;
    address[] private ownersList;
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esKeeper;   // LEGADO 1.x (sin uso en 2.0: no hay keeper). No borrar: layout.
    address public staking;                       // LEGADO 1.x (sin uso en 2.0: no hay comision). No borrar: layout.
    address public contabilidad;                  // LEGADO 1.x (sin uso)
    address public oraculo;                       // LEGADO 1.x (sin uso)
    address public router;                        // PancakeSwap V2 Router
    address public wbnb;                          // leido del router al inicializar
    address public usdt;                          // base de cuenta de las posiciones

    /* ─────────── LEGADO 1.x · Comision (sin uso en 2.0: Spot no cobra nada; no borrar: layout) ─────────── */
    uint256 public constant BPS = 10000;
    uint256 public feeBps;                         // LEGADO (siempre se ignora)
    uint256 public stakingBps;                     // LEGADO (siempre se ignora)

    mapping(address => uint256) public saldoRetirable; // pull: BNB devuelto que una wallet no pudo recibir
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
        uint256 floorOut;  // LEGADO 1.x (sin uso en 2.0). No borrar: layout del struct.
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
    uint256 public comisionBNB;    // LEGADO 1.x (ya no se cobra comision)
    uint256 public cierresGanadores; // cierres con ganancia (solo estadistica)
    uint256 public operaciones;

    /* ─────────── LEGADO 1.x · Fase B (sin uso en 2.0; no borrar: layout) ─────────── */
    address public walletKeeper;   // LEGADO: ya no se cobra comision de apertura
    uint256 public feeAperturaWei; // LEGADO: la 2.0 lo ignora (abrir es gratis)

    /* ─────────── LEGADO 1.x · Ordenes limite (sin uso en 2.0; no borrar: layout) ─────────── */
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
    event Cerrada(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 salida, uint256 ganancia, uint256 feeCobrado, address porQuien);   // feeCobrado siempre 0 en 2.0 (se conserva la forma del evento)
    event Devuelto(address indexed user, uint256 bnb);   // BNB sobrante devuelto al usuario (p. ej. un front viejo que aun manda la comision de apertura)
    event Abandonada(uint256 indexed id, address indexed user);
    event OwnerCambiado(address indexed quien, bool esOwner);
    event OwnerPropuesto(uint8 cual, address propuesto);
    event ParamCambiado(string nombre, address valor);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);
    event SwapPor(uint8 venue, address indexed from, address indexed to, uint256 entrada, uint256 salida);   // 2.0: por donde salio cada swap
    event V3Config(address routerV3, address quoterV3, bool apagado);

    error NoAutorizado(); error Reentrada(); error Pausado(); error Params(); error Cantidad(); error Ruta(); error Vencido(); error NoAbierta();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier noReentrada() { if (_entrada) revert Reentrada(); _entrada = true; _; _entrada = false; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    /* Spot 2.0 no cobra comision alguna: no se conecta a Staking. (La variable `staking` queda en cero; es legado de layout.) */
    function initialize(address _owner1, address _owner2, address _contabilidad, address _oraculo, address _router, address _usdt) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _router == address(0) || _usdt == address(0)) revert Params();
        owner1 = _owner1; owner2 = _owner2;
        contabilidad = _contabilidad; oraculo = _oraculo;
        router = _router; usdt = _usdt;
        wbnb = IRouterV2(_router).WETH();
        _addOwner(_owner1); _addOwner(_owner2);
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

    /* ═══════════════════════════════════════════════════════════════════════════
       2.0 · ABRIR / CERRAR eligiendo V2 o V3 (la ruta con MAS salida gana).
       ═══════════════════════════════════════════════════════════════════════════ */
    function abrirLong2(Abrir2 calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(q, false); }
    function abrirShort2(Abrir2 calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(q, true); }
    function cerrar2(uint256 id, Rutas calldata r, uint256 minOut, uint256 deadline) external noReentrada {
        _cerrar(id, r, minOut, deadline);
    }

    /* ─────────── Motor comun ─────────── */
    function _abrir(Abrir2 memory q, bool esShort) internal returns (uint256 id) {
        if (q.coin == address(0) || q.coin == usdt) revert Params();
        if (block.timestamp > q.deadline) revert Vencido();
        uint256 bnbCap = 0;
        if (q.input == address(0)) { bnbCap = msg.value; }                       // paga con BNB: todo el msg.value es capital (abrir es gratis)
        else if (msg.value > 0) { _enviarSeguro(msg.sender, msg.value); emit Devuelto(msg.sender, msg.value); }   // un front viejo aun manda la comision: se devuelve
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

    /* Cierra una posicion: SOLO su dueño. minOut lo fija el usuario (anti-gap). Rutas: long = coin->USDT;
       short = USDT->coin. Tira los fondos de la wallet del usuario (approve previo), hace el swap por la mejor
       ruta y devuelve el resultado a la misma wallet, todo en una tx. */
    function _cerrar(uint256 id, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        if (id >= posiciones.length) revert Params();
        Pos storage p = posiciones[id];
        if (!p.abierta) revert NoAbierta();
        if (block.timestamp > deadline) revert Vencido();
        if (msg.sender != p.user) revert NoAutorizado();     // 2.0: SOLO el dueño cierra (no hay keeper)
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
        if (ganancia > 0) cierresGanadores += 1;
        IERC20(usdt).safeTransfer(p.user, proceeds);          // TODO el USDT al usuario: sin comision
        emit Cerrada(id, p.user, p.coin, false, proceeds, ganancia, 0, msg.sender);
    }

    function _cerrarShort(uint256 id, Pos storage p, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        IERC20(usdt).safeTransferFrom(p.user, address(this), p.costo);   // el colateral, desde la wallet del usuario
        uint256 nuevaQty = _swapToken(usdt, p.coin, p.costo, minOut, r, deadline);
        uint256 ganancia = nuevaQty > p.refQty ? (nuevaQty - p.refQty) : 0;   // ganancia EN la moneda
        if (ganancia > 0) cierresGanadores += 1;
        IERC20(p.coin).safeTransfer(p.user, nuevaQty);        // TODA la moneda al usuario: sin comision
        emit Cerrada(id, p.user, p.coin, true, nuevaQty, ganancia, 0, msg.sender);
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

    function _registrarPara(address user, address coin, bool esShort, uint256 qty, uint256 costo, uint256 refQty, uint256 floorOut) internal returns (uint256 id) {
        id = posiciones.length;
        posiciones.push(Pos({ user: user, coin: coin, esShort: esShort, qty: qty, costo: costo, refQty: refQty, floorOut: floorOut, t: uint40(block.timestamp), abierta: true }));
        posDe[user].push(id);
        abiertasTotal += 1; operaciones += 1;
        emit Abierta(id, user, coin, esShort, costo, qty, refQty);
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

    /* ═══════════ Lecturas ═══════════ */
    function posicionInfo(uint256 id) external view returns (Pos memory) { return posiciones[id]; }
    function posicionesDe(address w) external view returns (uint256[] memory) { return posDe[w]; }
    function totalPosiciones() external view returns (uint256) { return posiciones.length; }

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

    /* ═══════════ Parametros ═══════════ */
    function setRouter(address a) external soloOwner { if (a == address(0)) revert Params(); router = a; wbnb = IRouterV2(a).WETH(); emit ParamCambiado("router", a); }
    function setUsdt(address a) external soloOwner { if (a == address(0)) revert Params(); usdt = a; emit ParamCambiado("usdt", a); }
    /** 2.0: direcciones de V3 (0 = oficiales de BSC) e interruptor. apagado=true vuelve al comportamiento 1.x (solo V2). */
    function setV3(address _routerV3, address _quoterV3, bool apagado) external soloOwner { routerV3 = _routerV3; quoterV3 = _quoterV3; v3Apagado = apagado; emit V3Config(_routerV3, _quoterV3, apagado); }
    function pausar(bool v) external soloOwner { pausado = v; emit Pausa(v); }

    /* El pago de un abrir llega como msg.value a abrir*, no por aqui. Asi nada de BNB se atasca.
       Se permite una llamada VACIA sin valor: en OpenZeppelin 4.9 upgradeToAndCall(impl, 0x) SIEMPRE hace
       un delegatecall vacio a la nueva implementacion; con la 1.x eso caia aqui y revertia (Cantidad), asi que
       el upgrade por Remix fallaba. Recibir 0 BNB no tiene ningun efecto. (OZ 5 no hace ese
       delegatecall con data vacia, pero se mantiene por compatibilidad.) */
    receive() external payable { if (msg.value > 0) revert Cantidad(); }   // 2.0: ningun BNB entra por aqui (no hay comision que convertir)

    uint256[20] private __gap;   // reserva para futuras versiones (OZ 5: las bases no ocupan slots; las variables van desde el 0)
}
