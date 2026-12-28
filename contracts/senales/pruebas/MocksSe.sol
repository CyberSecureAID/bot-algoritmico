// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
import {ERC1967Proxy} from "@openzeppelin/contracts@5.0.2/proxy/ERC1967/ERC1967Proxy.sol";

contract Proxy1967 is ERC1967Proxy { constructor(address impl, bytes memory data) ERC1967Proxy(impl, data) {} }

/* Oráculo falso: USD por 1 BNB (18 dec). */
contract MockOraculo {
    uint256 public p;
    constructor(uint256 _p) { p = _p; }
    function set(uint256 _p) external { p = _p; }
    function precioUSD(address) external view returns (uint256) { return p; }
}

/* Contabilidad falsa: guarda el último reporte. */
contract MockContabilidad {
    address public wallet; bytes32 public servicio; uint256 public generado; uint256 public aStk; uint256 public aOwn; uint256 public n;
    function reportar(address w, bytes32 s, uint256 g, uint256 a, uint256 o) external { wallet = w; servicio = s; generado = g; aStk = a; aOwn = o; n++; }
}

/* Destino que RECHAZA BNB (para probar saldoRetirable). */
contract Rechaza { receive() external payable { revert("no"); } }

/* Staking falso con la misma puerta que el real: solo contratos autorizados; registra lo recibido. */
contract MockStaking {
    mapping(address => bool) public contratoAutorizado;
    mapping(address => uint256) public recibido;   // token => total (address(0) = BNB)
    uint256 public n;
    function autorizarContrato(address c, bool v) external { contratoAutorizado[c] = v; }
    function depositarRecompensaBNB(uint16 bps) external payable { require(contratoAutorizado[msg.sender], "NoAutorizado"); require(msg.value > 0 && bps <= 10000, "Monto"); recibido[address(0)] += msg.value; n++; }
    function depositarRecompensa(address token, uint256 monto, uint16 bps) external { require(contratoAutorizado[msg.sender], "NoAutorizado"); require(monto > 0 && bps <= 10000, "Monto");
        (bool ok, bytes memory d) = token.call(abi.encodeWithSignature("transferFrom(address,address,uint256)", msg.sender, address(this), monto)); require(ok && (d.length == 0 || abi.decode(d, (bool))), "tf"); recibido[token] += monto; n++; }
    receive() external payable { revert("usa depositarRecompensaBNB"); }   // igual que la regla: BNB a secas NO cuenta
}

/* USDT falso (18 dec, como en BSC). */
contract MockUSDT {
    string public name = "Tether USD"; string public symbol = "USDT"; uint8 public decimals = 18;
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    function mint(address a, uint256 m) external { balanceOf[a] += m; }
    function approve(address s, uint256 m) external returns (bool) { allowance[msg.sender][s] = m; return true; }
    function transfer(address to, uint256 m) external returns (bool) { require(balanceOf[msg.sender] >= m, "bal"); balanceOf[msg.sender] -= m; balanceOf[to] += m; return true; }
    function transferFrom(address f, address to, uint256 m) external returns (bool) { require(balanceOf[f] >= m, "bal"); require(allowance[f][msg.sender] >= m, "allow"); allowance[f][msg.sender] -= m; balanceOf[f] -= m; balanceOf[to] += m; return true; }
}
