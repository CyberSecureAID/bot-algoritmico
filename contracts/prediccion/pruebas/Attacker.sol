// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

// Contrato malicioso para probar la protección antirreentrada de reclamar().
interface IMP {
    function apostar(uint256 id, bool arriba) external payable;
    function reclamar(uint256 id) external;
}

contract Attacker {
    IMP public mp;
    uint256 public id;
    bool public reentroIntentado;
    uint256 public cobros;

    constructor(address _mp) { mp = IMP(_mp); }

    function bet(uint256 _id, bool arriba) external payable { id = _id; mp.apostar{value: msg.value}(_id, arriba); }
    function claim() external { mp.reclamar(id); }

    // Al recibir el pago, intenta re-entrar a reclamar. El guard debe bloquear la re-entrada.
    receive() external payable {
        cobros++;
        if (!reentroIntentado) {
            reentroIntentado = true;
            try mp.reclamar(id) { } catch { } // la re-entrada revierte y se captura
        }
    }
}
