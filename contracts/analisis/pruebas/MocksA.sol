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

/* Segunda implementación (para probar el upgrade sin espera): añade una función nueva y conserva el storage. */
import {AnalisisPagos} from "./AnalisisPagos.sol";
contract AnalisisPagosV2 is AnalisisPagos {
    function version() external pure returns (uint256) { return 2; }
}
