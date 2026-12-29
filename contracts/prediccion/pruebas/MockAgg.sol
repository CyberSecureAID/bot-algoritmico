// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

// Mock de un agregador Chainlink para las pruebas locales.
contract MockAgg {
    int256 public price;
    uint8 private _dec;
    uint256 public updatedAt;

    constructor(int256 p, uint8 d) { price = p; _dec = d; updatedAt = block.timestamp; }

    // Fija precio y refresca updatedAt al 'ahora' del bloque (precio fresco).
    function setPrice(int256 p) external { price = p; updatedAt = block.timestamp; }
    // Permite forzar un updatedAt viejo para probar la protección de oráculo rancio.
    function setUpdatedAt(uint256 t) external { updatedAt = t; }

    function decimals() external view returns (uint8) { return _dec; }
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, price, updatedAt, updatedAt, 1);
    }
}
