# TON Vanity Address Finder

[Open the live site](https://tarassudo.github.io/ton-vanity-address/) · [Review the published files](https://github.com/TarasSudo/ton-vanity-address/tree/gh-pages)

Generate new W5R1 and WalletTg addresses with custom endings in a browser. Choose up to ten endings, case matching and the number of workers. The interface supports English and Ukrainian.

## Build locally

Use Node.js 22, npm, Zig 0.14.1 and Python 3. From the repository root run

```sh
cd browser
npm ci --ignore-scripts
zig c++ -target wasm32-freestanding -msimd128 -O3 -nostdlib -Wl,--no-entry -Wl,--export=run -Wl,--export=buffer batch.cpp -o batch.wasm
npm run build
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/ in a modern browser. The static site consists of index.html, style.css, app.js and search.js. The build embeds the public BIP39 English word list and the compiled WebAssembly module in the JavaScript bundles.

## Review the data flow

- [worker.js](browser/worker.js) generates independent random entropy with crypto.getRandomValues, derives keys, checks addresses and returns matches to the tab via postMessage. [batch.cpp](browser/batch.cpp) builds [seeds.cpp](seeds.cpp) for WebAssembly. Each worker checks the accelerated derivation against Web Crypto on startup.
- [ui.js](browser/ui.js) keeps matches in memory. Only the language preference goes into localStorage. Copying places the full phrase on your device clipboard. Export creates a local plaintext JSONL file containing all matches and phrases.
- Opening a Tonviewer link discloses the public address to that explorer. The search itself requires no blockchain API, analytics or remote service.
- [index.html](browser/index.html) restricts page connections with a Content Security Policy. Review the worker code and dependencies too. A page policy alone cannot establish the behavior of separately loaded workers.

## Check in your browser

Open Developer Tools, select Network, clear the log and start a search for a short ending. Expect local worker script requests. Once the workers load, switch the browser offline and watch the match counter. You can inspect results and export locally while offline. For verification, build the reviewed source yourself. A hosted copy can differ from this repository.

W5R1 uses a 12-word BIP39 phrase. WalletTg uses two 12-word sets and requires a separate compatible deployment and rotation tool. Verify recovery and the address before use.

## Assets

The English list is the [BIP39 word list](https://github.com/bitcoin/bips/blob/master/bip-0039/english.txt). The inline marks use the [Telegram icon](https://telegram.org/img/website_icon.svg?4) and an adapted [TON icon](https://ton.org/assets/favicon.svg).
