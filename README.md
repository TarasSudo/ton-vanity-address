# Vanity Address Finder

[Open the live site](https://tarassudo.github.io/ton-vanity-address/) · [Review the published files](https://github.com/TarasSudo/ton-vanity-address/tree/gh-pages)

Generate new TON (W5R1 and WalletTg), Bitcoin, Litecoin, Bitcoin Cash, Dogecoin, Zcash, TRON, Solana and EVM addresses with custom endings in a browser. Choose up to ten endings, case matching and the number of workers. The interface supports English (default) and Ukrainian. In Ukrainian, a found word is followed by its translation.

## Build locally

Use Node.js 22, npm, Zig 0.14.1 and Python 3. From the repository root run

```sh
cd browser
npm ci --ignore-scripts
zig c++ -target wasm32-freestanding -msimd128 -O3 -nostdlib -s -Wl,--no-entry -Wl,--export=run -Wl,--export=buffer batch.cpp -o batch.wasm
npm run build
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/ in a modern browser. The static site consists of index.html, style.css and app.js. The build embeds the public BIP39 English word list and the compiled WebAssembly module in the JavaScript bundles.

## Review the data flow

- [worker.js](browser/worker.js) generates independent random entropy with crypto.getRandomValues, derives keys, checks addresses and returns matches to the tab via postMessage. [batch.cpp](browser/batch.cpp) builds [seeds.cpp](seeds.cpp) for WebAssembly. Each worker checks the accelerated derivation against Web Crypto on startup.
- [ui.js](browser/ui.js) keeps matches in memory. The language and the last search settings (no phrases) go into localStorage. **Keep in this browser** also stores matches there, with plaintext phrases, until **Delete saved wallets** is pressed. Nothing goes into cookies, and other pages on the same origin can read localStorage. Copying places the full phrase on your device clipboard. Export creates a local plaintext JSONL file containing all matches and phrases.
- Opening a block explorer link discloses the public address to that explorer. The search itself requires no blockchain API, analytics or remote service.
- [index.html](browser/index.html) restricts page connections with a Content Security Policy. Review the worker code and dependencies too. A page policy alone cannot establish the behavior of separately loaded workers.

## Check in your browser

Open Developer Tools, select Network, clear the log and start a search for a short ending. The worker is bundled into app.js. Once Ready appears, disconnect before pressing Start. Observe the counter offline. You can inspect results and export locally while offline. For verification, build the reviewed source yourself. A hosted copy can differ from this repository.

The [WebGPU worker](browser/gpu.js) runs alongside CPU workers by default where a hardware adapter exists, and a small switch turns it off. It checks a sample and each match against Web Crypto. Hardware and driver support vary. CPU workers continue if GPU initialization fails.

Ethereum uses the BIP39 path m/44'/60'/0'/0/0 and EIP-55 formatting. Solana uses m/44'/501'/0'/0' and Base58. Both export the path with each match.

W5R1 uses a 12-word BIP39 phrase. WalletTg uses two 12-word sets, and the Activator tab deploys it and rotates its key. Verify recovery and the address before use.

## Additional address formats

[Network configuration](browser/networks.js) lists paths and explorer URLs. Bitcoin and Litecoin use BIP86-style Taproot with coin types 0 and 2. Bitcoin Cash uses CashAddr P2PKH, Dogecoin uses P2PKH, Zcash uses transparent t1 and TRON uses Base58Check. Their BIP44 coin types are 145, 3, 133 and 195 respectively.

Ethereum, HyperEVM, BNB Smart Chain, Base, Arc, Robinhood, Monad, Arbitrum, Polygon, Avalanche C-Chain and Optimism share the same EVM address for a given phrase and path. Network support and derivation paths differ between wallet apps. Confirm recovery before funding.

WalletTg addresses follow the [official derivation](https://docs.ton.org/contracts/standard/wallets/telegram/integrate). The first 12 words are the address anchor and sign until the key is rotated on-chain to the second 12.

Select one or more networks. Each generated phrase is checked across the selected formats. The EVM group uses one Ethereum derivation per phrase. Only compatible endings are checked, and the page names the characters that do not fit each network. **Fix automatically** adapts endings per network: it drops _ and -, changes letter case, then tries lookalikes such as o → 0. Networks where the ending already fits keep it unchanged. Match tabs filter the view and the export includes all matches. A custom TXT list stays in the tab.

## TON multisig

Choose **Multisig** as the wallet type, enter the signer addresses and the number of required signatures. The page then searches for an address of the official [multisig v2](https://github.com/ton-blockchain/multisig-contract-v2) contract with your ending. [multisig.js](browser/multisig.js) embeds the compiled code published in that repository, the same code that [multisig.ton.org](https://multisig.ton.org/) requires.

- Each attempt changes only `next_order_seqno`, the number of the first order. Signers and threshold stay as entered, there are no proposers, and orders are numbered one after another. The first order must use the Order ID shown with the match. Each later order adds 1.
- A multisig has no phrase of its own. The match contains public data only: signers, threshold, first Order ID, StateInit and a `ton://transfer` deployment link that sends 0.1 TON. Keep the export until the contract is deployed, because the address cannot be deployed without its StateInit.
- EQ and UQ are two spellings of the same account with different endings. Explorers and multisig.ton.org show contracts as EQ.
- After deployment, compare the signers and threshold at multisig.ton.org and make a small test transfer before funding the address.

## Activator

The **Activator** tab takes a TON match from the search, including wallets kept in the browser. [activate.js](browser/activate.js) rebuilds the contract state from the phrase or the signers and stops if it does not produce the same address. It then builds a transfer link for Tonkeeper (`tonkeeper://`), MyTonWallet (`mtw://`) or any other wallet (`ton://`) with the StateInit, which any other wallet that holds TON can send. The tab makes no network requests, and phrases are not part of the link.

- **W5R1** is deployed with an empty message. The first outgoing transfer would deploy it as well.
- **WalletTg** is deployed and its key is rotated from the first 12 words to the second 12 in the same transfer. The [signed request](https://docs.ton.org/contracts/standard/wallets/telegram/messages) expires after 24 hours and works once.
- **Multisig** is deployed with an empty message.

## Assets

Network marks are bundled locally from [Web3 Icons](https://web3icons.io/) via @web3icons/core 4.0.62 (MIT).

[english.txt](english.txt) is the [BIP39 word list](https://github.com/bitcoin/bips/blob/master/bip-0039/english.txt). [english-large.txt](english-large.txt) holds the 105,145 words of 3–9 letters from the public domain [ENABLE list](https://github.com/dolph/dictionary/blob/master/enable1.txt). It only supplies search targets and is never used for seed phrases. [ukrainian.txt](ukrainian.txt) holds Ukrainian translations. Those of the BIP39 words and of most other words of 3–5 letters were written for this project without checking them against a dictionary. The rest come from English Wiktionary through [this extract](https://en.wiktionary.org/wiki/User:Matthias_Buchmeier/en-uk-a) of 1 September 2020, reduced to one translation per word, so the file is available under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The inline marks use the [Telegram icon](https://telegram.org/img/website_icon.svg?4) and an adapted [TON icon](https://ton.org/assets/favicon.svg).
