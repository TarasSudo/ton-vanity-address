// Rebuilds a found TON wallet from its export row and prepares the message that activates it.
// Nothing here touches the network. The link is sent from any other wallet that holds TON.
import {ed25519} from '@noble/curves/ed25519';
import {sha256,sha512} from '@noble/hashes/sha2';
import {hmac} from '@noble/hashes/hmac';
import {bytesToHex,concatBytes as join,hexToBytes,utf8ToBytes as bytes} from '@noble/hashes/utils';
import {cell,friendly,fromBase64,parseAddress,parseBoc,serialize,stateInit,toBase64,transferLink,uint} from './ton.js';
import {maxSigners,multisigState} from './multisig.js';
import dictionary from '../english.txt';

// Compiled contracts and their representation hashes.
// W5R1: https://github.com/ton-blockchain/wallet-contract-v5
// WalletTg trampoline: https://docs.ton.org/contracts/standard/wallets/telegram/contract
const codes={
  W5R1:['20834b7b72b112147e1b2fb457b84e74d1a30f04f737d4f62a668e9552d2b72f',
    'te6ccgECFAEAAoEAART/APSkE/S88sgLAQIBIAINAgFIAwQC3NAg10nBIJFbj2Mg1wsfIIIQZXh0br0hghBzaW50vbCSXwPgghBleHRuuo60gCDXIQHQdNch+kAw+kT4KPpEMFi9kVvg7UTQgQFB1yH0BYMH9A5voTGRMOGAQNchcH/bPOAxINdJgQKAuZEw4HDiEA8CASAFDAIBIAYJAgFuBwgAGa3OdqJoQCDrkOuF/8AAGa8d9qJoQBDrkOuFj8ACAUgKCwAXsyX7UTQcdch1wsfgABGyYvtRNDXCgCAAGb5fD2omhAgKDrkPoCwBAvIOAR4g1wsfghBzaWduuvLgin8PAeaO8O2i7fshgwjXIgKDCNcjIIAg1yHTH9Mf0x/tRNDSANMfINMf0//XCgAK+QFAzPkQmiiUXwrbMeHywIffArNQB7Dy0IRRJbry4IVQNrry4Ib4I7vy0IgikvgA3gGkf8jKAMsfAc8Wye1UIJL4D95w2zzYEAP27aLt+wL0BCFukmwhjkwCIdc5MHCUIccAs44tAdcoIHYeQ2wg10nACPLgkyDXSsAC8uCTINcdBscSwgBSMLDy0InXTNc5MAGk6GwShAe78uCT10rAAPLgk+1V4tIAAcAAkVvg69csCBQgkXCWAdcsCBwS4lIQseMPINdKERITAJYB+kAB+kT4KPpEMFi68uCR7UTQgQFB1xj0BQSdf8jKAEAEgwf0U/Lgi44UA4MH9Fvy4Iwi1woAIW4Bs7Dy0JDiyFADzxYS9ADJ7VQAcjDXLAgkji0h8uCS0gDtRNDSAFETuvLQj1RQMJExnAGBAUDXIdcKAPLgjuLIygBYzxbJ7VST8sCN4gAQk1vbMeHXTNA='],
  WalletTg:['9149ae51c1e4689710cebf7830297b16acfbadb363a920a537893e7ffeeca768',
    'te6ccgEBAQEAGgAAMP8AIJgh10mDCLnyQN+Ahfgz0O0eIO1T2WlCfjk=']
};
const walletId={W5R1:0x7fffff11,WalletTg:0x7fff7f11};
const words=dictionary.trim().split(/\s+/);
const bits=data=>Array.from(data,x=>uint(x,8)).join('');

function codeOf(kind){
  const [hash,boc]=codes[kind];
  const code=parseBoc(fromBase64(boc));
  if(bytesToHex(code.hash)!==hash) throw Error('Contract code mismatch');
  return code;
}
function validPhrase(list){
  if(list.length!==12) return false;
  const indexes=list.map(x=>words.indexOf(x));
  if(indexes.includes(-1)) return false;
  const all=indexes.map(x=>uint(x,11)).join('');
  const entropy=Uint8Array.from(all.slice(0,128).match(/.{8}/g),x=>parseInt(x,2));
  return uint(sha256(entropy)[0],8).slice(0,4)===all.slice(128);
}
// BIP39 without a passphrase, then SLIP-0010 at m/44'/607'/0'.
async function keyOf(list){
  if(!validPhrase(list)) throw Error('Invalid phrase');
  const key=await crypto.subtle.importKey('raw',bytes(list.join(' ')),'PBKDF2',false,['deriveBits']);
  const seed=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes('mnemonic'),iterations:2048,hash:'SHA-512'},key,512));
  let node=hmac(sha512,bytes('ed25519 seed'),seed);
  for(const index of [44,607,0]){
    const input=new Uint8Array(37);
    input.set(node.subarray(0,32),1);
    new DataView(input.buffer).setUint32(33,index+0x80000000);
    node=hmac(sha512,node.subarray(32),input);
  }
  const secret=node.slice(0,32);
  return {secret,pub:ed25519.getPublicKey(secret)};
}
// Replaces the first key with the second one in the same transaction that deploys the wallet.
// Format: https://docs.ton.org/contracts/standard/wallets/telegram/messages
function rotation(hash,current,next,validUntil){
  const proof=cell(bits(bytes('KEY_ROTATION'))+uint(0,8)+bits(hash));
  const mask=sha256(join(next.secret,bytes('keyChangeSaltV1')));
  const refs=[cell(bits(ed25519.sign(proof.hash,next.secret))),cell(bits(current.secret.map((x,i)=>x^mask[i])))];
  const request=uint(0xfbba99c7,32)+uint(walletId.WalletTg,32)+uint(validUntil,32)+uint(0,32)+bits(next.pub);
  const signature=ed25519.sign(cell(request,refs).hash,current.secret);
  return toBase64(serialize(cell(bits(signature)+request,refs)));
}
export const activatable=['W5R1','WalletTg','Multisig'];
// Returns {kind,address,link(nanotons)} or throws when the row does not produce its own address.
export async function prepare(row){
  const kind=row.wallet;
  let state,body=()=>'';
  if(kind==='Multisig'){
    const signers=row.signers.map(parseAddress),threshold=row.threshold;
    if(!signers.length||signers.length>maxSigners||signers.includes('')||new Set(signers).size!==signers.length) throw Error('Invalid signers');
    if(!Number.isInteger(threshold)||threshold<1||threshold>signers.length) throw Error('Invalid threshold');
    if(!/^\d{1,16}$/.test(row.firstOrderId)) throw Error('Invalid order');
    state=multisigState({signers,threshold},row.firstOrderId);
  } else if(kind==='W5R1'||kind==='WalletTg'){
    const list=row.phrase.trim().split(/\s+/);
    if(list.length!==(kind==='W5R1'?12:24)) throw Error('Invalid phrase');
    const key=await keyOf(list.slice(0,12));
    if(kind==='W5R1') state=stateInit(codeOf(kind),cell('1'+uint(0,32)+uint(walletId[kind],32)+bits(key.pub)+'0'));
    else {
      const next=await keyOf(list.slice(12));
      state=stateInit(codeOf(kind),cell(uint(0,8)+uint(0,32)+uint(walletId[kind],32)+bits(key.pub)));
      body=()=>rotation(state.hash,key,next,Math.floor(Date.now()/1000)+86400);
    }
  } else throw Error('Unsupported wallet');
  if(parseAddress(row.address)!=='0:'+bytesToHex(state.hash)) throw Error('Address mismatch');
  const init=state.stateInit(),target=friendly(state.hash,false);
  return {kind,address:row.address,link:nanotons=>transferLink(target,nanotons,init,body())};
}
