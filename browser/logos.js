import icon0 from '@web3icons/core/svgs/networks/background/ton.svg.js';
import icon1 from '@web3icons/core/svgs/networks/background/bitcoin.svg.js';
import icon2 from '@web3icons/core/svgs/networks/background/ethereum.svg.js';
import icon3 from '@web3icons/core/svgs/networks/background/solana.svg.js';
import icon4 from '@web3icons/core/svgs/networks/background/hyper-evm.svg.js';
import icon5 from '@web3icons/core/svgs/networks/background/tron.svg.js';
import icon6 from '@web3icons/core/svgs/networks/background/binance-smart-chain.svg.js';
import icon7 from '@web3icons/core/svgs/networks/background/base.svg.js';
import icon8 from '@web3icons/core/svgs/networks/background/arc.svg.js';
import icon9 from '@web3icons/core/svgs/networks/background/robinhood.svg.js';
import icon10 from '@web3icons/core/svgs/networks/background/monad.svg.js';
import icon11 from '@web3icons/core/svgs/networks/background/arbitrum-one.svg.js';
import icon12 from '@web3icons/core/svgs/networks/background/polygon.svg.js';
import icon13 from '@web3icons/core/svgs/networks/background/avalanche.svg.js';
import icon14 from '@web3icons/core/svgs/networks/background/optimism.svg.js';
import icon15 from '@web3icons/core/svgs/tokens/background/ZEC.svg.js';
import icon16 from '@web3icons/core/svgs/tokens/background/DOGE.svg.js';
import icon17 from '@web3icons/core/svgs/networks/background/litecoin.svg.js';
import icon18 from '@web3icons/core/svgs/tokens/background/BCH.svg.js';
const logos={'TON':icon0,'Bitcoin':icon1,'Ethereum':icon2,'Solana':icon3,'Hyperliquid':icon4,'TRON':icon5,'BNB':icon6,'Base':icon7,'Arc':icon8,'Robinhood':icon9,'Monad':icon10,'Arbitrum':icon11,'Polygon':icon12,'Avalanche':icon13,'Optimism':icon14,'Zcash':icon15,'Dogecoin':icon16,'Litecoin':icon17,'Bitcoin Cash':icon18};


const ns='http://www.w3.org/2000/svg';
const symbols=document.querySelector('.symbols');
for(const [name,source] of Object.entries(logos)){
  const svg=new DOMParser().parseFromString(source,'image/svg+xml').documentElement;
  const symbol=document.createElementNS(ns,'symbol');
  symbol.id='coin-'+name.replaceAll(' ','-');
  symbol.setAttribute('viewBox',svg.getAttribute('viewBox'));
  symbol.setAttribute('fill','none');
  symbol.append(...svg.childNodes);
  symbols.append(symbol);
}
export function logo(name){
  const icon=document.createElementNS(ns,'svg');
  icon.setAttribute('class','coin');
  icon.setAttribute('aria-hidden','true');
  const use=document.createElementNS(ns,'use');
  use.setAttribute('href','#coin-'+name.replaceAll(' ','-'));
  icon.append(use);
  return icon;
}
