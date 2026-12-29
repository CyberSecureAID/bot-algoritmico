// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/*═══════════════════════════════════════════════════════════════════════════
  Senales v2.1 — mercado de señales de trading de DecFreedom (BSC · BNB o USDT)
  v2.1 (28 dic 2026): analistas de la CASA. El owner los da de alta sin licencia (son de la plataforma, no tienen
  clave privada) y la parte del analista de cada cobro va a los owners. Storage: solo se añade `esCasa` al final.
  ═══════════════════════════════════════════════════════════════════════════
  Decisiones del dueño (26 y 28 dic 2026). Qué hace, y nada más:

  LICENCIA DEL ANALISTA · 22 USD por SEMESTRE (180 días), múltiplos permitidos.
    Reparto en la misma transacción: 2 USD a quien lo refirió o, si no entró por
    referido, al contrato de STAKING (fondo mensual de quienes pagan servicios);
    20 USD a owner1 y owner2 (10 y 10). Si no hay referido ni staking, esos 2 USD
    van a los owners: el cobro nunca se traba.

  PLANES DEL SEGUIDOR · cada analista fija SUS precios en USD, con mínimos de plataforma:
    plan 0 = una señal suelta (acceso permanente a ESA señal, por su id)   mín. 3 USD
    plan 1 = mensual (30 días, todas sus señales)                          mín. 15 USD
    plan 2 = anual (365 días, todas sus señales)                           mín. 99 USD
    Reparto en la misma transacción, no custodial:
      75 % al analista · 10 % a quien refirió al pagador o, sin referido, al STAKING ·
      15 % owners (7,5 y 7,5). Todo parametrizable por el owner; la plataforma nunca
      más del 30 % (tope grabado en código).

  REFERIDOS · sticky y perpetuos: se fijan una vez (la primera vez que la wallet paga
    con un referidor válido), sin auto referido, y cobran en cada pago futuro.

  MONEDA · BNB (address(0)) o USDT de BSC, al cambio del OraculoPrecios. El staking
    recibe su parte por depositarRecompensaBNB / depositarRecompensa (lo único que
    entra en su fondo mensual).

  CONTABILIDAD · reporta el USD BRUTO del pago (para que el pagador pese igual que en
    cualquier otro servicio en las recompensas del staking), con el desglose de lo
    que fue a staking y a owners.

  SELLO · sellarSenal(hash): evento con hash y hora (gas mínimo); ranking verificable.
  OWNERS · dos, cambiables en dos pasos (proponer / aceptar), solo un owner propone.
  PROXY UUPS (OpenZeppelin 5) · upgrade inmediato por el owner, SIN espera de 48 h.
  SIN KEEPER · nadie firma ni custodia: el front lee por RPC, el worker solo LEE.

  Seguridad: pragma fijo, no reentrada, pausa, bloqueo de analista abusivo, envíos
  con gas acotado y saldo retirable de respaldo (nunca traban el pago), tope de alias,
  storage append-only con __gap.
═══════════════════════════════════════════════════════════════════════════*/

import {Initializable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts@5.0.2/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts@5.0.2/token/ERC20/utils/SafeERC20.sol";

interface IOraculoS { function precioUSD(address token) external view returns (uint256); }   // USD por 1 token (18 dec); address(0) = BNB
interface IContabilidadS { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }
interface IStakingS {
    function depositarRecompensaBNB(uint16 bpsAStakers) external payable;
    function depositarRecompensa(address token, uint256 monto, uint16 bpsAStakers) external;
}

contract Senales is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    bytes32 public constant CLAVE_CONT       = keccak256("senales");
    uint256 public constant BPS              = 10000;
    uint256 public constant PLAT_MAX_BPS     = 3000;       // la plataforma (referido/staking + owners) nunca más del 30 %
    uint256 public constant MAX_USD          = 100000e18;  // tope sano de cualquier precio: 100.000 USD
    uint256 public constant DIAS_MES         = 30;
    uint256 public constant DIAS_ANIO        = 365;
    uint256 public constant DIAS_LICENCIA    = 180;        // un semestre
    uint256 public constant MAX_PERIODOS     = 24;         // tope de periodos por transacción
    uint256 public constant MAX_LIC_PERIODOS = 4;          // 4 semestres = 2 años
    uint256 public constant MAX_ALIAS        = 48;
    uint8   public constant PLAN_SENAL = 0; uint8 public constant PLAN_MES = 1; uint8 public constant PLAN_ANIO = 2;

    /*──────── Storage (APPEND ONLY: nunca reordenar ni cambiar tipos) ────────*/
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esOwner;

    address public oraculo;
    address public contabilidad;
    address public staking;
    address public usdt;                                   // única stablecoin aceptada (18 dec en BSC)
    bool    public pausado;

    uint256 public analistaBps;                            // 7500 = 75 % de cada suscripción al analista
    uint256 public refBps;                                 // 1000 = 10 % a referido o staking; el resto (1500) a owners
    uint256 public licenciaUSD;                            // 22 USD por semestre
    uint256 public licenciaRefUSD;                         // 2 USD de la licencia a referido o staking
    uint256[3] public minUSD;                              // mínimos de plataforma por plan (señal, mes, año)

    struct Analista {
        uint256 precioSenalUSD;   // plan 0 (0 = no vende señales sueltas)
        uint256 precioMesUSD;     // plan 1 (>0 siempre: es la marca de "registrado")
        uint256 precioAnioUSD;    // plan 2 (0 = no ofrece anual)
        uint64  desde;
        uint64  licenciaExpira;
        uint32  nSenales;         // señales selladas
        bool    activo;           // el analista puede pausar sus ventas
        bool    bloqueado;        // el owner puede bloquear a un analista abusivo
        string  alias_;
    }
    mapping(address => Analista) public analistas;
    address[] public listaAnalistas;

    mapping(address => mapping(address => uint256)) public expira;                              // analista => suscriptor => vencimiento
    mapping(address => mapping(bytes32 => mapping(address => bool))) public accesoSenal;        // analista => idSenal => suscriptor
    mapping(address => uint256) public nSuscriptores;                                           // histórico de suscriptores distintos
    mapping(address => mapping(address => bool)) private _yaContado;
    mapping(address => mapping(address => uint256)) public ingresoAnalista;                     // analista => token => cobrado
    mapping(address => uint256) public ingresoPlataforma;                                       // token => ingreso owners
    uint256 public pagosTotales;

    mapping(address => address) public referidoDe;                                              // wallet => quién la trajo (una sola vez)
    mapping(address => uint256) public refContar;                                               // referidor => wallets traídas
    mapping(address => mapping(address => uint256)) public ganadoRef;                           // referidor => token => ganado
    mapping(address => mapping(address => uint256)) public saldoRetirable;                      // destino => token => lo que no pudo recibir

    /*── v2.1 (append only) ──*/
    mapping(address => bool) public esCasa;                                                    // analista de la casa: sin licencia, su parte va a los owners
    uint256[29] private __gap;

    /*──────── Eventos ────────*/
    event AnalistaAlta(address indexed analista, uint256 pSenal, uint256 pMes, uint256 pAnio, string alias_);
    event AnalistaCasa(address indexed analista, bool casa);
    event AnalistaPrecios(address indexed analista, uint256 pSenal, uint256 pMes, uint256 pAnio);
    event AnalistaPerfil(address indexed analista, string alias_);
    event AnalistaActivo(address indexed analista, bool activo);
    event AnalistaBloqueado(address indexed analista, bool bloqueado);
    event LicenciaPagada(address indexed analista, address token, uint256 periodos, uint256 pagado, uint256 expira);
    event Suscripcion(address indexed suscriptor, address indexed analista, uint8 plan, bytes32 idSenal, address token, uint256 periodos, uint256 pagado, uint256 expira);
    event Repartido(address indexed pagador, address indexed analista, address token, uint256 aAnalista, uint256 aReferido, uint256 aStaking, uint256 aOwners);
    event SenalSellada(address indexed analista, uint256 indexed id, bytes32 hash, uint64 cuando);
    event ReferidoFijado(address indexed wallet, address indexed referidor);
    event OwnerPropuesto(uint8 indexed cual, address propuesto);
    event OwnerCambiado(uint8 indexed cual, address anterior, address nuevo);
    event Conexion(string cual, address direccion);
    event Reparto(uint256 analistaBps, uint256 refBps);
    event Minimos(uint256 senal, uint256 mes, uint256 anio);
    event LicenciaPrecio(uint256 licenciaUSD, uint256 refUSD);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, address token, uint256 monto);

    /*──────── Errores ────────*/
    error NoAutorizado(); error Params(); error Pausado(); error NoAnalista(); error PrecioRango();
    error Oraculo(); error PagoInsuf(); error Inactivo(); error Cantidad(); error YaRegistrado();
    error LicenciaVencida(); error Token(); error PlanNoDisponible();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _owner1, address _owner2, address _oraculo, address _contabilidad, address _staking, address _usdt) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _oraculo == address(0)) revert Params();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        owner1 = _owner1; owner2 = _owner2;
        esOwner[_owner1] = true; esOwner[_owner2] = true;
        oraculo = _oraculo; contabilidad = _contabilidad; staking = _staking; usdt = _usdt;
        analistaBps = 7500; refBps = 1000;
        licenciaUSD = 22e18; licenciaRefUSD = 2e18;
        minUSD = [uint256(3e18), 15e18, 99e18];
        emit OwnerCambiado(1, address(0), _owner1);
        emit OwnerCambiado(2, address(0), _owner2);
    }

    function _authorizeUpgrade(address) internal override soloOwner {}

    /*═══════════ Analistas ═══════════*/

    /** Alta: paga la licencia (`semestres` x 22 USD) en `token` (0 = BNB, o USDT) y fija precios y alias.
        `referidor` = quien lo invitó (0x0 si no). pMes obligatorio; pSenal/pAnio en 0 = plan no ofrecido. */
    function registrarAnalista(uint256 pSenal, uint256 pMes, uint256 pAnio, string calldata alias_, uint256 semestres, address token, address referidor)
        external payable activo nonReentrant
    {
        Analista storage a = analistas[msg.sender];
        if (a.precioMesUSD != 0) revert YaRegistrado();
        _validarPrecios(pSenal, pMes, pAnio);
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        _fijarRef(msg.sender, referidor);
        if (semestres == 0 || semestres > MAX_LIC_PERIODOS) revert Cantidad();
        a.desde = uint64(block.timestamp);
        a.licenciaExpira = uint64(block.timestamp + DIAS_LICENCIA * semestres * 86400);
        a.precioSenalUSD = pSenal; a.precioMesUSD = pMes; a.precioAnioUSD = pAnio; a.activo = true; a.alias_ = alias_;
        listaAnalistas.push(msg.sender);
        emit AnalistaAlta(msg.sender, pSenal, pMes, pAnio, alias_);
        _cobrarLicencia(a.licenciaExpira, semestres, token);
    }

    /** v2.1 · Alta de analistas de la CASA (solo owner, en lote). Sin licencia (no caduca), activos, y en cada cobro la
        parte del analista va a los owners. Las direcciones son identificadores sin clave: nunca reciben fondos. */
    function registrarAnalistasCasa(address[] calldata dirs, uint256[3][] calldata precios, string[] calldata alias_) external soloOwner {
        uint256 n = dirs.length; if (n == 0 || precios.length != n || alias_.length != n) revert Params();
        for (uint256 i = 0; i < n; i++) {
            address d = dirs[i]; if (d == address(0)) revert Params();
            Analista storage a = analistas[d];
            if (a.precioMesUSD != 0) revert YaRegistrado();
            _validarPrecios(precios[i][0], precios[i][1], precios[i][2]);
            uint256 la = bytes(alias_[i]).length; if (la == 0 || la > MAX_ALIAS) revert Params();
            a.desde = uint64(block.timestamp);
            a.licenciaExpira = type(uint64).max;
            a.precioSenalUSD = precios[i][0]; a.precioMesUSD = precios[i][1]; a.precioAnioUSD = precios[i][2]; a.activo = true; a.alias_ = alias_[i];
            esCasa[d] = true;
            listaAnalistas.push(d);
            emit AnalistaAlta(d, precios[i][0], precios[i][1], precios[i][2], alias_[i]);
            emit AnalistaCasa(d, true);
        }
    }
    /** v2.1 · El owner ajusta precios, alias o pausa de un analista de la casa (no tiene clave propia). */
    function setAnalistaCasa(address analista, uint256 pSenal, uint256 pMes, uint256 pAnio, string calldata alias_, bool activo_) external soloOwner {
        if (!esCasa[analista]) revert NoAnalista();
        _validarPrecios(pSenal, pMes, pAnio);
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        Analista storage a = analistas[analista];
        a.precioSenalUSD = pSenal; a.precioMesUSD = pMes; a.precioAnioUSD = pAnio; a.alias_ = alias_; a.activo = activo_;
        emit AnalistaPrecios(analista, pSenal, pMes, pAnio);
        emit AnalistaPerfil(analista, alias_);
        emit AnalistaActivo(analista, activo_);
    }

    /** Renovar/extender la licencia: suma semestres al vencimiento actual (o a hoy si ya venció). */
    function renovarLicencia(uint256 semestres, address token, address referidor) external payable activo nonReentrant {
        Analista storage a = analistas[msg.sender];
        if (a.precioMesUSD == 0) revert NoAnalista();
        if (semestres == 0 || semestres > MAX_LIC_PERIODOS) revert Cantidad();
        _fijarRef(msg.sender, referidor);
        uint256 base = a.licenciaExpira; if (base < block.timestamp) base = block.timestamp;
        a.licenciaExpira = uint64(base + DIAS_LICENCIA * semestres * 86400);
        _cobrarLicencia(a.licenciaExpira, semestres, token);
    }

    function setPreciosAnalista(uint256 pSenal, uint256 pMes, uint256 pAnio) external {
        if (analistas[msg.sender].precioMesUSD == 0) revert NoAnalista();
        _validarPrecios(pSenal, pMes, pAnio);
        Analista storage a = analistas[msg.sender];
        a.precioSenalUSD = pSenal; a.precioMesUSD = pMes; a.precioAnioUSD = pAnio;
        emit AnalistaPrecios(msg.sender, pSenal, pMes, pAnio);
    }
    function setPerfil(string calldata alias_) external {
        if (analistas[msg.sender].precioMesUSD == 0) revert NoAnalista();
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        analistas[msg.sender].alias_ = alias_;
        emit AnalistaPerfil(msg.sender, alias_);
    }
    function setActivoAnalista(bool v) external {
        if (analistas[msg.sender].precioMesUSD == 0) revert NoAnalista();
        analistas[msg.sender].activo = v;
        emit AnalistaActivo(msg.sender, v);
    }

    /** Sello de una señal: evento con hash y hora. Requiere licencia vigente. Devuelve el id correlativo. */
    function sellarSenal(bytes32 hash) external returns (uint256 id) {
        Analista storage a = analistas[msg.sender];
        if (a.precioMesUSD == 0) revert NoAnalista();
        if (a.bloqueado || !a.activo) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();
        id = a.nSenales;
        unchecked { a.nSenales = uint32(id + 1); }
        emit SenalSellada(msg.sender, id, hash, uint64(block.timestamp));
    }

    function _validarPrecios(uint256 pSenal, uint256 pMes, uint256 pAnio) internal view {
        if (pMes < minUSD[PLAN_MES] || pMes > MAX_USD) revert PrecioRango();
        if (pSenal != 0 && (pSenal < minUSD[PLAN_SENAL] || pSenal > MAX_USD)) revert PrecioRango();
        if (pAnio != 0 && (pAnio < minUSD[PLAN_ANIO] || pAnio > MAX_USD)) revert PrecioRango();
    }

    /*═══════════ Referidos ═══════════*/

    /** Fija el referidor de quien llama sin pagar nada (p. ej. al entrar por un enlace). Una sola vez. */
    function registrarReferido(address referidor) external { _fijarRef(msg.sender, referidor); }

    function _fijarRef(address wallet, address referidor) internal {
        if (referidoDe[wallet] != address(0)) return;
        if (referidor == address(0) || referidor == wallet) return;
        referidoDe[wallet] = referidor;
        unchecked { refContar[referidor] += 1; }
        emit ReferidoFijado(wallet, referidor);
    }

    /*═══════════ Lecturas ═══════════*/

    function numAnalistas() external view returns (uint256) { return listaAnalistas.length; }
    function esAnalista(address a) public view returns (bool) { return analistas[a].precioMesUSD != 0; }
    function licenciaValida(address a) public view returns (bool) { return analistas[a].licenciaExpira > block.timestamp; }
    function diasLicencia(address a) external view returns (uint256) {
        uint256 e = analistas[a].licenciaExpira;
        return e > block.timestamp ? (e - block.timestamp + 86399) / 86400 : 0;
    }
    function preciosDe(address a) external view returns (uint256 pSenal, uint256 pMes, uint256 pAnio) {
        Analista storage x = analistas[a]; return (x.precioSenalUSD, x.precioMesUSD, x.precioAnioUSD);
    }

    /** USD (18 dec) del plan de un analista. 0 si no lo ofrece o no existe. */
    function precioPlanUSD(address analista, uint8 plan) public view returns (uint256) {
        Analista storage a = analistas[analista];
        if (plan == PLAN_SENAL) return a.precioSenalUSD;
        if (plan == PLAN_MES)   return a.precioMesUSD;
        if (plan == PLAN_ANIO)  return a.precioAnioUSD;
        return 0;
    }
    /** Precio de UN periodo del plan en unidades del token (wei de BNB si token = 0). 0 si no cotiza o no se ofrece. */
    function precioPlanToken(address analista, uint8 plan, address token) public view returns (uint256) {
        return _cotizarView(precioPlanUSD(analista, plan), token);
    }
    /** Precio de UN semestre de licencia en unidades del token. */
    function precioLicenciaToken(address token) public view returns (uint256) { return _cotizarView(licenciaUSD, token); }
    /* compatibilidad con el front anterior (BNB) */
    function precioWei(address analista) external view returns (uint256) { return precioPlanToken(analista, PLAN_MES, address(0)); }
    function precioLicenciaWei() external view returns (uint256) { return precioLicenciaToken(address(0)); }

    /** ¿Puede ver AHORA todas las señales del analista (plan mensual/anual vigente)? El analista y los owners siempre. */
    function tieneAcceso(address suscriptor, address analista) public view returns (bool) {
        if (suscriptor == analista || esOwner[suscriptor]) return true;
        return expira[analista][suscriptor] > block.timestamp;
    }
    /** ¿Puede ver ESA señal (plan vigente o señal suelta comprada)? */
    function tieneAccesoSenal(address suscriptor, address analista, bytes32 idSenal) external view returns (bool) {
        return tieneAcceso(suscriptor, analista) || accesoSenal[analista][idSenal][suscriptor];
    }
    function segundosRestantes(address suscriptor, address analista) public view returns (uint256) {
        uint256 e = expira[analista][suscriptor];
        return e > block.timestamp ? e - block.timestamp : 0;
    }
    function diasRestantes(address suscriptor, address analista) external view returns (uint256) {
        uint256 s = segundosRestantes(suscriptor, analista);
        return s == 0 ? 0 : (s + 86399) / 86400;
    }

    /** Página del libro de analistas para el front (tupla por analista). */
    struct Ficha { address addr; uint256 pSenal; uint256 pMes; uint256 pAnio; uint256 subs; uint32 senales; bool activa; string alias_; }
    function pagina(uint256 desde, uint256 n) external view returns (Ficha[] memory f) {
        uint256 len = listaAnalistas.length;
        if (desde >= len) return f;
        uint256 fin = desde + n; if (fin > len) fin = len;
        f = new Ficha[](fin - desde);
        for (uint256 i; i < f.length; i++) {
            address w = listaAnalistas[desde + i]; Analista storage a = analistas[w];
            f[i] = Ficha(w, a.precioSenalUSD, a.precioMesUSD, a.precioAnioUSD, nSuscriptores[w], a.nSenales,
                         a.activo && !a.bloqueado && a.licenciaExpira > block.timestamp, a.alias_);
        }
    }

    /*═══════════ Cobro: suscripción y señal suelta ═══════════*/

    /** Plan 1 (mensual) o 2 (anual), `periodos` veces, pagando en `token` (0 = BNB con msg.value; USDT con approve previo). */
    function suscribir(address analista, uint8 plan, uint256 periodos, address token, address referidor) external payable activo nonReentrant {
        if (plan != PLAN_MES && plan != PLAN_ANIO) revert Params();
        if (periodos == 0 || periodos > MAX_PERIODOS) revert Cantidad();
        _preCobroSub(analista);
        uint256 unit = precioPlanToken(analista, plan, token);
        if (unit == 0) revert PlanNoDisponible();
        uint256 cobro = unit * periodos;
        _fijarRef(msg.sender, referidor);

        uint256 base = expira[analista][msg.sender]; if (base < block.timestamp) base = block.timestamp;
        uint256 nuevo = base + (plan == PLAN_MES ? DIAS_MES : DIAS_ANIO) * periodos * 86400;
        expira[analista][msg.sender] = nuevo;
        _contarSub(analista);

        _cobrarYRepartir(analista, plan, bytes32(0), token, periodos, cobro, nuevo);
    }

    /** Señal suelta: acceso permanente a la señal `idSenal` de ese analista (plan 0). */
    function comprarSenal(address analista, bytes32 idSenal, address token, address referidor) external payable activo nonReentrant {
        if (idSenal == bytes32(0)) revert Params();
        _preCobroSub(analista);
        uint256 cobro = precioPlanToken(analista, PLAN_SENAL, token);
        if (cobro == 0) revert PlanNoDisponible();
        _fijarRef(msg.sender, referidor);
        accesoSenal[analista][idSenal][msg.sender] = true;
        _contarSub(analista);
        _cobrarYRepartir(analista, PLAN_SENAL, idSenal, token, 1, cobro, 0);
    }

    function _preCobroSub(address analista) internal view {
        Analista storage a = analistas[analista];
        if (a.precioMesUSD == 0) revert NoAnalista();
        if (!a.activo || a.bloqueado) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();   // sala sin licencia: no se vende
        if (analista == msg.sender) revert Params();
    }
    function _contarSub(address analista) internal {
        if (!_yaContado[analista][msg.sender]) { _yaContado[analista][msg.sender] = true; unchecked { nSuscriptores[analista] += 1; } }
    }

    /** Recibe el pago y reparte: analista / referido-o-staking / owners. */
    function _cobrarYRepartir(address analista, uint8 plan, bytes32 idSenal, address token, uint256 periodos, uint256 cobro, uint256 nuevo) internal {
        _recibir(token, cobro);
        emit Suscripcion(msg.sender, analista, plan, idSenal, token, periodos, cobro, nuevo);
        unchecked { pagosTotales += periodos; }
        _repartirSub(analista, token, cobro);
        _devolverPico(token, cobro);
    }
    function _repartirSub(address analista, address token, uint256 cobro) internal {
        uint256 aAna = cobro * analistaBps / BPS;
        uint256 aRef = cobro * refBps / BPS;
        uint256 aOwn = cobro - aAna - aRef;
        if (esCasa[analista]) { aOwn += aAna; aAna = 0; }   // v2.1: analista de la casa → su parte es de la plataforma
        (uint256 pagadoRef, uint256 aStk, uint256 sobrante) = _refOStaking(msg.sender, token, aRef);
        aOwn += sobrante;
        unchecked { ingresoAnalista[analista][token] += aAna; ingresoPlataforma[token] += aOwn; }
        _enviar(token, analista, aAna);
        _pagarOwners(token, aOwn);
        emit Repartido(msg.sender, analista, token, aAna, pagadoRef, aStk, aOwn);
        _reportar(msg.sender, token, cobro, aStk, aOwn);
    }

    /*═══════════ Cobro: licencia ═══════════*/

    function _cobrarLicencia(uint256 expiraLic, uint256 semestres, address token) internal {
        uint256 unit = precioLicenciaToken(token);
        if (unit == 0) revert Oraculo();
        uint256 cobro = unit * semestres;
        _recibir(token, cobro);
        emit LicenciaPagada(msg.sender, token, semestres, cobro, expiraLic);
        unchecked { pagosTotales += semestres; }
        _repartirLic(token, cobro);
        _devolverPico(token, cobro);
    }
    function _repartirLic(address token, uint256 cobro) internal {
        uint256 refParte = cobro * licenciaRefUSD / licenciaUSD;
        (uint256 pagadoRef, uint256 aStk, uint256 sobrante) = _refOStaking(msg.sender, token, refParte);
        uint256 aOwners = cobro - refParte + sobrante;
        unchecked { ingresoPlataforma[token] += aOwners; }
        _pagarOwners(token, aOwners);
        emit Repartido(msg.sender, address(0), token, 0, pagadoRef, aStk, aOwners);
        _reportar(msg.sender, token, cobro, aStk, aOwners);
    }

    /*═══════════ Motor de pagos ═══════════*/

    /** La parte de referido va al referidor del pagador; si no tiene, al staking (por depósito de recompensa).
        Devuelve (pagado al referido, depositado en staking, lo que no se pudo colocar y va a owners). */
    function _refOStaking(address pagador, address token, uint256 monto) internal returns (uint256 pagadoRef, uint256 aStk, uint256 sobrante) {
        if (monto == 0) return (0, 0, 0);
        address ref = referidoDe[pagador];
        if (ref != address(0)) {
            _enviar(token, ref, monto);
            unchecked { ganadoRef[ref][token] += monto; }
            return (monto, 0, 0);
        }
        if (staking != address(0)) {
            if (token == address(0)) {
                (bool ok,) = staking.call{value: monto, gas: 300000}(abi.encodeWithSelector(IStakingS.depositarRecompensaBNB.selector, uint16(BPS)));
                if (ok) return (0, monto, 0);
            } else {
                IERC20(token).forceApprove(staking, monto);
                try IStakingS(staking).depositarRecompensa{gas: 300000}(token, monto, uint16(BPS)) { return (0, monto, 0); } catch {}
                IERC20(token).forceApprove(staking, 0);
            }
        }
        return (0, 0, monto);   // sin referido ni staking que acepte: a owners (el cobro no se traba)
    }

    function _recibir(address token, uint256 cobro) internal {
        if (token == address(0)) { if (msg.value < cobro) revert PagoInsuf(); return; }
        if (token != usdt || usdt == address(0)) revert Token();
        if (msg.value != 0) revert Params();
        uint256 antes = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), cobro);
        if (IERC20(token).balanceOf(address(this)) - antes < cobro) revert PagoInsuf();   // sin fee-on-transfer
    }
    function _devolverPico(address token, uint256 cobro) internal {
        if (token == address(0) && msg.value > cobro) _enviar(address(0), msg.sender, msg.value - cobro);
    }
    function _pagarOwners(address token, uint256 monto) internal {
        uint256 o1 = monto / 2;
        _enviar(token, owner1, o1);
        _enviar(token, owner2, monto - o1);
    }
    /** Envío que nunca revierte el flujo: si el destino no puede recibir, queda retirable. */
    function _enviar(address token, address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        if (token == address(0)) {
            (bool ok,) = payable(a).call{value: m, gas: 30000}("");
            if (!ok) saldoRetirable[a][token] += m;
        } else {
            try IERC20(token).transfer(a, m) returns (bool ok) { if (!ok) saldoRetirable[a][token] += m; }
            catch { saldoRetirable[a][token] += m; }
        }
    }
    function retirar(address token) external nonReentrant {
        uint256 m = saldoRetirable[msg.sender][token];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender][token] = 0;
        if (token == address(0)) { (bool ok,) = payable(msg.sender).call{value: m}(""); require(ok, "retiro"); }
        else IERC20(token).safeTransfer(msg.sender, m);
        emit Retiro(msg.sender, token, m);
    }

    /** Contabilidad: USD bruto del pago (peso del pagador en recompensas) y desglose staking / owners. Nunca traba el cobro. */
    function _reportar(address wallet, address token, uint256 bruto, uint256 aStk, uint256 aOwn) internal {
        if (contabilidad == address(0)) return;
        uint256 p;
        try IOraculoS(oraculo).precioUSD(token) returns (uint256 x) { p = x; } catch { return; }
        if (p == 0) return;
        try IContabilidadS(contabilidad).reportar(wallet, CLAVE_CONT, bruto * p / 1e18, aStk * p / 1e18, aOwn * p / 1e18) {} catch {}
    }

    function _cotizarView(uint256 usd, address token) internal view returns (uint256) {
        if (usd == 0 || oraculo == address(0)) return 0;
        if (token != address(0) && (token != usdt || usdt == address(0))) return 0;
        try IOraculoS(oraculo).precioUSD(token) returns (uint256 p) {
            if (p == 0) return 0;
            return usd * 1e18 / p;
        } catch { return 0; }
    }

    /*═══════════ Administración (solo owners, efecto inmediato) ═══════════*/
    function setReparto(uint256 _analistaBps, uint256 _refBps) external soloOwner {
        if (_analistaBps + _refBps > BPS || BPS - _analistaBps > PLAT_MAX_BPS) revert Params();
        analistaBps = _analistaBps; refBps = _refBps; emit Reparto(_analistaBps, _refBps);
    }
    function setMinimos(uint256 senal, uint256 mes, uint256 anio) external soloOwner {
        if (mes == 0 || mes > MAX_USD || senal > MAX_USD || anio > MAX_USD) revert Params();
        minUSD = [senal, mes, anio]; emit Minimos(senal, mes, anio);
    }
    function setLicencia(uint256 _licenciaUSD, uint256 _refUSD) external soloOwner {
        if (_licenciaUSD == 0 || _licenciaUSD > MAX_USD || _refUSD > _licenciaUSD) revert Params();
        licenciaUSD = _licenciaUSD; licenciaRefUSD = _refUSD; emit LicenciaPrecio(_licenciaUSD, _refUSD);
    }
    function setStaking(address a) external soloOwner { staking = a; emit Conexion("staking", a); }
    function setOraculo(address a) external soloOwner { if (a == address(0)) revert Params(); oraculo = a; emit Conexion("oraculo", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit Conexion("contabilidad", a); }
    function setUsdt(address a) external soloOwner { usdt = a; emit Conexion("usdt", a); }
    function setPausa(bool p) external soloOwner { pausado = p; emit Pausa(p); }
    function setAnalistaBloqueado(address analista, bool v) external soloOwner { analistas[analista].bloqueado = v; emit AnalistaBloqueado(analista, v); }

    function proponerOwner(uint8 cual, address propuesto) external soloOwner {
        if (propuesto == address(0) || (cual != 1 && cual != 2)) revert Params();
        if (cual == 1) owner1Propuesto = propuesto; else owner2Propuesto = propuesto;
        emit OwnerPropuesto(cual, propuesto);
    }
    function aceptarOwner(uint8 cual) external {
        if (cual == 1) {
            if (msg.sender != owner1Propuesto) revert NoAutorizado();
            address ant = owner1; owner1 = msg.sender; owner1Propuesto = address(0);
            if (ant != owner2) esOwner[ant] = false; esOwner[msg.sender] = true;
            emit OwnerCambiado(1, ant, msg.sender);
        } else if (cual == 2) {
            if (msg.sender != owner2Propuesto) revert NoAutorizado();
            address ant = owner2; owner2 = msg.sender; owner2Propuesto = address(0);
            if (ant != owner1) esOwner[ant] = false; esOwner[msg.sender] = true;
            emit OwnerCambiado(2, ant, msg.sender);
        } else revert Params();
    }

    receive() external payable {}
}
