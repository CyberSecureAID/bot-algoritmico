// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/*═══════════════════════════════════════════════════════════════════════════
  Senales — mercado de señales de trading de DecFreedom (BSC, BNB)
  ═══════════════════════════════════════════════════════════════════════════
  Qué hace (y nada más):
  · Para dar de alta como ANALISTA hay que pagar una LICENCIA: 22 USD por SEMESTRE
    (180 días), convertidos a BNB por el OraculoPrecios. Se puede pagar varios
    semestres de golpe (múltiplos). Reparto de la licencia EN LA MISMA TRANSACCIÓN:
        · 2 USD (la parte `licenciaRefUSD`): si el analista entró por un enlace de
          REFERIDO, van a quien lo refirió; si no, van al contrato de STAKING. Si no
          hay referido NI staking fijado, esa parte se suma a los owners (no se traba).
        · 20 USD restantes: owner1 y owner2 al 50% (10 y 10).
    El analista fija SU propio precio mensual en USD (mínimo 1 USD) y lo cambia cuando
    quiere. La plataforma NO avala sus señales: lo deja claro el alta y el aviso.
  · Un usuario se SUSCRIBE a un analista pagando en BNB. 30 días; renovar suma días;
    múltiplos compran varios periodos. Reparto EN LA MISMA TRANSACCIÓN, no custodial:
        75% al analista al instante, 25% a la plataforma (owner1/owner2 50/50).
  · tieneAcceso(suscriptor, analista) es la pregunta del front: con acceso, el worker
    de lectura le entrega la señal completa; sin acceso, solo ve la tarjeta recortada.
  · Sin licencia vigente un analista no puede sellar señales ni recibir nuevas subs
    (sus suscriptores actuales conservan su acceso ya pagado hasta que venza).
  · SELLO on-chain opcional: sellarSenal() solo emite un evento (hash + hora, gas
    mínimo). Así el ranking de aciertos es verificable.
  · Libro público: lista de analistas, nº de suscriptores e ingresos por analista.
  · Conectado a Contabilidad: reporta SOLO lo que es ingreso de la plataforma (el 25%
    de las subs y los 20 USD de owners de cada licencia). La parte del analista y la
    parte de referido/staking NO son ingreso de la plataforma y no se reportan.
  · Owners cambiables: solo un owner propone, y únicamente el propuesto acepta.
  · Proxy UUPS (OpenZeppelin 5): actualizable por el owner SIN espera de 48 h.
  · Sin keeper, sin backend que maneje dinero: el front lee por RPC y el worker de
    señales solo LEE (nunca ejecuta ni custodia).

  Seguridad: pragma fijo, no reentrada, pausa de emergencia, envíos con gas acotado
  y saldo retirable de respaldo, tope de comisión de plataforma en el código (30%),
  tope de longitud de alias, storage append-only con __gap. El contrato nunca retiene
  BNB salvo lo que un destinatario no haya podido recibir (saldoRetirable).
═══════════════════════════════════════════════════════════════════════════*/

import {Initializable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/utils/ReentrancyGuardUpgradeable.sol";

interface IOraculoS { function precioUSD(address token) external view returns (uint256); }   // USD por 1 BNB (18 dec) con address(0)
interface IContabilidadS { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }

contract Senales is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {

    bytes32 public constant CLAVE_CONT      = keccak256("senales");
    uint256 public constant BPS             = 10000;
    uint256 public constant PLAT_MAX_BPS    = 3000;      // la plataforma nunca más del 30% en el código
    uint256 public constant MIN_USD         = 1e18;      // precio mínimo de un analista: 1 USD
    uint256 public constant MAX_USD         = 100000e18; // tope sano: 100.000 USD
    uint256 public constant DIAS            = 30;        // periodo de suscripción
    uint256 public constant DIAS_LICENCIA   = 180;       // licencia: medio año (6 meses)
    uint256 public constant MAX_PERIODOS    = 24;        // tope subs por transacción (24 meses)
    uint256 public constant MAX_LIC_PERIODOS= 4;         // tope licencia por transacción (4 semestres = 2 años)
    uint256 public constant MAX_ALIAS       = 48;        // tope de longitud del alias (bytes)

    /*──────── Storage (APPEND ONLY: nunca reordenar ni cambiar tipos) ────────*/
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esOwner;

    address public oraculo;
    address public contabilidad;
    bool    public pausado;
    uint256 public plataformaBps;                     // parte de la plataforma en las subs (2500 = 25%)

    struct Analista {
        uint256 precioUSD;        // precio mensual en USD (18 dec). 0 = no registrado
        uint64  desde;            // alta
        uint64  licenciaExpira;   // vencimiento de la licencia (timestamp)
        uint32  nSenales;         // señales selladas (contador)
        bool    activo;           // el analista puede pausar sus ventas
        bool    bloqueado;        // el owner puede bloquear a un analista abusivo
        string  alias_;           // nombre visible que elige el analista
    }
    mapping(address => Analista) public analistas;
    address[] public listaAnalistas;

    // analista => suscriptor => vencimiento (timestamp)
    mapping(address => mapping(address => uint256)) public expira;
    mapping(address => uint256) public ingresoAnalistaBNB;   // BNB que se ha llevado el analista
    mapping(address => uint256) public nSuscriptores;        // nº de suscriptores distintos (histórico)
    mapping(address => mapping(address => bool)) private _yaContado;

    mapping(address => uint256) public saldoRetirable;       // BNB que un destinatario no pudo recibir
    uint256 public ingresoPlataformaBNB;                     // ingreso de la plataforma (estadística)
    uint256 public pagosTotales;                             // nº de cobros (estadística)

    // --- añadido al endurecer (licencia + staking); append-only ---
    address public staking;                                  // contrato de staking (destino del referido si no hubo referido)
    uint256 public licenciaUSD;                              // precio de la licencia (18 dec) = 22 USD
    uint256 public licenciaRefUSD;                           // parte de referido/staking (18 dec) = 2 USD

    uint256[37] private __gap;

    /*──────── Eventos ────────*/
    event AnalistaAlta(address indexed analista, uint256 precioUSD, string alias_);
    event AnalistaPrecio(address indexed analista, uint256 precioUSD);
    event AnalistaPerfil(address indexed analista, string alias_);
    event AnalistaActivo(address indexed analista, bool activo);
    event AnalistaBloqueado(address indexed analista, bool bloqueado);
    event LicenciaPagada(address indexed analista, uint256 periodos, uint256 pagadoWei, uint256 aReferido, uint256 aOwners, address destinoRef, uint256 expira);
    event Suscripcion(address indexed suscriptor, address indexed analista, uint256 periodos, uint256 pagadoWei, uint256 aAnalista, uint256 aPlataforma, uint256 expira);
    event SenalSellada(address indexed analista, uint256 indexed id, bytes32 hash, uint64 cuando);
    event Reparto(address indexed analista, uint256 aAnalista, uint256 aOwner1, uint256 aOwner2);
    event OwnerPropuesto(uint8 indexed cual, address propuesto);
    event OwnerCambiado(uint8 indexed cual, address anterior, address nuevo);
    event Conexion(string cual, address direccion);
    event PlataformaBps(uint256 bps);
    event LicenciaPrecio(uint256 licenciaUSD, uint256 refUSD);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);

    /*──────── Errores ────────*/
    error NoAutorizado(); error Params(); error Pausado(); error NoAnalista();
    error PrecioRango(); error Oraculo(); error PagoInsuf(); error Inactivo(); error Cantidad();
    error YaRegistrado(); error LicenciaVencida();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _owner1, address _owner2, address _oraculo, address _contabilidad) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _oraculo == address(0)) revert Params();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        owner1 = _owner1; owner2 = _owner2;
        esOwner[_owner1] = true; esOwner[_owner2] = true;
        oraculo = _oraculo; contabilidad = _contabilidad;
        plataformaBps  = 2500;                        // 25% plataforma / 75% analista
        licenciaUSD    = 22e18;                        // 22 USD / semestre
        licenciaRefUSD = 2e18;                         // 2 USD a referido o staking
        emit OwnerCambiado(1, address(0), _owner1);
        emit OwnerCambiado(2, address(0), _owner2);
    }

    function _authorizeUpgrade(address) internal override soloOwner {}

    /*═══════════ Analistas ═══════════*/

    /** Alta de analista: paga la LICENCIA (22 USD/semestre) y fija su precio mensual (USD, 18 dec)
        y su nombre visible. `referido` = quien lo invitó (0x0 si no entró por un enlace de referido). */
    function registrarAnalista(uint256 precioUSD, string calldata alias_, address referido) external payable activo nonReentrant {
        if (precioUSD < MIN_USD || precioUSD > MAX_USD) revert PrecioRango();
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        Analista storage a = analistas[msg.sender];
        if (a.precioUSD != 0) revert YaRegistrado();              // ya registrado: usar renovarLicencia
        (uint256 nper, uint256 cobro) = _calcLicencia();
        a.desde = uint64(block.timestamp);
        a.licenciaExpira = uint64(block.timestamp + DIAS_LICENCIA * nper * 86400);
        a.precioUSD = precioUSD; a.activo = true; a.alias_ = alias_;
        listaAnalistas.push(msg.sender);
        emit AnalistaAlta(msg.sender, precioUSD, alias_);
        _finLicencia(a.licenciaExpira, cobro, nper, referido);
    }

    /** Renovar/extender la licencia. Suma semestres al vencimiento actual. */
    function renovarLicencia(address referido) external payable activo nonReentrant {
        Analista storage a = analistas[msg.sender];
        if (a.precioUSD == 0) revert NoAnalista();
        (uint256 nper, uint256 cobro) = _calcLicencia();
        uint256 base = a.licenciaExpira; if (base < block.timestamp) base = block.timestamp;
        a.licenciaExpira = uint64(base + DIAS_LICENCIA * nper * 86400);
        _finLicencia(a.licenciaExpira, cobro, nper, referido);
    }

    function setPrecioAnalista(uint256 precioUSD) external {
        if (analistas[msg.sender].precioUSD == 0) revert NoAnalista();
        if (precioUSD < MIN_USD || precioUSD > MAX_USD) revert PrecioRango();
        analistas[msg.sender].precioUSD = precioUSD;
        emit AnalistaPrecio(msg.sender, precioUSD);
    }
    function setPerfil(string calldata alias_) external {
        if (analistas[msg.sender].precioUSD == 0) revert NoAnalista();
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        analistas[msg.sender].alias_ = alias_;
        emit AnalistaPerfil(msg.sender, alias_);
    }
    function setActivoAnalista(bool v) external {
        if (analistas[msg.sender].precioUSD == 0) revert NoAnalista();
        analistas[msg.sender].activo = v;
        emit AnalistaActivo(msg.sender, v);
    }

    /** Sello de una señal: solo emite un evento con el hash y la hora (gas mínimo).
        Requiere licencia vigente. `hash` = keccak256 del contenido de la señal que guarda el front. */
    function sellarSenal(bytes32 hash) external returns (uint256 id) {
        Analista storage a = analistas[msg.sender];
        if (a.precioUSD == 0) revert NoAnalista();
        if (a.bloqueado || !a.activo) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();
        id = a.nSenales;
        unchecked { a.nSenales = uint32(id + 1); }
        emit SenalSellada(msg.sender, id, hash, uint64(block.timestamp));
    }

    /*═══════════ Lecturas ═══════════*/

    function numAnalistas() external view returns (uint256) { return listaAnalistas.length; }
    function esAnalista(address a) public view returns (bool) { return analistas[a].precioUSD != 0; }
    function licenciaValida(address a) public view returns (bool) { return analistas[a].licenciaExpira > block.timestamp; }
    function diasLicencia(address a) external view returns (uint256) {
        uint256 e = analistas[a].licenciaExpira;
        return e > block.timestamp ? (e - block.timestamp + 86399) / 86400 : 0;
    }

    /** Precio de la licencia en wei de BNB, al cambio del oráculo. 0 si no cotiza. */
    function precioLicenciaWei() public view returns (uint256) {
        if (oraculo == address(0)) return 0;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) {
            if (p == 0) return 0;
            return licenciaUSD * 1e18 / p;
        } catch { return 0; }
    }

    /** Precio mensual del analista en wei de BNB, al cambio del oráculo. 0 si no cotiza o no existe. */
    function precioWei(address analista) public view returns (uint256) {
        uint256 usd = analistas[analista].precioUSD;
        if (usd == 0 || oraculo == address(0)) return 0;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) {
            if (p == 0) return 0;
            return usd * 1e18 / p;
        } catch { return 0; }
    }

    /** ¿Puede el suscriptor ver AHORA las señales de ese analista? El propio analista siempre ve las suyas. */
    function tieneAcceso(address suscriptor, address analista) public view returns (bool) {
        if (suscriptor == analista) return true;
        if (esOwner[suscriptor]) return true;
        return expira[analista][suscriptor] > block.timestamp;
    }
    function segundosRestantes(address suscriptor, address analista) public view returns (uint256) {
        uint256 e = expira[analista][suscriptor];
        return e > block.timestamp ? e - block.timestamp : 0;
    }
    function diasRestantes(address suscriptor, address analista) external view returns (uint256) {
        uint256 s = segundosRestantes(suscriptor, analista);
        return s == 0 ? 0 : (s + 86399) / 86400;
    }

    /** Página del libro de analistas para el front. */
    function pagina(uint256 desde, uint256 n) external view returns (
        address[] memory addr, uint256[] memory precioUSD, uint256[] memory subs, uint256[] memory ingresoBNB, uint32[] memory senales, bool[] memory activos, string[] memory aliases
    ) {
        uint256 len = listaAnalistas.length;
        if (desde >= len) return (addr, precioUSD, subs, ingresoBNB, senales, activos, aliases);
        uint256 fin = desde + n; if (fin > len) fin = len; uint256 k = fin - desde;
        addr = new address[](k); precioUSD = new uint256[](k); subs = new uint256[](k);
        ingresoBNB = new uint256[](k); senales = new uint32[](k); activos = new bool[](k); aliases = new string[](k);
        for (uint256 i; i < k; i++) {
            address w = listaAnalistas[desde + i]; Analista storage a = analistas[w];
            addr[i] = w; precioUSD[i] = a.precioUSD; subs[i] = nSuscriptores[w];
            ingresoBNB[i] = ingresoAnalistaBNB[w]; senales[i] = a.nSenales;
            activos[i] = a.activo && !a.bloqueado && a.licenciaExpira > block.timestamp; aliases[i] = a.alias_;
        }
    }

    /*═══════════ Licencia (cobro) ═══════════*/

    function _calcLicencia() internal view returns (uint256 nper, uint256 cobro) {
        uint256 precioLic = precioLicenciaWei();
        if (precioLic == 0) revert Oraculo();
        nper = msg.value / precioLic;
        if (nper == 0) revert PagoInsuf();
        if (nper > MAX_LIC_PERIODOS) nper = MAX_LIC_PERIODOS;
        cobro = precioLic * nper;
    }

    /** Reparto de la licencia (estado ya actualizado antes de llamar). */
    function _finLicencia(uint256 expiraLic, uint256 cobro, uint256 nper, address referido) internal {
        uint256 refParte = cobro * licenciaRefUSD / licenciaUSD;
        address destinoRef = (referido != address(0) && referido != msg.sender) ? referido : staking;
        uint256 aOwners;
        if (destinoRef == address(0)) { refParte = 0; aOwners = cobro; }   // sin referido ni staking: todo a owners
        else aOwners = cobro - refParte;
        unchecked { ingresoPlataformaBNB += aOwners; pagosTotales += nper; }

        uint256 o1 = aOwners / 2;
        _enviarSeguro(owner1, o1);
        _enviarSeguro(owner2, aOwners - o1);
        if (refParte > 0) _enviarSeguro(destinoRef, refParte);
        emit Reparto(msg.sender, 0, o1, aOwners - o1);
        emit LicenciaPagada(msg.sender, nper, cobro, refParte, aOwners, destinoRef, expiraLic);

        _reportar(msg.sender, aOwners);                         // a Contabilidad: solo los 20 USD de owners son ingreso nuestro
        if (msg.value > cobro) _enviarSeguro(msg.sender, msg.value - cobro);
    }

    /*═══════════ Suscripción (cobro) ═══════════*/

    function suscribir(address analista) external payable activo nonReentrant {
        Analista storage a = analistas[analista];
        if (a.precioUSD == 0) revert NoAnalista();
        if (!a.activo || a.bloqueado) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();   // sala sin licencia: no se vende
        if (analista == msg.sender) revert Params();              // un analista no se suscribe a sí mismo

        uint256 precio = precioWei(analista);
        if (precio == 0) revert Oraculo();
        uint256 nper = msg.value / precio;
        if (nper == 0) revert PagoInsuf();
        if (nper > MAX_PERIODOS) nper = MAX_PERIODOS;
        uint256 cobro = precio * nper;

        uint256 base = expira[analista][msg.sender];
        if (base < block.timestamp) base = block.timestamp;
        uint256 nuevo = base + DIAS * nper * 86400;
        expira[analista][msg.sender] = nuevo;
        if (!_yaContado[analista][msg.sender]) { _yaContado[analista][msg.sender] = true; unchecked { nSuscriptores[analista] += 1; } }

        // reparto 75/25 en la misma transacción
        uint256 aPlat = cobro * plataformaBps / BPS;
        uint256 aAnalista = cobro - aPlat;
        unchecked { ingresoAnalistaBNB[analista] += aAnalista; ingresoPlataformaBNB += aPlat; pagosTotales += nper; }

        _enviarSeguro(analista, aAnalista);
        uint256 o1 = aPlat / 2;
        _enviarSeguro(owner1, o1);
        _enviarSeguro(owner2, aPlat - o1);
        emit Reparto(analista, aAnalista, o1, aPlat - o1);
        emit Suscripcion(msg.sender, analista, nper, cobro, aAnalista, aPlat, nuevo);

        _reportar(msg.sender, aPlat);                             // a Contabilidad: solo la comisión de la plataforma es ingreso nuestro
        if (msg.value > cobro) _enviarSeguro(msg.sender, msg.value - cobro);
    }

    function _enviarSeguro(address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        (bool ok,) = payable(a).call{value: m, gas: 30000}("");
        if (!ok) saldoRetirable[a] += m;
    }
    function retirar() external nonReentrant {
        uint256 m = saldoRetirable[msg.sender];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: m}("");
        require(ok, "retiro");
        emit Retiro(msg.sender, m);
    }
    function _reportar(address wallet, uint256 platBNB) internal {
        if (contabilidad == address(0) || platBNB == 0) return;
        uint256 usd;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) { usd = platBNB * p / 1e18; } catch { return; }
        if (usd == 0) return;
        try IContabilidadS(contabilidad).reportar(wallet, CLAVE_CONT, usd, 0, usd) {} catch {}
    }

    /*═══════════ Administración ═══════════*/
    function setPlataformaBps(uint256 bps) external soloOwner { if (bps > PLAT_MAX_BPS) revert Params(); plataformaBps = bps; emit PlataformaBps(bps); }
    function setLicencia(uint256 _licenciaUSD, uint256 _refUSD) external soloOwner {
        if (_licenciaUSD < MIN_USD || _licenciaUSD > MAX_USD || _refUSD > _licenciaUSD) revert Params();
        licenciaUSD = _licenciaUSD; licenciaRefUSD = _refUSD; emit LicenciaPrecio(_licenciaUSD, _refUSD);
    }
    function setStaking(address a) external soloOwner { staking = a; emit Conexion("staking", a); }
    function setOraculo(address a) external soloOwner { if (a == address(0)) revert Params(); oraculo = a; emit Conexion("oraculo", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit Conexion("contabilidad", a); }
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
            address ant = owner1; esOwner[ant] = false; owner1 = msg.sender; esOwner[msg.sender] = true; owner1Propuesto = address(0);
            emit OwnerCambiado(1, ant, msg.sender);
        } else if (cual == 2) {
            if (msg.sender != owner2Propuesto) revert NoAutorizado();
            address ant = owner2; esOwner[ant] = false; owner2 = msg.sender; esOwner[msg.sender] = true; owner2Propuesto = address(0);
            emit OwnerCambiado(2, ant, msg.sender);
        } else revert Params();
    }

    receive() external payable {}
}
