// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/*═══════════════════════════════════════════════════════════════════════
  Staking v2 (dic 2026) — RECOMPENSAS POR ACTIVIDAD. Ya no guarda capital de nadie.
  · De todo lo que entra (comisiones de los demás contratos): 50 % sale al instante a owner1/owner2;
    50 % va al fondo del MES. Participa cada wallet que PAGÓ un servicio ese mes, a prorrata de los USD
    pagados (lo acredita Contabilidad). Al cerrar el mes, cada uno reclama su parte. Mes sin pagos: el fondo
    pasa al siguiente. Libro por wallet (pagadoA) y lista pública de participantes.
  · stake() queda RETIRADO. Storage append only (gap 36 -> 22).
  ─ Diseño original (histórico) ─
  Staking — bóveda no custodial y motor de liquidez de la plataforma.
  ═══════════════════════════════════════════════════════════════════════
  DISEÑO (ver README-V6):
  · El capital reposa en la MONEDA que se depositó y se devuelve en la MISMA
    moneda y cantidad exacta (si pones 1 BTC, retiras 1 BTC).
  · El PESO en el reparto se fija en USD por ORÁCULO al momento del depósito
    (nunca lo que declara el usuario). Reparto justo entre monedas distintas.
  · Reparto multi-token con "accumulated reward per share": gas constante y
    exacto al céntimo aunque haya millones de stakers.
  · Participación = real (depositada, valorada en USD) + asignada por el admin.
    La asignada cobra recompensas pero NO retira capital que no existe.
  · Cada contrato de la plataforma envía su parte (Swap/P2P 20 %, Futuros 50 %);
    el emisor pasa los bps; el panel los edita en cada contrato / en Tarifas.
  · Opción del usuario por depósito: holdear en su moneda o conservar en USDT
    (la conversión la gestiona el front; aquí se guarda la preferencia).
  · UUPS + espera 48 h · CEI + no reentrada · pausa y retiro de emergencia ·
    owner y comisión de unstake leídos de Tarifas.
═══════════════════════════════════════════════════════════════════════*/

import {Initializable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts@5.0.2/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts@5.0.2/token/ERC20/utils/SafeERC20.sol";

interface ITarifasStk {
    function esAdmin(address cuenta) external view returns (bool);
    function unstakeBps() external view returns (uint16);
}
interface IOraculo {
    function valorUSD(address token, uint256 cantidad) external view returns (uint256);
    function aceptado(address token) external view returns (bool);
}

contract Staking is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    uint256 private constant PRECISION = 1e18;

    struct Deposito {
        address token; uint256 monto; uint256 valorUSD;
        uint40 cuando; uint40 vence; bool holdMoneda; bool retirado;
    }
    struct Staker {
        uint256 pesoReal; uint256 pesoAsignado;
        mapping(address => uint256) rewardDebt;
        mapping(address => uint256) pendiente;
        Deposito[] depositos; uint40 primeraVez;
    }
    struct Asignacion { address cuenta; uint256 pesoUSD; string etiqueta; uint40 cuando; bool activa; }

    ITarifasStk public tarifas;
    IOraculo    public oraculo;
    address public principal;
    address public propuestaImpl; uint40 public propuestaEn; uint40 public constant ESPERA_UPGRADE = 48 hours;
    bool public pausado; uint40 public pausadoDesde; uint32 public diasEmergencia; uint40 public cooldownUnstake;

    uint256 public totalPeso; uint256 public totalReal; uint256 public totalAsignado;
    mapping(address => uint256) public capitalPorToken;
    mapping(address => uint256) public prestado;   // token => capital fuera, en manos del motor

    address[] public tokensRecompensa;
    mapping(address => bool) public esTokenRecompensa;
    mapping(address => uint256) public accPorShare;
    mapping(address => uint256) public repartidoTotal;
    mapping(address => uint256) public plataformaAcumulada;
    mapping(address => uint256) public origenAportado;

    mapping(address => Staker) internal stakers;
    address[] public listaStakers;

    mapping(address => bool) public tokenPermitido;
    mapping(address => bool) public contratoAutorizado;
    mapping(address => bool) public bloqueado;
    uint40[] public plazos;   // LEGADO: ya no se usa (storage intocable)
    Asignacion[] public asignaciones;
    mapping(address => uint256) public idxAsignacion;
    mapping(address => uint40) public solicitudUnstake;

    // ── v2 Recompensas por actividad (AL FINAL: no rompe el storage) ──
    address public owner1; address public owner2;                        // reciben el 50 % al instante
    address public contabilidad;                                          // único autorizado a acreditar pagos
    mapping(uint256 => mapping(address => uint256)) public pesoMes;       // mes(aaaamm) => wallet => USD pagados (18 dec)
    mapping(uint256 => uint256) public totalMes;                          // mes => USD pagados por todos
    mapping(uint256 => mapping(address => uint256)) public fondoMes;      // mes => token => monto reservado a participantes
    mapping(address => uint256) public deudaToken;                        // token => total en fondos aún no cobrado (intocable por admin)
    mapping(address => uint256) public ultimoMesReclamado;                // wallet => último mes ya cobrado
    mapping(address => uint256) public primerMes;                         // wallet => primer mes con participación
    mapping(address => mapping(address => uint256)) public pagadoA;       // wallet => token => total cobrado (libro público)
    mapping(address => uint256) public pagadoUSDHist;                     // wallet => USD pagados en total a la plataforma
    address[] public participantes; mapping(address => bool) public esParticipante;
    uint256 public ultimoMesConEntrada;
    uint256[22] private __gap;

    event Stake(address indexed cuenta, uint256 indexed idDeposito, address token, uint256 monto, uint256 valorUSD, uint40 vence, bool holdMoneda);
    event Unstake(address indexed cuenta, uint256 indexed idDeposito, address token, uint256 neto, uint256 comision);
    event Recompensa(address indexed cuenta, address indexed token, uint256 monto);
    event RecompensaRecibida(address indexed origen, address indexed token, uint256 total, uint256 aStakers, uint256 aPlataforma);
    event ParticipacionAsignada(address indexed cuenta, uint256 pesoUSD, string etiqueta);
    event ParticipacionRetirada(address indexed cuenta, uint256 pesoUSD);
    event Prestamo(address indexed motor, address indexed token, uint256 monto);
    event Devolucion(address indexed motor, address indexed token, uint256 monto);
    event TokenRecompensa(address indexed token, bool alta);
    event Config(bytes32 indexed clave, uint256 valor, address direccion);
    event Pausa(bool activa);
    event UpgradePropuesto(address impl, uint40 ejecutableDesde);
    event Participacion(address indexed wallet, uint256 usd, uint256 indexed mes);
    event RecompensaCobrada(address indexed wallet, address indexed token, uint256 monto, uint256 hastaMes);
    event FondoArrastrado(uint256 indexed desde, uint256 indexed hasta, address token, uint256 monto);

    error NoAutorizado(); error Pausado(); error MontoInvalido(); error TokenNoPermitido();
    error Bloqueado(); error PlazoInvalido(); error NoVencido(); error YaRetirado();
    error Cooldown(); error Upgrade(); error Limite(); error SinFondos(); error NoAceptado(); error Retirado();

    modifier soloAdmin() { if (!(msg.sender == principal || (address(tarifas) != address(0) && tarifas.esAdmin(msg.sender)))) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _principal) external initializer {
        __UUPSUpgradeable_init(); __ReentrancyGuard_init();
        principal = _principal; diasEmergencia = 7;
        plazos.push(30 days); plazos.push(90 days); plazos.push(180 days); plazos.push(365 days);
    }

    function setTarifas(address t) external soloAdmin { tarifas = ITarifasStk(t); emit Config("tarifas", 0, t); }
    function setOraculo(address o) external soloAdmin { oraculo = IOraculo(o); emit Config("oraculo", 0, o); }
    function setPrincipal(address p) external { if (msg.sender != principal) revert NoAutorizado(); principal = p; emit Config("principal", 0, p); }
    function autorizarContrato(address c, bool v) external soloAdmin { contratoAutorizado[c] = v; emit Config("contratoAutorizado", v ? 1 : 0, c); }
    function bloquearWallet(address a, bool v) external soloAdmin { bloqueado[a] = v; emit Config("bloqueada", v ? 1 : 0, a); }
    function altaTokenRecompensa(address t) external soloAdmin { _altaToken(t); }
    function pausar(bool v) external soloAdmin { pausado = v; pausadoDesde = v ? uint40(block.timestamp) : 0; emit Pausa(v); }

    function proponerUpgrade(address impl) external soloAdmin { propuestaImpl = impl; propuestaEn = uint40(block.timestamp); emit UpgradePropuesto(impl, uint40(block.timestamp) + ESPERA_UPGRADE); }
    function _authorizeUpgrade(address impl) internal view override soloAdmin {
        if (impl != propuestaImpl || impl == address(0) || block.timestamp < propuestaEn + ESPERA_UPGRADE) revert Upgrade();
    }

    function depositarRecompensa(address token, uint256 monto, uint16 bpsAStakers) external nonReentrant {
        if (!contratoAutorizado[msg.sender]) revert NoAutorizado();
        if (monto == 0 || bpsAStakers > 10000) revert MontoInvalido();
        _altaToken(token);
        uint256 antes = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), monto);
        _repartir(token, IERC20(token).balanceOf(address(this)) - antes, bpsAStakers);
    }
    function depositarRecompensaBNB(uint16 bpsAStakers) external payable nonReentrant {
        if (!contratoAutorizado[msg.sender]) revert NoAutorizado();
        if (msg.value == 0 || bpsAStakers > 10000) revert MontoInvalido();
        _altaToken(address(0)); _repartir(address(0), msg.value, bpsAStakers);
    }
    /// v2: 50 % a owners al instante, 50 % al fondo del mes. `bps` se ignora (compatibilidad de ABI).
    function _repartir(address token, uint256 recibido, uint16) internal {
        uint256 mes = _mes(); _arrastrar(mes);
        uint256 aOwners = recibido / 2; uint256 aFondo = recibido - aOwners;
        origenAportado[msg.sender] += recibido;
        address o1 = owner1 == address(0) ? principal : owner1; address o2 = owner2 == address(0) ? o1 : owner2;
        uint256 m1 = aOwners / 2; _pagarSeguro(token, o1, m1); _pagarSeguro(token, o2, aOwners - m1);
        fondoMes[mes][token] += aFondo; deudaToken[token] += aFondo;
        emit RecompensaRecibida(msg.sender, token, recibido, aFondo, aOwners);
    }
    /// Pago a un owner que NUNCA revierte el flujo del servicio: si falla, queda en plataformaAcumulada.
    function _pagarSeguro(address token, address a, uint256 monto) internal {
        if (monto == 0) return;
        if (token == address(0)) { (bool ok, ) = payable(a).call{value: monto}(""); if (!ok) plataformaAcumulada[token] += monto; }
        else { try IERC20(token).transfer(a, monto) returns (bool ok) { if (!ok) plataformaAcumulada[token] += monto; } catch { plataformaAcumulada[token] += monto; } }
    }
    /// Si el mes anterior con entradas cerró sin ningún pago de usuarios, su fondo pasa al mes actual.
    function _arrastrar(uint256 mes) internal {
        uint256 prev = ultimoMesConEntrada;
        if (prev != 0 && prev < mes && totalMes[prev] == 0) {
            uint256 n = tokensRecompensa.length;
            for (uint256 i; i < n; i++) { address t = tokensRecompensa[i]; uint256 f = fondoMes[prev][t];
                if (f > 0) { fondoMes[prev][t] = 0; fondoMes[mes][t] += f; emit FondoArrastrado(prev, mes, t, f); } }
        }
        ultimoMesConEntrada = mes;
    }

    /// LEGADO: el contrato ya no guarda capital. Siempre revierte.
    function stake(address, uint256, uint40, bool) external pure returns (uint256) { revert Retirado(); }

    /* ═══════════ v2: participación y cobro ═══════════ */
    /// Contabilidad acredita cada pago real: la wallet gana peso en el mes en curso.
    function acreditar(address wallet, uint256 usd) external {
        if (msg.sender != contabilidad) revert NoAutorizado();
        if (wallet == address(0) || usd == 0 || bloqueado[wallet]) return;
        uint256 mes = _mes();
        pesoMes[mes][wallet] += usd; totalMes[mes] += usd; pagadoUSDHist[wallet] += usd;
        if (!esParticipante[wallet]) { esParticipante[wallet] = true; participantes.push(wallet); primerMes[wallet] = mes; ultimoMesReclamado[wallet] = _mesAnterior(mes); }
        emit Participacion(wallet, usd, mes);
    }
    /// Cobra todos los meses CERRADOS pendientes (máximo 36 por llamada).
    function reclamarRecompensas() external nonReentrant {
        address w = msg.sender; if (!esParticipante[w]) revert SinFondos();
        uint256 hoy = _mes(); uint256 m = _mesSiguiente(ultimoMesReclamado[w]); uint256 n = tokensRecompensa.length;
        uint256[] memory acum = new uint256[](n); uint256 pasos; uint256 ultimo = ultimoMesReclamado[w];
        while (m < hoy && pasos < 36) {
            uint256 p = pesoMes[m][w]; uint256 tot = totalMes[m];
            if (p > 0 && tot > 0) { for (uint256 i; i < n; i++) { uint256 f = fondoMes[m][tokensRecompensa[i]]; if (f > 0) acum[i] += f * p / tot; } }
            ultimo = m; m = _mesSiguiente(m); pasos++;
        }
        ultimoMesReclamado[w] = ultimo;
        bool algo;
        for (uint256 i; i < n; i++) { uint256 x = acum[i]; if (x == 0) continue; address t = tokensRecompensa[i];
            if (x > deudaToken[t]) x = deudaToken[t]; deudaToken[t] -= x; pagadoA[w][t] += x; algo = true; _enviar(t, w, x); emit RecompensaCobrada(w, t, x, ultimo); }
        if (!algo) revert SinFondos();
    }
    /// Lo que la wallet podría cobrar ahora (meses cerrados), por token.
    function pendienteRecompensas(address w) external view returns (address[] memory tokens, uint256[] memory montos) {
        uint256 n = tokensRecompensa.length; tokens = tokensRecompensa; montos = new uint256[](n);
        if (!esParticipante[w]) return (tokens, montos);
        uint256 hoy = _mes(); uint256 m = _mesSiguiente(ultimoMesReclamado[w]); uint256 pasos;
        while (m < hoy && pasos < 36) { uint256 p = pesoMes[m][w]; uint256 tot = totalMes[m];
            if (p > 0 && tot > 0) { for (uint256 i; i < n; i++) { uint256 f = fondoMes[m][tokens[i]]; if (f > 0) montos[i] += f * p / tot; } }
            m = _mesSiguiente(m); pasos++; }
    }
    /// Estimación de la parte del mes EN CURSO (orientativa: cambia hasta que cierre el mes).
    function estimacionMesActual(address w) external view returns (uint256 mes, uint256 peso, uint256 total, address[] memory tokens, uint256[] memory montos) {
        mes = _mes(); peso = pesoMes[mes][w]; total = totalMes[mes]; tokens = tokensRecompensa; uint256 n = tokens.length; montos = new uint256[](n);
        if (peso > 0 && total > 0) for (uint256 i; i < n; i++) montos[i] = fondoMes[mes][tokens[i]] * peso / total;
    }
    function nParticipantes() external view returns (uint256) { return participantes.length; }
    /// Libro público: wallets participantes con lo pagado a la plataforma y lo cobrado en `token`.
    function libro(address token, uint256 desde, uint256 n) external view returns (address[] memory ws, uint256[] memory usdPagado, uint256[] memory cobrado) {
        uint256 len = participantes.length; if (desde >= len) return (ws, usdPagado, cobrado);
        uint256 fin = desde + n; if (fin > len) fin = len; uint256 k = fin - desde;
        ws = new address[](k); usdPagado = new uint256[](k); cobrado = new uint256[](k);
        for (uint256 i; i < k; i++) { address a = participantes[desde + i]; ws[i] = a; usdPagado[i] = pagadoUSDHist[a]; cobrado[i] = pagadoA[a][token]; }
    }
    function mesActual() external view returns (uint256) { return _mes(); }
    function setOwners(address o1, address o2) external soloAdmin { owner1 = o1; owner2 = o2; emit Config("owners", 0, o1); }
    function setContabilidad(address c) external soloAdmin { contabilidad = c; emit Config("contabilidad", 0, c); }

    function _mes() internal view returns (uint256) {
        uint256 z = block.timestamp / 86400 + 719468; uint256 era = z / 146097; uint256 doe = z - era * 146097;
        uint256 yoe = (doe - doe/1460 + doe/36524 - doe/146096) / 365; uint256 y = yoe + era * 400;
        uint256 doy = doe - (365*yoe + yoe/4 - yoe/100); uint256 mp = (5*doy + 2)/153; uint256 m = mp < 10 ? mp + 3 : mp - 9;
        if (m <= 2) y += 1; return y * 100 + m;
    }
    function _mesSiguiente(uint256 aaaamm) internal pure returns (uint256) { uint256 m = aaaamm % 100; return m >= 12 ? (aaaamm / 100 + 1) * 100 + 1 : aaaamm + 1; }
    function _mesAnterior(uint256 aaaamm) internal pure returns (uint256) { uint256 m = aaaamm % 100; return m <= 1 ? (aaaamm / 100 - 1) * 100 + 12 : aaaamm - 1; }

    function retirarPlataforma(address token, address a, uint256 monto) external soloAdmin nonReentrant {
        if (monto > plataformaAcumulada[token]) revert Limite();
        plataformaAcumulada[token] -= monto; _enviar(token, a, monto);
    }
    function rescatable(address token) public view returns (uint256) {
        uint256 bal = token == address(0) ? address(this).balance : IERC20(token).balanceOf(address(this));
        uint256 reservado = capitalPorToken[token] + plataformaAcumulada[token] + deudaToken[token];
        if (reservado >= prestado[token]) reservado -= prestado[token]; // lo prestado no está en balance
        return bal > reservado ? bal - reservado : 0;
    }
    function rescatar(address token, address a, uint256 monto) external soloAdmin nonReentrant {
        if (monto > rescatable(token)) revert Limite();
        _enviar(token, a, monto);
    }
    function numStakers() external view returns (uint256) { return listaStakers.length; }
    function numTokensRecompensa() external view returns (uint256) { return tokensRecompensa.length; }
    function numAsignaciones() external view returns (uint256) { return asignaciones.length; }
    function numPlazos() external view returns (uint256) { return plazos.length; }
    function primeraVezDe(address a) external view returns (uint40) { return stakers[a].primeraVez; }
    function _altaToken(address t) internal { if (!esTokenRecompensa[t]) { esTokenRecompensa[t] = true; tokensRecompensa.push(t); emit TokenRecompensa(t, true); } }
    function _enviar(address token, address a, uint256 monto) internal {
        if (monto == 0) return;
        if (token == address(0)) { (bool ok, ) = payable(a).call{value: monto}(""); if (!ok) revert SinFondos(); }
        else IERC20(token).safeTransfer(a, monto);
    }
    receive() external payable {}
}
