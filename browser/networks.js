export const networks = {
  TON: {format:'ton', prefix:'UQ', sample:'_OK', explorer:'https://tonviewer.com/'},
  Bitcoin: {format:'taproot', coin:0, prefix:'bc1p', explorer:'https://mempool.space/address/'},
  Ethereum: {format:'evm', explorer:'https://etherscan.io/address/'},
  Solana: {format:'sol', prefix:'', sample:'SOL', explorer:'https://explorer.solana.com/address/'},
  Hyperliquid: {format:'evm', explorer:'https://hyperevmscan.io/address/'},
  TRON: {format:'base58', coin:195, prefix:'T', explorer:'https://tronscan.org/#/address/'},
  BNB: {format:'evm', explorer:'https://bscscan.com/address/'},
  Base: {format:'evm', explorer:'https://basescan.org/address/'},
  Arc: {format:'evm'},
  Robinhood: {format:'evm'},
  Monad: {format:'evm', explorer:'https://monadscan.com/address/'},
  Arbitrum: {format:'evm', explorer:'https://arbiscan.io/address/'},
  Polygon: {format:'evm', explorer:'https://polygonscan.com/address/'},
  Avalanche: {format:'evm', explorer:'https://snowtrace.io/address/'},
  Optimism: {format:'evm', explorer:'https://optimistic.etherscan.io/address/'},
  Zcash: {format:'base58', coin:133, prefix:'t1', explorer:'https://blockchair.com/zcash/address/'},
  Dogecoin: {format:'base58', coin:3, prefix:'D', explorer:'https://blockchair.com/dogecoin/address/'},
  Litecoin: {format:'taproot', coin:2, prefix:'ltc1p', explorer:'https://blockchair.com/litecoin/address/'},
  'Bitcoin Cash': {format:'cash', coin:145, prefix:'q', explorer:'https://blockchair.com/bitcoin-cash/address/'}
};
export function pathFor(chain){
  const {format,coin}=networks[chain];
  if(format==='evm') return "m/44'/60'/0'/0/0";
  if(format==='sol') return "m/44'/501'/0'/0'";
  const purpose=format==='taproot'?86:44;
  return 'm/'+purpose+"'/"+coin+"'/0'/0/0";
}
