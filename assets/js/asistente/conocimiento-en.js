/* ================================================================
   JESUS - DecFreedom assistant - ENGLISH knowledge base
   ================================================================
   window.NP_BOT_KB_EN. El motor lo usa cuando el idioma es ingles.

   HEREDA todo el 'bot' de la base española (window.NP_BOT_KB) y solo
   sobrescribe lo VISIBLE traducido (greeting, quick, sugerencias,
   fallback). Asi el objeto bot tiene TODAS las propiedades que el motor
   pueda pedir (after, clarify, triage, contact, etc.) y nunca falla por
   una que falte. El kb (respuestas) sí es propio, en inglés.
================================================================ */
(function () {
  var esBase = (window.NP_BOT_KB && window.NP_BOT_KB.bot) ? window.NP_BOT_KB.bot : {};

  // Copia superficial del bot español + sobrescritura de lo traducido.
  var botEN = Object.assign({}, esBase, {
    name: 'Jesús',
    role: 'DecFreedom assistant',
    greeting: [
      "Hi, I'm **Jesús**. I'm here to help.\n\nWhat do you need?",
      "Hello! My name is **Jesús**, from DecFreedom.\n\nTell me how I can help.",
      "Hey there. I'm **Jesús**.\n\nWhat can I help you with today?",
      "Hi! I'm **Jesús**, from the DecFreedom team.\n\nWhat would you like to know?"
    ],
    quick: [
      { label: 'What is this?', q: 'what is decfreedom' },
      { label: 'How do I start?', q: 'how do i start' },
      { label: 'What is Spot', q: 'what is spot' },
      { label: 'Is it safe?',     q: 'is my money safe' },
      { label: 'What fees?',      q: 'what does it cost' },
      { label: 'Talk to someone', q: 'contact' }
    ],
    fallback: [
      "I'm not sure I got that. I can explain Spot, the Swap, the Analysis tools, fees, or how to start. Which one?",
      "I didn't quite catch that. Try asking about Spot, the Analysis tools, or how to begin.",
      "Hmm, I don't have a clear answer for that. I can help with Spot, the Swap, tools, security or fees. What would you like?"
    ]
  });

  window.NP_BOT_KB_EN = { bot: botEN, kb: [
    {
      topic: 'referral',
      keys: ['referral', 'referrals', 'referral link', 'invite friends', 'referral program', 'how do i earn referring', 'earn by inviting', 'referral commission'],
      answer: [
        "DecFreedom has a **referral program**. You share your **link** (built from your own wallet) and anyone who joins through it is tied to your wallet **on-chain**, set once: nobody can steal or reassign it.\n\nYou earn **10% of every payment** your referrals make, **in BNB and automatically**, on every payment. If they take the **monthly plan ($12)** you earn **$1.20** per referral; if they take the **annual plan ($100)** you earn **$10** per referral. The more you bring and the longer they stay, the more you earn. It is non custodial: we never touch the funds.",
        "Your **referral link** comes from your own wallet, so connect it first. You will find it in the **Referral** button (in Analysis) and in the Terminal. Anyone who arrives through your link stays tied to you for good, and your share lands in your wallet in BNB with no manual claiming."
      ],
      opciones: [{ label: 'How do I get my link?', q: 'how do i get my referral link' }]
    },
    {
      topic: 'get referral link',
      keys: ['how do i get my referral link', 'where is my referral link', 'i cant see my referral link'],
      answer: ["Connect your wallet and open **Referral** (it is in Analysis, next to the catalog, and also in the Terminal). Your link shows there, ready to copy. **Without a connected wallet the link is not available**, because it is generated from your address."],
      opciones: []
    },
    {
      topic: 'list your token',
      keys: ['list my token', 'list your token', 'how do i list my token', 'list a token', 'upload my token', 'sell my token', 'put my token for sale', 'listing', 'how to list', 'i want to list', 'publish my token', 'add my token'],
      answer: [
        "**List Your Token** lets you put your own BNB Smart Chain token up for sale on DecFreedom. You set the contract, name, logo, how many tokens you sell and the price in US dollars; buyers find it in the **Swap** and pay the BNB equivalent.\n\nListing costs **$25 (one time, in BNB)**. It is fully non custodial: a public contract handles it and you sign from your wallet.",
        "In **List Your Token** you upload your BSC coin to sell it here. You give the contract, a USD price and an amount, and it is published in the **Swap** for anyone to buy with BNB.\n\nIt has a one time cost of **$25 in BNB** and a **30 day guarantee** to keep buyers safe."
      ],
      opciones: [
        { label: 'How much does it cost?', q: 'how much to list a token' },
        { label: "What's the guarantee?", q: 'what is the listed token guarantee' }
      ]
    },
    {
      topic: 'how much to list',
      keys: ['how much to list a token', 'how much to list', 'listing price', 'cost to list', 'is listing free', 'listing fee'],
      answer: ["Listing your token costs **$25 one time**, paid in BNB when you publish it. There is no monthly fee for the listing. After that, each purchase is paid by the buyer in BNB and you withdraw your earnings from your wallet."],
      opciones: [{ label: "What's the guarantee?", q: 'what is the listed token guarantee' }]
    },
    {
      topic: 'listed token guarantee',
      keys: ['what is the listed token guarantee', 'token guarantee', '30 day lock', '30 day protection', 'how long is the guarantee', 'guarantee days', 'guaranteed'],
      answer: ["When you list your token there is a **30 day guarantee**: during that time your earnings stay locked in the contract, as protection for whoever buys. After 30 days you can withdraw freely.\n\nTop right, next to your wallet, you see the **days left** on that guarantee."],
      opciones: []
    },
    {
      topic: 'liquidity pools',
      keys: ['liquidity pools', 'liquidity pool', 'what is liquidity pools', 'what are liquidity pools', 'liquidity', 'liquidation map', 'heat map'],
      answer: [
        "**Liquidity Pools** shows you where the money is trapped in the market.\n\nOn a normal chart you see the price. Here you also see **the levels where positions are waiting to be liquidated**: and the price tends to go looking for them.\n\nIt's a heat map over the chart: each colour tells you how much liquidity sits at that price. Blue is little, green medium, **red is a wall**. Those walls act like magnets."
      ],
      opciones: [
        { label: 'Heat Pools',   q: 'what is heat pools' },
        { label: 'Smart Levels', q: 'what is smart levels' }
      ]
    },
    {
      topic: 'what is heat pools',
      keys: ['what is heat pools', 'heat pools', 'heat pool', 'the order book'],
      answer: [
        "**Heat Pools** watches the order book. The order book lies: most large orders are fake, placed to trick you. Heat Pools watches every one and tells you which have real money behind them.\n\nIt's how you see what the big players are actually doing, instead of what they want you to think."
      ],
      opciones: [
        { label: 'Liquidity Pools', q: 'liquidity pools' },
        { label: 'Smart Levels',    q: 'what is smart levels' }
      ]
    },
    {
      topic: 'what is smart levels',
      keys: ['what is smart levels', 'smart levels', 'smart level', 'levels tool', 'structural logic'],
      answer: [
        "**Smart Levels** reads the market structure and draws the exact entry and exit levels on the chart, explaining why at each step.\n\nInstead of one more indicator to interpret, it gives you a plan: where to buy, where the stop goes, and the targets."
      ],
      opciones: [
        { label: 'Liquidity Pools', q: 'liquidity pools' },
        { label: 'Heat Pools',      q: 'what is heat pools' }
      ]
    },
    {
      topic: 'how do i start',
      keys: ['how do i start', 'how to start', 'im new', 'i am new', 'getting started', 'where do i begin', 'how do i begin', 'first steps'],
      answer: [
        "Getting started is simple:\n\n1. **Connect your wallet** (top right). No sign-up, no KYC.\n2. Keep a bit of **BNB** in your wallet for network gas.\n3. Choose what to do: trade on **Spot**, swap coins, or open the **Analysis** tools.\n\nWant me to walk you through connecting your wallet?"
      ],
      opciones: [
        { label: 'What is Spot', q: 'what is spot' },
        { label: 'Is it safe?',       q: 'is my money safe' },
        { label: 'Analysis tools', q: 'liquidity pools' }
      ]
    },
    {
      topic: 'is my money safe',
      keys: ['is my money safe', 'is it safe', 'security', 'safe', 'can you steal my money', 'do you hold my money', 'non custodial', 'custody'],
      answer: [
        "Your money **never leaves your wallet**. This platform is non-custodial: there is no deposit and no account balance. A contract can only move a coin when you sign an operation, through a spending permission (approve) that you can revoke whenever you want from **Shield** or BscScan.\n\nWe cannot move your funds outside an operation you signed. And you are the only one who holds your keys."
      ],
      opciones: [
        { label: 'How do I revoke?', q: 'how do i revoke permission' },
        { label: 'How do I start?',  q: 'how do i start' }
      ]
    },
    {
      topic: 'how much money do i need',
      keys: ['how much money do i need', 'how much do i need', 'minimum', 'how much to start', 'minimum amount', 'starting amount'],
      answer: [
        "There's no fixed minimum: on Spot you trade with whatever capital you choose, and to start it's wise to keep it small while you learn how everything works.\n\nJust keep a bit of **BNB** in your wallet for network gas. Trading carries risk, so never money you'll need soon."
      ],
      opciones: [
        { label: 'What does it cost?', q: 'what does it cost' },
        { label: 'How do I start?',    q: 'how do i start' }
      ]
    },
    {
      topic: 'what does it cost',
      keys: ['what does it cost', 'cost', 'price', 'fees', 'how much do you charge', 'commission', 'what do you charge'],
      answer: [
        "Here's the breakdown:\n\n· **Spot**: no fee from us. Only the network gas and the DEX fee.\n· **Swap**: 0.10%.\n· **List Your Token**: $25 one time.\n· **Analysis**: $12/month or $100/year.\n\n**We never take a percentage of your profits.** The gas goes to BNB Chain, not to us."
      ],
      opciones: [
        { label: 'Is it safe?',     q: 'is my money safe' },
        { label: 'How do I start?', q: 'how do i start' }
      ]
    },
    {
      topic: 'how do i revoke permission',
      keys: ['how do i revoke permission', 'revoke', 'remove permission', 'cancel permission', 'revoke allowance'],
      answer: [
        "Open **Shield** (Token Approvals) or BscScan and revoke the permission of the contract you no longer use. The moment you do, that contract can no longer touch anything.\n\nImportant: if you used the old Spot contract (0xfC3c…73c11, retired in December 2026), revoke its permissions now."
      ],
      opciones: [
        { label: 'Is it safe?', q: 'is my money safe' }
      ]
    },

    /* ══════════════ WHAT DECFREEDOM IS ══════════════ */
    {
      topic: 'what is decfreedom',
      keys: ['what is decfreedom', 'what is this', 'what is this platform', 'what is this site',
             'decfreedom', 'what do you do', 'what is this app', 'what can i do here',
             'tell me about decfreedom', 'explain the platform', 'what is dec freedom',
             'whats this', 'what is it', 'what services', 'first time here', 'what is this page'],
      answer: [
        "**DecFreedom** is a non custodial crypto platform on BNB Smart Chain. Everything runs from your own wallet: there is no deposit and no account balance.\n\nWhat you get: **Swap**, **Launchpad**, **List Your Token**, **Terminal**, **Spot** and the **Analysis** section (professional analysis tools with a free tier and a paid tier). There are no trading bots and no automated trading."
      ],
      opciones: [
        { label: 'Analysis', q: 'liquidity pools' },
        { label: 'Swap',     q: 'swap' },
        { label: 'Spot',     q: 'spot' }
      ]
    },
    {
      topic: 'is this a scam',
      keys: ['is this a scam', 'scam', 'is it a scam', 'fraud', 'is this real', 'is it real',
             'is it legit', 'can i trust this', 'will you steal my money', 'rug pull', 'is this safe to use',
             'are you going to rob me', 'i dont trust this', 'is this legitimate'],
      answer: [
        "It's the right question, and I'm glad you asked.\n\n**Short answer: I won't ask you to trust me, and I won't.** What I can tell you is that here you **never deposit your money anywhere**. It stays in your wallet. If this were a scam, there'd be nothing to steal.",
        "Good that you ask, there's a lot of fraud in crypto. What sets us apart: **we never touch your money.** No deposit, no balance of ours, nothing to give back. Your wallet is yours the whole time.\n\nAnd you can check it yourself: every contract is public on BscScan, and nobody legitimate will **ever** ask for your recovery phrase."
      ],
      opciones: [
        { label: 'Is my money safe?', q: 'is my money safe' },
        { label: 'Who is behind this?', q: 'who is behind this' }
      ]
    },
    {
      topic: 'who is behind this',
      keys: ['who is behind this', 'who is behind', 'who made this', 'who runs this', 'who is the ceo',
             'ceo', 'founder', 'who is the founder', 'who is the owner', 'are you a company',
             'is there a team', 'who are you', 'who is jesus', 'who is in charge', 'the boss'],
      answer: [
        "Behind DecFreedom there's a small team, and I'm the direct contact. We're not a big company and we don't pretend to be.\n\nWhat you can check yourself: the contracts are public, on the blockchain. And the part that really matters, even if we vanished tomorrow, **your money stays in your wallet.** We don't hold it.",
        "A small team with direct contact, no call center. The founder is **Jesús**, and you can message him yourself, with no tickets in between.\n\nThe key thing: we don't custody funds, so you don't depend on us being around."
      ],
      contactCard: true
    },
    {
      topic: 'how do i connect my wallet',
      accion: 'conectar',
      keys: ['how do i connect my wallet', 'connect wallet', 'connect my wallet', 'it wont connect',
             'cant connect', 'wallet not connecting', 'metamask', 'trust wallet', 'safepal', 'walletconnect',
             'how do i connect', 'connecting the wallet', 'connect'],
      answer: [
        "On desktop: press **Connect wallet** and approve it in the extension.\n\nOn mobile: when you press it, a window offers **\"Open in MetaMask\"**, Trust or SafePal. Tap it and DecFreedom opens inside your wallet, where it connects on its own.",
        "If you're on a phone, the most reliable way is to **open DecFreedom from your wallet's own browser**. The connect window has a direct button for it. Are you getting a specific error message?"
      ],
      opciones: [
        { label: 'Is it safe?', q: 'is my money safe' }
      ]
    },

    /* ══════════════ THE SERVICES ══════════════ */
    {
      topic: 'marketplace retired',
      boost: 1.5,
      keys: ['what is the marketplace', 'marketplace', 'market', 'p2p', 'peer to peer', 'buy usdt', 'sell usdt', 'buy crypto', 'sell crypto', 'cash', 'bank transfer', 'how does the marketplace work', 'p2p market', 'escrow', 'dispute'],
      answer: [
        "The **P2P marketplace was retired** and is no longer part of DecFreedom. There is no peer to peer buying or selling on the platform.\n\nTo exchange crypto inside your wallet you have the **Swap** (non custodial, 0.10% fee), and to trade there is **Spot**. Want me to explain either?"
      ],
      opciones: []
    },
    {
      topic: 'what is swap',
      accion: 'swap',
      keys: ['what is swap', 'swap', 'exchange', 'change coin', 'change token', 'convert', 'swap fees',
             'how does swap work', 'exchange one coin for another', 'trade tokens'],
      answer: [
        "**Swap** lets you exchange one coin for another instantly, straight from your own wallet.\n\nIt runs over a decentralized exchange, with a small platform fee. You pick what you give and what you want, and it's done in one operation."
      ],
      opciones: [
        { label: 'What is Spot?', q: 'what is spot' },
        { label: 'Is it safe?',   q: 'is my money safe' }
      ]
    },
    {
      topic: 'what is launchpad',
      accion: 'launchpad',
      keys: ['what is launchpad', 'launchpad', 'create a coin', 'create my coin', 'create a token',
             'launch a token', 'launch a coin', 'make my own coin', 'mint a token', 'create a cryptocurrency',
             'how does launchpad work', 'launchpad fee', 'issue a token'],
      answer: [
        "The **Launchpad** lets you create your own coin on BNB Smart Chain in minutes, no coding. You set the name, the logo and how much liquidity you lock.\n\nOne honest note: creating a coin doesn't give it value on its own, that depends on your project. The contract deploys itself and stays in your name."
      ],
      opciones: [
        { label: 'What is the Terminal?', q: 'what is terminal' },
        { label: 'Is it safe?', q: 'is my money safe' }
      ]
    },
    {
      topic: 'what is terminal',
      accion: 'terminal',
      keys: ['what is terminal', 'terminal', 'how does the terminal work', 'security scanner',
             'token scanner', 'check a coin', 'see the chart', 'analyze a token', 'chart', 'scan a token'],
      answer: [
        "The **Terminal** is a trading desk: a live chart, a scanner that checks whether a coin has known traps, and a swap window, all in one place.\n\nA green report doesn't promise profit, it only means no known trap was found. It's your analysis station: search a coin, read its chart, check its safety and swap from the same screen, non-custodial."
      ],
      opciones: [
        { label: 'What is the Shield?', q: 'what is shield' },
        { label: 'What is Spot?', q: 'what is spot' }
      ]
    },
    {
      topic: 'what is spot',
      accion: 'spot',
      keys: ['what is spot', 'spot', 'how does spot work', 'spot trading', 'spot fee', 'buy and sell now', 'buy and sell at market', 'trade at market'],
      answer: [
        "**Spot** lets you **buy and sell at market** from your own wallet, non-custodial. You pick the coin, set your capital and sign; it executes right away.\n\n**Only you can close your position**, nobody trades or closes for you. **We charge no fee**, just the network gas and the DEX fee. Trading carries risk: you can lose."
      ],
      opciones: [
        { label: 'What fees?', q: 'what does it cost' },
        { label: 'Is it safe?', q: 'is my money safe' }
      ]
    },
    {
      topic: 'what is staking',
      accion: 'aportar',
      keys: ['what is staking', 'staking', 'stake', 'rewards', 'what is rewards', 'how do rewards work', 'how does staking work', 'yield',
             'earn by staking', 'where do rewards come from', 'put funds to work', 'apy', 'apr', 'claim rewards', 'cashback'],
      answer: [
        'Staking is now called **Rewards**, and there is nothing to deposit.\n\nEvery month, half of what the platform charges across all its services goes into a pool. The pool is split among the wallets that **paid for a service that month**, in proportion to what they paid. When the month closes you claim and receive BNB in your wallet. No deposits, no lock, nobody holds your money.',
        'Rewards is revenue sharing: use a paid service (Analysis, Shield, Terminal, Launchpad, List Your Token, Swap) and that month you take part in the pool according to what you paid. It is not a fixed yield: if the platform charges little, the pool is small. Everything is visible in the public ledger of the section.'
      ]
    },
    {
      topic: 'what is shield',
      accion: 'shield',
      keys: ['what is shield', 'shield', 'wallet shield', 'protect my wallet', 'remove permissions',
             'revoke permissions', 'wallet security', 'address poisoning', 'get my funds out', 'scan my wallet',
             'what is wallet shield'],
      answer: [
        "**Wallet Shield** scans your wallet, lists the permissions you've granted and lets you revoke the dangerous ones. It also detects address poisoning and helps you move your funds out fast.\n\nWhatever has no permission can't be moved. It's your security layer: scan permissions, flag the risky ones, revoke by signing, and if something smells wrong, get your funds to safety."
      ],
      opciones: [
        { label: 'Is it safe?', q: 'is my money safe' },
        { label: 'How do I revoke?', q: 'how do i revoke permission' }
      ]
    },
    {
      topic: 'what is signals',
      accion: 'signals',
      keys: ['signals', 'what is signals', 'trading signals', 'signal', 'analysts', 'analyst', 'follow a trader', 'copy a signal', 'copy signal',
             'verified trader', 'certified traders', 'pro traders program', 'live desk', 'atlas', 'nova', 'helios', 'tide', 'forge',
             'fair value gap', 'fvg', 'order block', 'liquidity sweep', 'vwap', 'hit rate', 'rrb', 'win rate'],
      answer: [
        "**Signals** is the platform's marketplace of trading signals.\n\nFive house analysts (Atlas on BTC, Nova on ETH, Helios on SOL, Tide on XRP and Forge on BNB) publish signals with entry, target and stop, each with a different written strategy (fair value gap, liquidity sweep, squeeze breakout, daily VWAP and order block) on 5 and 15 minute charts. Every signal is scored automatically against the real Binance price: won, lost or expired. Nobody can edit the record, because your own browser recomputes it from the same public candles.\n\nTo see a full signal you follow the trader (single signal, monthly or yearly, paid from your wallet). In **Live desk** you see what each analyst is watching right now and how far price is from their entry. And if you trade well, the **Pro Traders Program** lets you publish your own signals and keep 75% of every unlock.",
        'Signals: entry, target and stop from five house analysts and from verified traders, scored automatically against the real price. A hit rate is shown only after 10 scored signals; two out of two is not 100%. Not financial advice.'
      ],
      opciones: [
        { label: 'How do I follow a trader?', q: 'follow a trader' },
        { label: 'What is the Shield?', q: 'what is shield' }
      ]
    },
    {
      topic: 'follow a trader',
      accion: 'signals',
      keys: ['follow a trader', 'how do i follow a trader', 'how do i pay for a signal', 'unlock a signal', 'signals plans', 'how much is a signal', 'following tab'],
      answer: [
        "In Signals, tap **Follow** on a trader's card (or on their name or photo) and pick a plan: single signal, monthly or yearly, paid from your wallet in BNB or USDT. From then on you see their entry, target, stop and explanation, their signals show under the **Following** tab and you can turn on the bell to be alerted when they post.\n\nBefore paying you can see their record for free: signals, won, lost, the hours they post and, for the house analysts, the strategy step by step."
      ]
    },
    {
      topic: 'what is the academy',
      accion: 'academy',
      keys: ['what is the academy', 'academy', 'course', 'courses', 'learn', 'classes', 'i want to learn',
             'teach me', 'study', 'where do i learn', 'learn to trade', 'trading course', 'learn trading',
             'is there training', 'video classes'],
      answer: [
        "Yes. **DecFreedom Academy** is the learning side: classes with exams, audiobooks and my full strategy, from zero to advanced, from what crypto is to reading the market.\n\nThe idea is that you **understand what you're doing** when you trade on Spot: reading a chart, managing risk and deciding with criteria. It's education, never financial advice."
      ],
      opciones: [
        { label: 'What is Spot', q: 'what is spot' },
        { label: 'How do I start?', q: 'how do i start' }
      ]
    },
    {
      topic: 'install the app',
      accion: 'instalar',
      keys: ['install the app', 'install', 'app', 'application', 'download', 'have it on my phone',
             'install on phone', 'how do i install it', 'get the app', 'pwa'],
      answer: [
        "DecFreedom installs as an app. On desktop there's an **Install** button in the top menu; on mobile, from your browser's menu. It opens with its own icon, full screen, and works even on a slow connection.",
        "Yes, it installs, look for **Install** in the menu. One heads-up: if you install it on mobile, the wallet can't connect inside the app. To trade from a phone it's better to open it through the MetaMask or Trust browser."
      ],
      opciones: [
        { label: 'How do I connect my wallet?', q: 'how do i connect my wallet' }
      ]
    },

    /* ══════════════ MONEY QUESTIONS (answered with real numbers, no promises) ══════════════ */
    {
      topic: 'how much will i earn',
      keys: ['how much will i earn', 'how much do i earn', 'how much can i earn', 'how much can i make',
             'what return', 'what returns', 'monthly return', 'how much per month', 'roi', 'apy', 'apr',
             'how much with 1000', 'if i invest 1000', 'if i invest 100', 'how much does it make', 'profit per month'],
      answer: [
        "I'll be honest, not sell you a promise.\n\n**There's no guaranteed return and nobody trades for you here.** On Spot you buy and sell yourself; what you make (or lose) depends on the market and your decisions. Anyone promising you a monthly percentage is lying to you.",
        "I won't give you a number, it would be made up. This is trading you do yourself, not a yield product.\n\nWhat we do give you are **tools to decide better** (the Analysis section) and the guarantee that your money is yours the whole time."
      ],
      opciones: [
        { label: 'What if the price drops?', q: 'what if the price drops' },
        { label: 'How much should I invest?', q: 'how much should i invest' }
      ]
    },
    {
      topic: 'how much should i invest',
      keys: ['how much should i invest', 'how much do you recommend', 'what amount should i put',
             'is 300 ok', 'is 500 enough', 'how much should i put', 'how much to put in', 'is that enough',
             'is it too little', 'is it too much', 'what do you recommend investing'],
      answer: [
        "My honest recommendation: **start with what you can afford to risk** while you get to know the platform.\n\nTrading carries risk and nobody operates for you, so there's no magic amount. Begin small, learn how everything behaves, and only then decide.",
        "Less about the amount and more about this: it should be money you can **afford to risk**. The golden rule: **never money you'll need soon.** Keep a bit of BNB for gas and start small."
      ],
      opciones: [
        { label: 'How much will I earn?', q: 'how much will i earn' },
        { label: 'How do I start?', q: 'how do i start' }
      ]
    },
    {
      topic: 'what if the price drops',
      keys: ['what if the price drops', 'what if it drops', 'what if the price falls', 'can i lose',
             'can i lose money', 'is there risk', 'what risk', 'what are the risks', 'is it risky',
             'what if the market crashes', 'can i lose it all', 'what if it goes down'],
      answer: [
        "Yes, you can lose. I'll say it straight because I'd rather you know up front.\n\nOn Spot you buy a coin; if its price drops, your position is worth less. **You decide** whether to sell and take the loss or wait for a recovery. Nobody closes for you: the control (and the risk) is yours.",
        "It can happen, and it's worth being clear about. If you buy and the price falls, you lose value until it climbs back.\n\nSince **only you close your position**, you decide when to exit. That's why it's best to trade with money you can leave untouched for a while."
      ],
      more: [
        "Two things that help:\n\n**Study before you enter.** That's what the Analysis section is for: liquidity maps, Footprint, structure, context to decide better.\n**Large coins** (BNB, BTC, ETH) are more likely to recover than a small one.\n\nAnd never put in money you'll need next week."
      ],
      opciones: [
        { label: 'Is my money safe?', q: 'is my money safe' }
      ]
    },
    {
      topic: 'difference with other exchanges',
      keys: ['difference with other exchanges', 'difference with binance', 'vs binance', 'compared to binance',
             'better than binance', 'coinbase', 'kucoin', 'other exchanges', 'why here', 'what makes you different',
             'how is this different', 'why not binance'],
      answer: [
        "The big difference: **on Binance you deposit your money into their platform. Here you deposit nothing.**\n\nYour wallet stays yours, and when you trade you grant a permission for an amount you set and can withdraw. No sign-up, no KYC, we don't ask anyone for documents.",
        "On a normal exchange you hand over the money and trust them to give it back. Here that never happens: **it never leaves your wallet.**\n\nThe trade-off: you're responsible for your wallet. If you lose your keys, there's no support desk that can recover them."
      ],
      opciones: [
        { label: 'Is this a scam?', q: 'is this a scam' },
        { label: 'Is my money safe?', q: 'is my money safe' }
      ]
    },

    /* ══════════════ GAS & PROBLEMS ══════════════ */
    {
      topic: 'what is gas',
      keys: ['what is gas', 'gas', 'how do i top up gas', 'what is the gas for', 'how much gas',
             'im out of gas', 'top up gas', 'deposit gas', 'bnb for gas', 'network fee', 'running out of gas'],
      answer: [
        "Gas is what each operation on the network (BNB Smart Chain) costs. Your wallet pays it directly when you sign, it's not ours.\n\nEach operation costs a few cents. Just keep a little **BNB** in your wallet and you're covered.",
        "It's the network fee for each transaction you sign. It's paid in **BNB** and goes to the network, not to DecFreedom. Keep a bit of BNB in your wallet so you can always operate."
      ],
      opciones: [
        { label: 'What does it cost?', q: 'what does it cost' }
      ]
    },
    {
      topic: 'i lost money',
      keys: ['i lost money', 'i am losing money', 'im in the red', 'im at a loss', 'im losing',
             'it made me lose', 'my investment dropped', 'im negative', 'i lost', 'losing money', 'down money'],
      answer: [
        "I'll be straight with you: **trading carries risk and there are no guaranteed profits.** On Spot you decide when to buy and sell, and the market doesn't always cooperate.\n\nTell me your case and we'll look at it together.",
        "One important thing: if you haven't sold, the loss isn't locked in. You still hold the coin, and its price can come back. Selling now is what would make the loss real.\n\nAnd remember: nobody operates for you here, so the decision is yours."
      ],
      contactCard: true
    },
    {
      topic: 'bots retired',
      boost: 1.6,
      keys: ['bot', 'bots', 'grid bot', 'gridbot', 'grid', 'dca', 'accumulator', 'cash out', 'cashout', 'create a bot', 'my bots',
             'automated trading', 'trading bot', 'trading bots', 'auto trading', 'bot subscription', 'open a bot', 'futures', 'limit order', 'take profit', 'stop loss', 'tp and sl', 'long', 'short'],
      answer: [
        "The **trading bots** (Smart Grid, DCA, Accumulator and Cash Out), **futures** and **limit/TP/SL orders** were **retired in December 2026** and are no longer part of DecFreedom. **There is no automated trading**: you trade yourself.\n\nWhat we offer today: **Spot** (at market, no fee from us, only you close), **Swap**, **Launchpad**, **List Your Token**, **Terminal**, **Shield** and the **Analysis** section (17 tools, one pass unlocks all: $12/month or $100/year). Everything is non custodial. Want to hear about any of them?"
      ],
      opciones: []
    },
    {
      topic: 'social media',
      keys: ['social', 'social media', 'socials', 'your socials', 'our socials', 'networks', 'social networks',
             'follow you', 'where do i follow', 'where to follow', 'follow', 'official accounts', 'official channels',
             'profiles', 'give me your socials', 'all your socials', 'where do you post'],
      answer: [
        "Here are our **official channels** at DecFreedom:\n\n• Telegram (community): https://t.me/DecFreedom\n• X: https://x.com/DecFreedom\n• Instagram: https://www.instagram.com/decfreedom\n• Threads: https://www.threads.com/@decfreedom\n• Facebook: https://www.facebook.com/profile.php?id=61595121668424\n• YouTube: https://www.youtube.com/@DecFreedom\n• LinkedIn: https://www.linkedin.com/in/DecFreedom\n\nWe're most active in the **Telegram community**, where you get the fastest reply."
      ],
      opciones: []
    },
    {
      topic: 'instagram',
      keys: ['instagram', 'insta', 'ig', 'your instagram', 'the instagram', 'do you have instagram', 'instagram account',
             'give me your instagram', 'send me your instagram', 'official instagram', 'instagram profile'],
      answer: ["Our official **Instagram**: https://www.instagram.com/decfreedom"],
      opciones: []
    },
    {
      topic: 'youtube',
      keys: ['youtube', 'yt', 'youtube channel', 'your youtube', 'do you have youtube', 'the youtube', 'official youtube',
             'give me your youtube', 'send me your youtube', 'your videos', 'video channel'],
      answer: ["Our **YouTube** channel: https://www.youtube.com/@DecFreedom"],
      opciones: []
    },
    {
      topic: 'facebook',
      keys: ['facebook', 'fb', 'the facebook', 'your facebook', 'do you have facebook', 'facebook page',
             'facebook profile', 'give me your facebook', 'send me your facebook', 'official facebook'],
      answer: ["Our **Facebook**:\n\n• Page: https://www.facebook.com/profile.php?id=61595121668424\n• Professional profile: https://www.facebook.com/profile.php?id=61595479222906"],
      opciones: []
    },
    {
      topic: 'linkedin',
      keys: ['linkedin', 'linked in', 'the linkedin', 'your linkedin', 'do you have linkedin', 'linkedin page',
             'give me your linkedin', 'send me your linkedin', 'official linkedin', 'linkedin profile'],
      answer: ["Our **LinkedIn**: https://www.linkedin.com/in/DecFreedom"],
      opciones: []
    },
    {
      topic: 'threads',
      keys: ['threads', 'the threads', 'your threads', 'do you have threads', 'give me your threads', 'send me your threads', 'official threads'],
      answer: ["Our **Threads**: https://www.threads.com/@decfreedom"],
      opciones: []
    },
    {
      topic: 'x twitter',
      keys: ['twitter', 'the twitter', 'your twitter', 'do you have twitter', 'give me your twitter', 'send me your twitter',
             'x account', 'your x', 'twitter account', 'official twitter'],
      answer: ["Our **X** account (formerly Twitter): https://x.com/DecFreedom"],
      opciones: []
    },
    {
      topic: 'email',
      keys: ['email', 'e-mail', 'mail', 'emails', 'your email', 'your mail', 'give me your email', 'send me your email',
             'official email', 'email you', 'contact email', 'gmail', 'by email', 'do you have email'],
      answer: [
        "You can write to any of our **official emails**:\n\n• support@decfreedom.com\n• supportdecfreedom@gmail.com\n\nNote: email takes us **longer** to answer. For a fast reply, use the **Telegram community**: https://t.me/DecFreedom"
      ],
      opciones: []
    },
    {
      topic: 'contact',
      keys: ['contact', 'talk to someone', 'talk to a person', 'support', 'human help', 'customer service',
             'who runs this', 'telegram', 'whatsapp', 'group', 'community', 'you are not helping', 'help'],
      answer: [
        "Of course. You can message me directly or drop into the community, where there are more people using the platform.",
        "Here's where to find us. If it's about your specific case, a direct message is best."
      ],
      contactCard: true
    }
  ] };
})();
