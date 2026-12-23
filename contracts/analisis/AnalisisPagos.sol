// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/*═══════════════════════════════════════════════════════════════════════════
  AnalisisPagos — suscripción de la sección ANÁLISIS de DecFreedom (BSC, BNB)
  ═══════════════════════════════════════════════════════════════════════════
  Qué hace (y nada más):
  · COBRA la suscripción de la sección Análisis en BNB (precio fijado en USD y
    convertido con el OraculoPrecios ya desplegado). DOS planes: MENSUAL (30 días,
    12 USD) y ANUAL (365 días, 100 USD). Precios editables por el owner.
  · "PAGA UNA, USA TODAS": una sola suscripción abre TODA la sección. No hay
    claves por servicio: tieneAcceso(wallet) es verdadero o falso para todo.
  · ACUMULA DÍAS: nuevoVencimiento = max(ahora, vencimientoActual) + díasComprados.
    Nunca se pierden días pagados (renovar antes de vencer suma).
  · MÚLTIPLOS: cada múltiplo del precio compra otro periodo completo (200 USD en el
    plan anual = 2 años; 24 USD en el mensual = 60 días). Solo se devuelve el pico
    que no llega a otro periodo. Tope de 10 periodos por transacción.
  · LISTA BLANCA (colaboradores): 11 wallets QUEMADAS en el código, con acceso
    gratis de por vida desde el bloque del despliegue, más las que el owner
    agregue después con setColaborador / setColaboradores (fácil desde Remix o
    BSCScan). Solo el owner. Las quemadas no se pueden quitar.
  · REFERIDOS: el referidor de una wallet se fija UNA vez y no se sobreescribe;
    prohibido auto referirse; el reparto lo decide el contrato (el front no puede
    inyectar quién cobra). El referidor cobra en CADA pago de sus referidos.
  · REPARTO de cada cobro: refBps al referidor (20% por defecto, ajustable 0..30%)
    y el resto a los dos owners a partes iguales. Sin referidor, TODO a los owners.
    El pago sale en la misma transacción que firma el usuario (no custodial).
  · OWNERS: dos destinos (hoy pueden ser la misma wallet). Cambio en dos pasos
    (proponer + aceptar). Los owners NO pagan: tienen acceso total.
  · Conectado a CONTABILIDAD (reporta cada cobro). NO se conecta a staking.
  · Proxy UUPS (OpenZeppelin 5, ERC-7201): actualizable por el owner SIN espera.
  · Sin keeper, sin backend: el front solo lee el contrato por RPC.

  Seguridad: pragma fijo, no reentrada, pausa de emergencia, envíos con gas
  acotado y saldo retirable de respaldo, tope de referido en el código, storage
  append-only con __gap para futuros upgrades. El contrato nunca retiene BNB
  salvo lo que un destinatario no haya podido recibir (saldoRetirable).

  Nota de despliegue: Contabilidad debe autorizar a este contrato como reportador
  (si no, reportar() falla en silencio y el cobro sigue funcionando igual).
═══════════════════════════════════════════════════════════════════════════*/

import {Initializable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable@5.0.2/utils/ReentrancyGuardUpgradeable.sol";

// Oráculo ya desplegado del ecosistema (OraculoPrecios). precioUSD(address(0)) = USD por 1 BNB (18 dec).
interface IOraculoA { function precioUSD(address token) external view returns (uint256); }
interface IContabilidadA { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }

contract AnalisisPagos is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {

    /*──────────────── Constantes (no ocupan storage) ────────────────*/
    bytes32 public constant CLAVE_CONT  = keccak256("analisis");   // clave del servicio en Contabilidad
    uint256 public constant BPS         = 10000;
    uint256 public constant REF_MAX_BPS = 3000;                     // tope duro: el referidor nunca más del 30%
    uint8   public constant PLAN_MES    = 1;
    uint8   public constant PLAN_ANIO   = 2;
    uint256 public constant DIAS_MES    = 30;
    uint256 public constant DIAS_ANIO   = 365;
    uint256 public constant MAX_PERIODOS = 10;                     // tope por transacción: 10 meses o 10 años de golpe (protege errores de dedo)

    /* Colaboradores QUEMADOS: acceso gratis de por vida a toda la sección Análisis.
       Activos desde el primer bloque, sin alta manual, y no se pueden quitar.
       (Formato checksum EIP-55: el compilador rechaza cualquier errata.) */
    address public constant COLAB_1  = 0xd5612c29d030dc4E03D0C958a4Fff08102dA9445;
    address public constant COLAB_2  = 0x5eE98F3Efc048A653b2B5b0562A9126C0f340F8a;
    address public constant COLAB_3  = 0x223Df56FaACE1334F0CbC26c49005931542BDFb9;
    address public constant COLAB_4  = 0xa232B017b19D0248cdaE37C2Ca6EDE4fd9EAdC6f;
    address public constant COLAB_5  = 0x7cad80c983031FDFA7baEE8688579F010fC10fb2;
    address public constant COLAB_6  = 0xb189EE0c178c3C2B8A8efadABD894AE92B088404;
    address public constant COLAB_7  = 0xeEBfeE99Fc69407C0AF5C47494353eF13B66E8DD;
    address public constant COLAB_8  = 0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d;
    address public constant COLAB_9  = 0x6F3928326f082029236321f033425Dda881CfA4f;
    address public constant COLAB_10 = 0xffd086E57954c2c9fB24e8dc85D9A33eF0eEa826;
    address public constant COLAB_11 = 0xbcA282673DDB7bf98A7355226C75FCb2e7D62127;

    /*──────────────── Storage (APPEND ONLY: nunca reordenar ni cambiar tipos) ────────────────*/
    address public owner1;
    address public owner2;
    address public owner1Propuesto;                    // cambio de owner en dos pasos
    address public owner2Propuesto;
    mapping(address => bool) public esOwner;

    address public oraculo;
    address public contabilidad;
    bool    public pausado;

    mapping(uint8 => uint256) public precioUSD;        // plan => precio en USD (18 dec). 12e18 = 12 USD
    uint256 public refBps;                             // parte del cobro al referidor (2000 = 20%)

    mapping(address => uint256) public expira;         // wallet => timestamp de vencimiento de la suscripción
    mapping(address => address) public referidoDe;     // wallet => quién la trajo (se fija una vez)
    mapping(address => uint256) public ganadoRef;      // referidor => BNB total ganado (estadística)
    mapping(address => uint256) public refContar;      // referidor => nº de wallets que trajo
    mapping(address => bool)    public colaboradorExtra; // colaboradores agregados por el owner (además de los 11 quemados)
    mapping(address => uint256) public saldoRetirable; // BNB que un destinatario no pudo recibir (lo retira él)

    uint256 public ingresoBNB;                         // BNB cobrado en total (estadística)
    uint256 public suscripciones;                      // nº de pagos cobrados (estadística)

    uint256[40] private __gap;                         // espacio para futuros upgrades (consumir desde aquí)

    /*──────────────── Eventos ────────────────*/
    event Suscripcion(address indexed wallet, uint8 indexed plan, uint256 periodos, uint256 pagadoWei, uint256 expira);
    event Reparto(address indexed wallet, address indexed referidor, uint256 aReferidor, uint256 aOwner1, uint256 aOwner2);
    event ReferidoFijado(address indexed wallet, address indexed referidor);
    event ColaboradorCambiado(address indexed wallet, bool permitido);
    event PrecioCambiado(uint8 indexed plan, uint256 usd);
    event RefBpsCambiado(uint256 bps);
    event OwnerPropuesto(uint8 indexed cual, address propuesto);
    event OwnerCambiado(uint8 indexed cual, address anterior, address nuevo);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);
    event ConexionCambiada(string cual, address direccion);

    /*──────────────── Errores ────────────────*/
    error NoAutorizado();
    error Params();
    error Plan();
    error Oraculo();
    error PagoInsuf();
    error Pausado();
    error YaTieneAcceso();
    error Fija();
    error Cantidad();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    /** _owner1 y _owner2: los dos destinos del reparto (pueden ser hoy la misma wallet).
        _oraculo: OraculoPrecios (USD por BNB). _contabilidad: contrato Contabilidad (puede ser 0 y fijarse después). */
    function initialize(address _owner1, address _owner2, address _oraculo, address _contabilidad) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _oraculo == address(0)) revert Params();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        owner1 = _owner1; owner2 = _owner2;
        esOwner[_owner1] = true; esOwner[_owner2] = true;
        oraculo = _oraculo; contabilidad = _contabilidad;
        precioUSD[PLAN_MES]  = 12e18;    // 12 USD / 30 días
        precioUSD[PLAN_ANIO] = 100e18;   // 100 USD / 365 días
        refBps = 2000;                    // 20% al referidor; el resto 40% / 40% a los owners
        emit OwnerCambiado(1, address(0), _owner1);
        emit OwnerCambiado(2, address(0), _owner2);
    }

    /* Upgrade: solo el owner, SIN espera. */
    function _authorizeUpgrade(address) internal override soloOwner {}

    /*═══════════ Lecturas (lo que usa el front) ═══════════*/

    /** Días que compra cada plan. */
    function diasDe(uint8 plan) public pure returns (uint256) {
        if (plan == PLAN_MES) return DIAS_MES;
        if (plan == PLAN_ANIO) return DIAS_ANIO;
        return 0;
    }

    /** Precio del plan en wei de BNB, al cambio del oráculo. 0 si no se puede cotizar. */
    function priceWei(uint8 plan) public view returns (uint256) {
        uint256 usd = precioUSD[plan];
        if (usd == 0 || oraculo == address(0)) return 0;
        try IOraculoA(oraculo).precioUSD(address(0)) returns (uint256 p) {
            if (p == 0) return 0;
            return usd * 1e18 / p;          // USD(18) * 1e18 / (USD por BNB, 18) = wei
        } catch { return 0; }
    }

    /** ¿Está en la lista blanca? (las 11 quemadas o cualquiera agregada por el owner) */
    function esColaborador(address w) public view returns (bool) {
        return w == COLAB_1 || w == COLAB_2 || w == COLAB_3 || w == COLAB_4 || w == COLAB_5 || w == COLAB_6
            || w == COLAB_7 || w == COLAB_8 || w == COLAB_9 || w == COLAB_10 || w == COLAB_11 || colaboradorExtra[w];
    }

    /** Acceso gratis permanente: owners y colaboradores. */
    function esGratis(address w) public view returns (bool) { return esOwner[w] || esColaborador(w); }

    /** LA pregunta del front: ¿puede usar la sección Análisis ahora mismo? */
    function tieneAcceso(address w) external view returns (bool) {
        return esGratis(w) || expira[w] > block.timestamp;
    }

    /** Vencimiento de la suscripción. Gratis (owner/colaborador) => infinito. */
    function expiraDe(address w) public view returns (uint256) {
        if (esGratis(w)) return type(uint256).max;
        return expira[w];
    }

    /** Segundos que quedan (0 si vencida). Gratis => infinito. */
    function segundosRestantes(address w) public view returns (uint256) {
        if (esGratis(w)) return type(uint256).max;
        uint256 e = expira[w];
        return e > block.timestamp ? e - block.timestamp : 0;
    }

    /** Días que quedan, redondeando hacia arriba (1 si queda menos de un día pero sigue activa). Gratis => infinito. */
    function diasRestantes(address w) external view returns (uint256) {
        uint256 s = segundosRestantes(w);
        if (s == type(uint256).max) return s;
        return (s + 86399) / 86400;
    }

    /*═══════════ Suscribirse (cobro) ═══════════*/

    function subscribe(uint8 plan) external payable { _subscribe(plan, address(0)); }

    /** Igual, pero fija tu referidor la primera vez (del enlace ?ref=0x...). Si ya tienes, se ignora. */
    function subscribe(uint8 plan, address referidor) external payable { _subscribe(plan, referidor); }

    function _subscribe(uint8 plan, address referidor) internal activo nonReentrant {
        if (esGratis(msg.sender)) revert YaTieneAcceso();          // owners y colaboradores no pagan
        uint256 dias = diasDe(plan);
        if (dias == 0) revert Plan();
        uint256 precio = priceWei(plan);
        if (precio == 0) revert Oraculo();
        // MÚLTIPLOS: cuántos periodos completos cubre lo enviado (mínimo 1, tope MAX_PERIODOS).
        uint256 n = msg.value / precio;
        if (n == 0) revert PagoInsuf();
        if (n > MAX_PERIODOS) n = MAX_PERIODOS;
        uint256 cobro = precio * n;
        _fijarRef(msg.sender, referidor);

        // ACUMULACIÓN: lo que quedaba se suma a lo comprado. Nunca se pierden días.
        uint256 base = expira[msg.sender];
        if (base < block.timestamp) base = block.timestamp;
        uint256 nuevo = base + dias * n * 86400;
        expira[msg.sender] = nuevo;
        ingresoBNB += cobro; suscripciones += n;
        emit Suscripcion(msg.sender, plan, n, cobro, nuevo);

        _repartir(msg.sender, cobro);
        _reportar(msg.sender, cobro);
        if (msg.value > cobro) _enviarSeguro(msg.sender, msg.value - cobro);   // devuelve solo el pico que no llega a otro periodo
    }

    /*═══════════ Reparto: refBps al referidor (si hay), resto 50/50 a los owners ═══════════*/
    function _repartir(address quien, uint256 monto) internal {
        if (monto == 0) return;
        address ref = referidoDe[quien];
        uint256 aRef = (ref != address(0)) ? monto * refBps / BPS : 0;
        uint256 pool = monto - aRef;
        uint256 a1 = pool / 2;
        uint256 a2 = pool - a1;
        if (aRef > 0) { _enviarSeguro(ref, aRef); unchecked { ganadoRef[ref] += aRef; } }
        _enviarSeguro(owner1, a1);
        _enviarSeguro(owner2, a2);
        emit Reparto(quien, ref, aRef, a1, a2);
    }

    /* Envío con gas acotado: si el destino no acepta BNB, queda en saldoRetirable (nunca bloquea el cobro). */
    function _enviarSeguro(address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        (bool ok,) = payable(a).call{value: m, gas: 30000}("");
        if (!ok) saldoRetirable[a] += m;
    }

    /** Retira lo que no se te pudo enviar en su momento. */
    function retirar() external nonReentrant {
        uint256 m = saldoRetirable[msg.sender];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: m}("");
        require(ok, "retiro");
        emit Retiro(msg.sender, m);
    }

    /* Contabilidad: reporta el cobro en USD. Nunca bloquea el cobro si falla. */
    function _reportar(address wallet, uint256 montoBNB) internal {
        if (contabilidad == address(0)) return;
        uint256 usd = _bnbAUsd(montoBNB);
        if (usd == 0) return;
        uint256 usdRef = (referidoDe[wallet] != address(0)) ? usd * refBps / BPS : 0;
        try IContabilidadA(contabilidad).reportar(wallet, CLAVE_CONT, usd, 0, usd - usdRef) {} catch {}
    }
    function _bnbAUsd(uint256 bnb) internal view returns (uint256) {
        if (oraculo == address(0) || bnb == 0) return 0;
        try IOraculoA(oraculo).precioUSD(address(0)) returns (uint256 p) { return bnb * p / 1e18; } catch { return 0; }
    }

    /* Referido: se fija una sola vez; nunca uno mismo; nunca se sobreescribe. */
    function _fijarRef(address wallet, address referidor) internal {
        if (referidoDe[wallet] != address(0)) return;          // ya tiene: no se cambia
        if (referidor == address(0) || referidor == wallet) return;
        referidoDe[wallet] = referidor;
        unchecked { refContar[referidor] += 1; }
        emit ReferidoFijado(wallet, referidor);
    }

    /*═══════════ Administración (solo owner) ═══════════*/

    /** Agregar (true) o quitar (false) una wallet de la lista blanca. Las 11 quemadas no se tocan. */
    function setColaborador(address w, bool permitido) external soloOwner { _setColab(w, permitido); }

    /** Varias de golpe (Remix/BSCScan: ["0x..","0x.."], true). */
    function setColaboradores(address[] calldata ws, bool permitido) external soloOwner {
        for (uint256 i = 0; i < ws.length; i++) _setColab(ws[i], permitido);
    }
    function _setColab(address w, bool permitido) internal {
        if (w == address(0)) revert Params();
        if (_esQuemado(w)) revert Fija();
        colaboradorExtra[w] = permitido;
        emit ColaboradorCambiado(w, permitido);
    }
    function _esQuemado(address w) internal pure returns (bool) {
        return w == COLAB_1 || w == COLAB_2 || w == COLAB_3 || w == COLAB_4 || w == COLAB_5 || w == COLAB_6
            || w == COLAB_7 || w == COLAB_8 || w == COLAB_9 || w == COLAB_10 || w == COLAB_11;
    }

    /** Precio de un plan en USD (18 dec). 12e18 = 12 USD. */
    function setPrecio(uint8 plan, uint256 usd) external soloOwner {
        if (diasDe(plan) == 0 || usd == 0) revert Params();
        precioUSD[plan] = usd;
        emit PrecioCambiado(plan, usd);
    }

    /** Parte del referidor en bps (2000 = 20%). Tope 30% en el código. */
    function setRefBps(uint256 bps) external soloOwner {
        if (bps > REF_MAX_BPS) revert Params();
        refBps = bps;
        emit RefBpsCambiado(bps);
    }

    function setOraculo(address a) external soloOwner { if (a == address(0)) revert Params(); oraculo = a; emit ConexionCambiada("oraculo", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit ConexionCambiada("contabilidad", a); }
    function setPausa(bool p) external soloOwner { pausado = p; emit Pausa(p); }

    /* Cambio de owner en DOS pasos: el owner propone, la nueva wallet acepta. Así una dirección mal escrita no deja el contrato huérfano. */
    function proponerOwner1(address nuevo) external soloOwner { if (nuevo == address(0)) revert Params(); owner1Propuesto = nuevo; emit OwnerPropuesto(1, nuevo); }
    function proponerOwner2(address nuevo) external soloOwner { if (nuevo == address(0)) revert Params(); owner2Propuesto = nuevo; emit OwnerPropuesto(2, nuevo); }
    function aceptarOwner1() external { if (msg.sender != owner1Propuesto) revert NoAutorizado(); _cambiarOwner(1, msg.sender); }
    function aceptarOwner2() external { if (msg.sender != owner2Propuesto) revert NoAutorizado(); _cambiarOwner(2, msg.sender); }
    function _cambiarOwner(uint8 cual, address nuevo) internal {
        address viejo = (cual == 1) ? owner1 : owner2;
        if (cual == 1) { owner1 = nuevo; owner1Propuesto = address(0); } else { owner2 = nuevo; owner2Propuesto = address(0); }
        // el viejo deja de ser owner solo si ya no ocupa el otro puesto
        if (viejo != owner1 && viejo != owner2) esOwner[viejo] = false;
        esOwner[nuevo] = true;
        emit OwnerCambiado(cual, viejo, nuevo);
    }

    /* No se acepta BNB suelto: todo entra por subscribe(). */
    receive() external payable { revert Cantidad(); }
}
