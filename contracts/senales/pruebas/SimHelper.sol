// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
// Solo para SIMULAR en cadena (eth_call con state override). Nunca se despliega.
import {ERC1967Proxy} from "@openzeppelin/contracts@5.0.2/proxy/ERC1967/ERC1967Proxy.sol";
import {Senales} from "Senales.sol";

contract Actor {
    function sub(Senales s, address analista, uint8 plan, uint256 n, address ref) external payable { s.suscribir{value: msg.value}(analista, plan, n, address(0), ref); }
    function senal(Senales s, address analista, bytes32 id) external payable { s.comprarSenal{value: msg.value}(analista, id, address(0), address(0)); }
    receive() external payable {}
}
interface IStk { function origenAportado(address) external view returns (uint256); function fondoMes(uint256, address) external view returns (uint256); function mesActual() external view returns (uint256); }
interface ICont { function generadoTotalUSD() external view returns (uint256); function operacionesTotal() external view returns (uint256); }

contract SimHelper {
    struct R { address impl; address proxy; uint256 licWei; uint256 pMes; uint256 pSen; uint256 stkDelta; uint256 fondoDelta; uint256 ownerDelta; uint256 refDelta; uint256 contOps; uint256 contUSD; bool accesoMes; bool accesoSenal; uint256 dias; uint256 sobra; }
    R r; Senales s; Actor a1; Actor a2; Actor refw;
    address ora; address cont; address stk; address owner;
    function run(address _ora, address _cont, address _stk, address usdt, address _owner) external payable returns (R memory) {
        ora = _ora; cont = _cont; stk = _stk; owner = _owner;
        Senales impl = new Senales();
        s = Senales(payable(address(new ERC1967Proxy(address(impl), abi.encodeWithSelector(Senales.initialize.selector, _owner, _owner, _ora, _cont, _stk, usdt)))));
        r.impl = address(impl); r.proxy = address(s);
        return _flujo();
    }
    /// Igual, pero contra un proxy YA desplegado (el real), sin desplegar nada.
    function runReal(address proxy, address _ora, address _cont, address _stk, address _owner) external payable returns (R memory) {
        ora = _ora; cont = _cont; stk = _stk; owner = _owner; s = Senales(payable(proxy)); r.proxy = proxy;
        return _flujo();
    }
    function _flujo() internal returns (R memory) {
        a1 = new Actor(); a2 = new Actor(); refw = new Actor();
        r.stkDelta = IStk(stk).origenAportado(address(s)); r.fondoDelta = IStk(stk).fondoMes(IStk(stk).mesActual(), address(0));
        r.ownerDelta = owner.balance; r.contOps = ICont(cont).operacionesTotal(); r.contUSD = ICont(cont).generadoTotalUSD(); r.refDelta = address(refw).balance;
        _pasos();
        r.stkDelta = IStk(stk).origenAportado(address(s)) - r.stkDelta;
        r.fondoDelta = IStk(stk).fondoMes(IStk(stk).mesActual(), address(0)) - r.fondoDelta;
        r.ownerDelta = owner.balance - r.ownerDelta;
        r.contOps = ICont(cont).operacionesTotal() - r.contOps; r.contUSD = ICont(cont).generadoTotalUSD() - r.contUSD;
        r.refDelta = address(refw).balance - r.refDelta;
        r.accesoMes = s.tieneAcceso(address(a1), address(this)); r.accesoSenal = s.tieneAccesoSenal(address(a2), address(this), keccak256("sim-1"));
        r.dias = s.diasRestantes(address(a1), address(this)); r.sobra = address(this).balance;
        return r;
    }
    function _pasos() internal {
        // 1) alta de analista (este helper) pagando licencia en BNB, sin referido -> 2 USD al staking real
        r.licWei = s.precioLicenciaWei();
        s.registrarAnalista{value: r.licWei}(3e18, 15e18, 99e18, "Sim", 1, address(0), address(0));
        // 2) a1 se suscribe un mes sin referido -> 10 % al staking real
        r.pMes = s.precioPlanToken(address(this), 1, address(0));
        a1.sub{value: r.pMes}(s, address(this), 1, 1, address(0));
        // 3) a2 compra una señal suelta sin referido -> staking; luego se suscribe con referido refw -> 10 % al referidor
        r.pSen = s.precioPlanToken(address(this), 0, address(0));
        a2.senal{value: r.pSen}(s, address(this), keccak256("sim-1"));
        a2.sub{value: r.pMes}(s, address(this), 1, 1, address(refw));
    }
    /*──── v2.1 · casa: este helper debe ser owner2 (override de storage en la simulación) ────*/
    struct RC { bool esCasa; bool licenciaOk; uint256 pMes; uint256 casaDelta; uint256 ownerDelta; uint256 stkDelta; uint256 helperDelta; bool acceso; uint256 nAntes; uint256 nDespues; }
    function runCasa(address proxy, address _stk, address _owner, address[] calldata dirs, uint256[3][] calldata precios, string[] calldata alias_) external payable returns (RC memory c) {
        s = Senales(payable(proxy)); stk = _stk; owner = _owner;
        c.nAntes = s.numAnalistas();
        s.registrarAnalistasCasa(dirs, precios, alias_);
        c.nDespues = s.numAnalistas();
        address d = dirs[0];
        c.esCasa = s.esCasa(d); c.licenciaOk = s.licenciaValida(d);
        c.pMes = s.precioPlanToken(d, 1, address(0));
        Actor u = new Actor();
        c.casaDelta = d.balance; c.ownerDelta = owner.balance; c.helperDelta = address(this).balance; c.stkDelta = IStk(stk).origenAportado(address(s));
        u.sub{value: c.pMes}(s, d, 1, 1, address(0));
        c.casaDelta = d.balance - c.casaDelta; c.ownerDelta = owner.balance - c.ownerDelta; c.helperDelta = address(this).balance + c.pMes - c.helperDelta;
        c.stkDelta = IStk(stk).origenAportado(address(s)) - c.stkDelta;
        c.acceso = s.tieneAcceso(address(u), d);
    }
    receive() external payable {}
}
