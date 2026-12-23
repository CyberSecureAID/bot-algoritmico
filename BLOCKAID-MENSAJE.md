# Mensaje para enviar a Blockaid (respuesta al ticket 91XN4Z-64DX3)

> Copiar todo lo que está debajo de la línea y pegarlo como respuesta en el hilo de Zendesk.
> Adjuntar las capturas de pantalla de la conexión de la wallet (y las del flujo de pago de Análisis si se tienen).
> Antes de enviar: abrir decfreedom.com/transparency y comprobar que el "Deployed commit" que muestra coincide con el último commit de main (GitHub Pages tarda 1 o 2 minutos en publicar).

---

**Subject: Re: decfreedom.com (Ticket 91XN4Z-64DX3). Product changed, branding changed, full evidence package**

Hello,

Thank you for the precise list. We took it as a specification and rebuilt the site around it. The product you reviewed no longer exists in the form you classified. Below, point by point, is what is live now, with the addresses, the transaction hashes and the way to verify each item yourself.

**0. The product is not an automated trading product any more**

The grid bots, the DCA, accumulator and cash out strategies, the bot subscription, the gas deposits and the automated trading authorization were retired in December 2026. There is no bot engine, no bot subscription and no automated execution on the site. The former bot application (`/app`) no longer renders anything: it is a plain redirect to the real sections. The three strategy library contracts that only the bots used (CashOutLib, AcumLib, DcaLib) are no longer linked anywhere and are no longer presented to users. They never held user funds.

What DecFreedom is today: a non custodial toolset on BNB Smart Chain where every action is a transaction the user signs from their own wallet:

- **Swap** (routed through PancakeSwap and other DEXs, 0.10% platform fee).
- **Launchpad** and **List Your Token** (token sales and listings paid in BNB).
- **Terminal** (buy and sell of newborn tokens, 1% fee, on chain referral registry).
- **Spot** (positions opened and closed from the user's wallet through PancakeSwap; the contract takes no fee).
- **Analysis** (professional market analysis tools: liquidity maps, order flow, trend systems, a market scanner). This is the paid section: a subscription of 12 USD per 30 days or 100 USD per 365 days, paid in BNB at the oracle rate. One payment unlocks the whole section. Nothing in Analysis executes trades automatically.
- **Wallet Shield** (a wallet monitoring subscription).

**1. Branding: no "official Cuban crypto"**

The brand is **DecFreedom**, the only domain is **decfreedom.com** (the `CNAME` in the public repository points there), and the site does not present itself as official Cuban crypto, as Cripto Cuba Oficial or as affiliated with any state or institution. The old temporary name and domain (criptocubaoficial.com) are retired and are not referenced anywhere on the live site. The legacy screenshots that still carried that name were removed from the repository today.

**2. Prize pool: gone**

The 5,000 USDT prize pool was never deployed as a contract and it is not on the site. The section that advertised it was removed together with the bot product. There is no raffle, pool or prize of any kind on decfreedom.com.

**3. Every contract that can take a fee, approval, deposit or subscription, listed on the public homepage**

The homepage now opens with the **Transparency** block (first section below the hero), and the full list lives at **https://decfreedom.com/transparency** (also reachable from the "Contracts" button in the top right of every page). Each entry shows the proxy and the implementation address, a copy button, the BscScan verification link for both, and a label: **Takes payments** (fee, approval, deposit or subscription) or **Infrastructure** (holds no user funds). A **Download contract report (PDF)** button produces the same list as a clean document. All contracts are verified on BscScan, proxy and implementation, with bytecode match. Network: BNB Smart Chain, chainId 56.

| Contract | Takes payments | Proxy | Implementation |
|---|---|---|---|
| Analysis Pass (Analysis subscription) | Yes | 0x0BB99AE7882a559E7B1558808ad64e8FC54C72C3 | 0xd68c8C47B67f124E6a606DdeAaa3E3624F0e6362 |
| Terminal | Yes | 0x458aA14D2B1144b34f0FD22e2F9d7031B5f288B7 | 0x2c9e4D29546E6b4398178fdE9618658C1348b49F |
| SwapEngine (Swap) | Yes | 0x4e86430BC2260FE359d1Ea7Eef8B595fB241F93B | 0x4ED714CBA61A98e838aeB3c37af32ACE3f9FFeB1 |
| MercadoTokens (List Your Token) | Yes | 0x39c48394068299Aa3e3ab114F16bfc3DE11F4112 | 0x4782c5A49C7d1Bba1C0A785f90775b47B5315a27 |
| Launchpad | Yes | 0x2c27B653F4fF3d7D0a4581A272E16E0E4E514128 | 0x605Fa72820cfc055532f728837F62c4AB0a8ee2A |
| FeatureTokens (Launchpad positioning) | Yes | 0xA33815a406b2Ea03a262a6e5E180dc328ea7C584 | 0xc7BA7B811232046D36fad96E727C03624fA96585 |
| Spot | Yes (approvals only, no fee) | 0xfC3c9516665Ab36D8E56e0797F4392FbFc073c11 | 0xb56621D728f5B269FDF7A60D00865CA8350De0Be |
| WalletShield | Yes | 0x24E34b95dBd7786b0d11E00e7FA256A8763B6D05 | 0x470E277CE046B1B822041Dc616e75D0bdfC2D255 |
| Staking (under revision, not promoted) | Yes (voluntary BNB deposits, withdrawable) | 0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4 | 0x131c136549450C62b431B987745CaA05e493c722 |
| MercadoP2P (under development, no platform fee) | Yes (escrow between two users) | 0x17B47a8Fb97F8980b96c94E4b9137182e0Bf8025 | 0x1e02c7FaBe2e6eeAc8c17a0689C46E6170aCa2a9 |
| Tarifas (infrastructure) | No | 0x068729CBB708713266FFdE2374e51db2B063FD7C | 0x04341ADf9C371b2cbB504F6722fF2e4Cce470824 |
| Contabilidad (infrastructure) | No | 0x7FdE85E0bD53208F380980cfE317A9D4982434Ab | 0x6F3e055b5C8004F76956F26c4a82662Bca812fF3 |
| OraculoPrecios (infrastructure) | No | 0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3 | 0x41d9Cb401F453405f2069f93B8a590FE8A58959e |
| PerfilesP2P (infrastructure) | No | 0xC01B61B702011747B4c0Ee6B5F2d0F2b4B66880c | 0xCeA7DD129BF53ac7Ac54CAD6bCA70425449e86eD |
| GasFaucet (gives gas, takes nothing) | No | 0x71763E9Ad60d3D2Baa833496F8b4f8eeD497B65F | 0x440873C885913D756179AA8823B39B9a0680F5D6 |
| Fabrica, SwapLib, PanelStaking (libraries, no proxy) | No | 0x6D7AE60F16b36736F2bf2a6b8a37C2CB9E03E25f / 0xc19D1Fa6A25fcB0238C15dD5cF94f05DC6F67B9D / 0xE620D5BD60F70CCdFa4493F3a5B794d1BBEbf8d2 | (none) |

Verification link format for any address: https://bscscan.com/address/<address>#code

**4. The deployed commit, the deployment time, and how to match the live files to it**

The site is static and is published by GitHub Pages directly from the `main` branch of the public repository **https://github.com/CyberSecureAID/bot-algoritmico**, with no build, bundling or minification step. Every file your browser loads from decfreedom.com/<path> is the file at the same <path> in the deployed commit, so any file can be compared byte for byte.

The Transparency page shows this live, read from the GitHub API at load time: the **deployed commit**, its **commit time**, the **GitHub Pages deployment time**, and a direct link to the repository tree at that commit so the match can be made file by file. At the time of writing: commit `55908a6d0000408e5652b25534374a6547db3849` (main), GitHub Pages deployment of the previous commit `b33d0ec6` recorded at 2026-12-23 03:37 UTC, with `55908a6d` publishing right after. Public deployment history: https://github.com/CyberSecureAID/bot-algoritmico/deployments

**5. The transactions a user signs after connecting, with an example hash for each**

Connecting a wallet signs nothing and moves nothing (your own screenshots confirmed this). Afterwards, each action is one explicit transaction. There are no gas deposits, no bot subscriptions and no automated trading authorizations any more. The signed actions that exist today, each with a real example on BNB Smart Chain:

- **Analysis subscription** (`subscribe(plan, referrer)` on Analysis Pass, 12 USD paid in BNB, split in the same transaction 50/50 to the two owner slots, or 20% to the referrer and 40/40 to the owners when a referrer exists): 0x1f9f93174efea91810f6c578dea9d92a3ebf0433ce73bfd98e0c137e94f739d6
- **Swap** (SwapEngine): 0x42a08491ee78f91bca4cfec83b9fd5ed4d0a5b9656c63289b741dcb6f7672a93
- **Token listing** (MercadoTokens): 0x7c58b8aa741b2db8c670332fb9f6dfc52c3fe967946d0245b00a77498439e0f0
- **Launchpad purchase** (Launchpad): 0xe72411b74c561376cbb079623fb2565b4c618304e62f4925a0240c4100017d01
- **Launchpad positioning** (FeatureTokens): 0x213c353d3c4569be2c03871ba349c3da005028cb46133bb1d5b3d58ce6ea27ca
- **Terminal trade** (Terminal): 0xc734f95fb0a40c239569ea945309f79ec2f5a56bd018e4ab000cbec0b9c23708
- **Wallet Shield subscription** (WalletShield): 0x6664653f9f0805b08768d3cc76fa0bc3eec7feb9106e8152cc2deb02898ac3bb

Token approvals: when a swap or a Spot position needs an ERC20 token, the approval is granted to the specific named contract (SwapEngine, Spot or Terminal), never to an unknown address. Spot takes no fee; if you want an example Spot transaction we will produce one on request.

**6. Admin keys, audits and the statement on returns**

The product is no longer a paid trading bot, but here is the information anyway, because it applies to the whole platform:

- **Who controls the admin keys:** the owner wallet `0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d`, which is also the deployer you already reviewed. The newer contracts (Terminal, Analysis Pass) have two owner slots; both are held by that wallet today, and ownership changes require a two step propose and accept flow on chain. Every contract is a UUPS proxy; every upgrade is a public on chain event with the new implementation verified on BscScan. OraculoPrecios and Staking additionally enforce a 48 hour public delay before a new implementation can activate. The Analysis Pass contract is published with its full test suite (64 checks on a local EVM) in `contracts/analisis/` of the repository, and the single file source used for the BscScan verification is `contracts/analisis/AnalisisPagos_remix.sol`.
- **Independent audit:** we do not have a third party audit yet. We are not claiming one. What we offer in its place is full source, verified bytecode, no custody of user funds and scoped approvals, so that the review you are doing right now can be reproduced by anyone.
- **Returns are not guaranteed:** this statement is on the homepage footer, on the Transparency page risk notice, on the disclaimer that every visitor must accept before entering the Analysis section, and inside every analysis tool ("Not financial advice or recommendation"). The Analysis tools are educational; they do not trade.

**7. Non custodial by construction**

No contract holds a pooled user balance. The only BNB a contract can retain is a payout that a recipient refused to receive, and only that recipient can withdraw it. Each payment is split and sent in the same transaction the user signs. The front end only reads the chain over public RPC; there is no server, no backend and no secret in the repository.

**8. Staging**

We have not registered a separate staging domain. All changes are tested locally and on a local EVM before they are pushed to `main`, and the deployed commit is visible on the site. If a staging host would help your review we will set one up.

Everything above is live now at https://decfreedom.com and https://decfreedom.com/transparency. We would appreciate a fresh review against the current product. We are available for any question, and we can produce any additional transaction you want to see.

Best regards,
Jesús
DecFreedom team
support@decfreedom.com · supportdecfreedom@gmail.com
https://github.com/CyberSecureAID/bot-algoritmico
