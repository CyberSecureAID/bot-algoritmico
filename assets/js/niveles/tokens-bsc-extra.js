/* assets/js/niveles/tokens-bsc-extra.js · Direcciones BSC ADICIONALES para la seccion de Analisis.
 * Fuente: lista curada oficial de PancakeSwap (github.com/pancakeswap/token-list, lists/pancakeswap-extended.json,
 * chainId 56), descargada el 19 dic 2026. Solo monedas que ya existen en el catalogo PARES (niveles/config.js) y no
 * estaban en assets/js/tokens.js. Que una moneda este aqui NO la hace operable por si sola: la liquidez real la mide
 * liquidez-dex.js on chain (V2 + V3) cada vez, y sin ruta util no se ofrece. TRX = 'Tron V2' (la version vigente, 6 dec).
 */
export const EXTRA = {
  TRX    : { address: '0xCE7de646e7208a4Ef112cb6ed5038FA6cC6b12e3', decimals: 6, nombre: "Tron V2" },
  PEPE   : { address: '0x25d887Ce7a35172C62FeBFD67a1856F20FaEbB00', decimals: 18, nombre: "Pepe" },
  VET    : { address: '0x6FDcdfef7c496407cCb0cEC90f9C5Aaa1Cc8D888', decimals: 18, nombre: "VeChain" },
  SAND   : { address: '0x67b725d7e342d7B611fa85e859Df9697D9378B2e', decimals: 18, nombre: "The Sandbox" },
  MANA   : { address: '0x26433c8127d9b4e9B71Eaa15111DF99Ea2EeB2f8', decimals: 18, nombre: "Decentraland" },
  AXS    : { address: '0x715D400F88C167884bbCc41C5FeA407ed4D2f8A0', decimals: 18, nombre: "Axie Infinity Shard" },
  XTZ    : { address: '0x16939ef78684453bfDFb47825F8a5F714f12623a', decimals: 18, nombre: "Tezos Token" },
  BONK   : { address: '0xA697e272a73744b343528C3Bc4702F2565b2F422', decimals: 5, nombre: "Bonk" },
  JASMY  : { address: '0x15669CF161946C09a8B207650BfBB00e3d8A2E3E', decimals: 18, nombre: "JasmyCoin" },
  FET    : { address: '0x031b41e504677879370e9DBcF937283A8691Fa7f', decimals: 18, nombre: "FetchToken" },
  ORDI   : { address: '0xe2aE1a99bBd2eFab0a5C38f2146B7aCE61aBC5cE', decimals: 18, nombre: "ordi" },
  PENDLE : { address: '0xb3Ed0A426155B79B898849803E3B36552f7ED507', decimals: 18, nombre: "Pendle" },
  COMP   : { address: '0x52CE071Bd9b1C4B00A0b92D298c512478CaD67e8', decimals: 18, nombre: "Compound Finance" },
  ZEC    : { address: '0x1Ba42e5193dfA8B03D15dd1B86a3113bbBEF8Eeb', decimals: 18, nombre: "Zcash Token" },
  KAVA   : { address: '0x5F88AB06e8dfe89DF127B2430Bba4Af600866035', decimals: 6, nombre: "KAVA" },
  ZIL    : { address: '0xb86AbCb37C3A4B64f74f59301AFF131a1BEcC787', decimals: 12, nombre: "Zilliqa" },
  GMT    : { address: '0x3019BF2a2eF8040C242C9a4c5c4BD4C81678b2A1', decimals: 8, nombre: "Green Metaverse Token" },
  APE    : { address: '0xC762043E211571eB34f1ef377e5e8e76914962f9', decimals: 18, nombre: "ApeCoin" },
  ANKR   : { address: '0xf307910A4c7bbc79691fD374889b36d8531B08e3', decimals: 18, nombre: "Ankr" },
};
