# Vanity Address Finder

[Open the live site](https://tarassudo.github.io/ton-vanity-address/) · [Review the published files](https://github.com/TarasSudo/ton-vanity-address/tree/gh-pages)

Generate new TON (W5R1 and WalletTg), Bitcoin, Litecoin, Bitcoin Cash, Dogecoin, Zcash, TRON, Solana and EVM addresses with custom endings in a browser. Choose up to ten endings, case matching and the number of workers. The interface supports English and Ukrainian.

## Build locally

Use Node.js 22, npm, Zig 0.14.1 and Python 3. From the repository root run

```sh
cd browser
npm ci --ignore-scripts
zig c++ -target wasm32-freestanding -msimd128 -O3 -nostdlib -Wl,--no-entry -Wl,--export=run -Wl,--export=buffer batch.cpp -o batch.wasm
npm run build
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/ in a modern browser. The static site consists of index.html, style.css and app.js. The build embeds the public BIP39 English word list and the compiled WebAssembly module in the JavaScript bundles.

## Review the data flow

- [worker.js](browser/worker.js) generates independent random entropy with crypto.getRandomValues, derives keys, checks addresses and returns matches to the tab via postMessage. [batch.cpp](browser/batch.cpp) builds [seeds.cpp](seeds.cpp) for WebAssembly. Each worker checks the accelerated derivation against Web Crypto on startup.
- [ui.js](browser/ui.js) keeps matches in memory. Only the language preference goes into localStorage. Copying places the full phrase on your device clipboard. Export creates a local plaintext JSONL file containing all matches and phrases.
- Opening a block explorer link discloses the public address to that explorer. The search itself requires no blockchain API, analytics or remote service.
- [index.html](browser/index.html) restricts page connections with a Content Security Policy. Review the worker code and dependencies too. A page policy alone cannot establish the behavior of separately loaded workers.

## Check in your browser

Open Developer Tools, select Network, clear the log and start a search for a short ending. The worker is bundled into app.js. Once Ready appears, disconnect before pressing Start. Observe the counter offline. You can inspect results and export locally while offline. For verification, build the reviewed source yourself. A hosted copy can differ from this repository.

The optional [WebGPU worker](browser/gpu.js) runs alongside CPU workers. It checks a sample and each match against Web Crypto. Hardware and driver support vary. CPU workers continue if GPU initialization fails.

Ethereum uses the BIP39 path m/44'/60'/0'/0/0 and EIP-55 formatting. Solana uses m/44'/501'/0'/0' and Base58. Both export the path with each match.

W5R1 uses a 12-word BIP39 phrase. WalletTg uses two 12-word sets and requires a separate compatible deployment and rotation tool. Verify recovery and the address before use.

## Additional address formats

[Network configuration](browser/networks.js) lists paths and explorer URLs. Bitcoin and Litecoin use BIP86-style Taproot with coin types 0 and 2. Bitcoin Cash uses CashAddr P2PKH, Dogecoin uses P2PKH, Zcash uses transparent t1 and TRON uses Base58Check. Their BIP44 coin types are 145, 3, 133 and 195 respectively.

Ethereum, HyperEVM, BNB Smart Chain, Base, Arc, Robinhood, Monad, Arbitrum, Polygon, Avalanche C-Chain and Optimism share the same EVM address for a given phrase and path. Network support and derivation paths differ between wallet apps. Confirm recovery before funding.

Select one or more networks. Each generated phrase is checked across the selected formats. The EVM group uses one Ethereum derivation per phrase. Only compatible endings are checked. Match tabs filter the view and the export includes all matches. A custom TXT list stays in the tab.

## Assets

Network marks are bundled locally from [Web3 Icons](https://web3icons.io/) via @web3icons/core 4.0.62 (MIT).

The English list is the [BIP39 word list](https://github.com/bitcoin/bips/blob/master/bip-0039/english.txt). The inline marks use the [Telegram icon](https://telegram.org/img/website_icon.svg?4) and an adapted [TON icon](https://ton.org/assets/favicon.svg).
