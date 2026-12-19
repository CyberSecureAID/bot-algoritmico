// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

/* Mocks para probar SpotDF en una EVM local: tokens, router V2, router V3, quoter V3.
   Cada "venue" tiene un precio fijo por par (salida = entrada * num / den). Asi se controla
   cual da mas salida y se comprueba que el contrato elige bien. */
contract Proxy1967 is ERC1967Proxy { constructor(address impl, bytes memory data) ERC1967Proxy(impl, data) {} }

contract MockERC20 {
    string public name; string public symbol; uint8 public decimals = 18; uint256 public totalSupply;
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    constructor(string memory n, string memory s) { name = n; symbol = s; }
    function mint(address a, uint256 v) external { balanceOf[a] += v; totalSupply += v; }
    function transfer(address to, uint256 v) external returns (bool) { balanceOf[msg.sender] -= v; balanceOf[to] += v; return true; }
    function approve(address s, uint256 v) external returns (bool) { allowance[msg.sender][s] = v; return true; }
    function transferFrom(address f, address to, uint256 v) external returns (bool) { allowance[f][msg.sender] -= v; balanceOf[f] -= v; balanceOf[to] += v; return true; }
}
contract MockWBNB is MockERC20 {
    constructor() MockERC20("WBNB", "WBNB") {}
    function deposit() external payable { balanceOf[msg.sender] += msg.value; totalSupply += msg.value; }
    receive() external payable { balanceOf[msg.sender] += msg.value; totalSupply += msg.value; }
}

contract MockRouterV2 {
    address public immutable WETH;
    mapping(address => mapping(address => uint256)) public num;   // precio: out = in * num / 1e18
    constructor(address w) { WETH = w; }
    function setPrecio(address a, address b, uint256 n) external { num[a][b] = n; }
    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory a) {
        a = new uint256[](path.length); a[0] = amountIn;
        for (uint256 i = 1; i < path.length; i++) { uint256 n = num[path[i-1]][path[i]]; require(n > 0, "V2: sin par"); a[i] = a[i-1] * n / 1e18; }
    }
    function _out(uint256 amountIn, address[] calldata path) internal view returns (uint256 o) { o = amountIn; for (uint256 i = 1; i < path.length; i++) { uint256 n = num[path[i-1]][path[i]]; require(n > 0, "V2: sin par"); o = o * n / 1e18; } }
    function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 minOut, address[] calldata path, address to, uint256) external {
        MockERC20(path[0]).transferFrom(msg.sender, address(this), amountIn);
        uint256 o = _out(amountIn, path); require(o >= minOut, "V2: minOut"); MockERC20(path[path.length-1]).mint(to, o);
    }
    function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 minOut, address[] calldata path, address to, uint256) external payable {
        uint256 o = _out(msg.value, path); require(o >= minOut, "V2: minOut"); MockERC20(path[path.length-1]).mint(to, o);
    }
    function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 minOut, address[] calldata path, address to, uint256) external {
        MockERC20(path[0]).transferFrom(msg.sender, address(this), amountIn);
        uint256 o = _out(amountIn, path); require(o >= minOut, "V2: minOut"); (bool ok,) = payable(to).call{value: o}(""); require(ok);
    }
    receive() external payable {}
}

library PathLib {
    function extremos(bytes memory p) internal pure returns (address a, address b) { uint256 n = p.length; assembly { a := shr(96, mload(add(p, 32))) b := shr(96, mload(add(add(p, 32), sub(n, 20)))) } }
    function fee(bytes memory p) internal pure returns (uint24 f) { assembly { f := shr(232, mload(add(p, 52))) } }
}
contract MockV3 {   // hace de SwapRouter y de QuoterV2 a la vez (misma logica de precio)
    mapping(address => mapping(address => mapping(uint24 => uint256))) public num;   // por par y fee tier
    struct ExactInputParams { bytes path; address recipient; uint256 deadline; uint256 amountIn; uint256 amountOutMinimum; }
    function setPrecio(address a, address b, uint24 fee, uint256 n) external { num[a][b][fee] = n; }
    function _out(bytes memory path, uint256 amountIn) internal view returns (uint256) {
        (address a, address b) = PathLib.extremos(path); uint24 f = PathLib.fee(path);
        uint256 n = num[a][b][f]; require(n > 0, "V3: sin pool"); return amountIn * n / 1e18;
    }
    function quoteExactInput(bytes memory path, uint256 amountIn) external view returns (uint256 amountOut, uint160[] memory s, uint32[] memory t, uint256 g) {
        amountOut = _out(path, amountIn); s = new uint160[](0); t = new uint32[](0); g = 0;
    }
    function exactInput(ExactInputParams calldata p) external payable returns (uint256 o) {
        (address a, address b) = PathLib.extremos(p.path);
        MockERC20(a).transferFrom(msg.sender, address(this), p.amountIn);
        o = _out(p.path, p.amountIn); require(o >= p.amountOutMinimum, "V3: minOut"); MockERC20(b).mint(p.recipient, o);
    }
}
