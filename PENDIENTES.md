# PENDIENTES (DecFreedom) — anotado el 28 dic 2026

> Lista viva de cosas que quedaron pendientes al cerrar otras tareas. Cuando una se haga, se borra de aquí
> y se documenta donde corresponda.

## Staking v2 (ya actualizado el 28 dic 2026, proxy 0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4)
- [x] Upgrade a v2 ejecutado y verificado en cadena (impl 0x51f3db45997f2f9388b8a2b0aed2206d50812198).
- [x] `setContabilidad` y `setOwners` hechos. owner1 = owner2 = wallet admin **a propósito** (el segundo owner
      no ha facilitado su wallet). Cuando la facilite: `setOwners(owner1, walletOwner2)` desde la wallet admin.
- [x] Contratos autorizados para depositar comisiones: Launchpad, Terminal, MercadoTokens, FeatureTokens.
- [ ] **Shield (WalletShield)** envía su 10 % al staking como BNB simple (`_enviarBNB(staking, aStk)`), no con
      `depositarRecompensaBNB`. Ese BNB llega al contrato pero NO entra en el fondo mensual de los participantes
      (queda como saldo rescatable por el admin). Para que alimente el fondo: upgrade de Shield cambiando el envío
      por `IStaking(staking).depositarRecompensaBNB{value: aStk}(10000)` y autorizar el proxy de Shield
      (0x24E34b95dBd7786b0d11E00e7FA256A8763B6D05) en el staking con `autorizarContrato(addr, true)`.
- [ ] AnalisisPagos no se conecta al staking por diseño (solo reporta a Contabilidad). Revisar si debe aportar.

## Senales v2 (desplegado el 28 dic 2026, proxy 0x74a12c374f9bc02f79db053e4e47de54c42d1092, owner 0x97e0…CA7d)
- [ ] **Owner:** `Staking.autorizarContrato(0x74a12c374f9bc02f79db053e4e47de54c42d1092, true)` y
      `Contabilidad.setReportador(0x74a12c374f9bc02f79db053e4e47de54c42d1092, true)`. Sin esto el cobro funciona, pero el
      10 % sin referido cae a owners en vez del staking y Contabilidad no registra.
- [x] Código verificado en BscScan (impl y proxy). Falta solo marcar "Is this a proxy" en BscScan para que muestre *Read/Write as Proxy* (opcional; también se opera desde Remix *At Address*).
- [ ] Front de Signals: licencia "$22 / semestre" (hoy "$29/año"); conectar planes, licencia y referidos al proxy; añadir
      `senales` a `assets/js/contracts-data.js` (Transparencia) con su `?v=`.
- [ ] Los analistas de la casa aún no son eficientes (motor de señales): mejorar antes de abrir el cobro al público.

## Confidential Signals (hackathon, repo CyberSecureAID/decfreedom-confidential-signals)
- [ ] Wallet del usuario (0x3E8186Af31B266bc29080f75A0e602cBD481A294) debe llamar `acceptOwnership` en:
      testnet v3 `0x2420bf707c22bfbe7f962c13c24fa70ab0ae36f1` y mainnet (pausado) `0xf27ddc3676421ddc776212a9b2182bd2c511a2d9`.
- [ ] Al terminar el hackathon: rotar/borrar la clave de API de Goldsky; la wallet de despliegue
      0x4b38ab60f87184bedcdeae098555e13674632b44 conserva ~0,0095 BNB reales (devolver o gastar en verificación).
- [ ] Integración futura en DecFreedom: redesplegar el contrato con el token confidencial de producción y los feeds
      de mainnet; pedir clave de relayer de mainnet a Zama; cuotas del protocolo en ZAMA.
