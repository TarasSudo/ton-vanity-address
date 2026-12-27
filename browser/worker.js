import {networks,pathFor} from './networks.js';
import {schnorr} from '@noble/curves/secp256k1';
import {bech32m,createBase58check} from '@scure/base';
import {ripemd160} from '@noble/hashes/legacy';
import cashaddr from 'cashaddrjs';
import {HDKey} from '@scure/bip32';
import {base58} from '@scure/base';
import {secp256k1} from '@noble/curves/secp256k1';
import {keccak_256} from '@noble/hashes/sha3';
import {bytesToHex} from '@noble/hashes/utils';
import {gpuBatch} from './gpu.js';
import {friendly as accountAddress,formatAddress} from './ton.js';
import {addressSearch,multisigState,deployLink} from './multisig.js';
import sodium from 'libsodium-wrappers';
import binary from './batch.wasm';
import { ed25519 } from '@noble/curves/ed25519';
import { sha256, sha512 } from '@noble/hashes/sha2';
import { hmac } from '@noble/hashes/hmac';
import { concatBytes as join, hexToBytes as hex, utf8ToBytes as bytes } from '@noble/hashes/utils';
import dictionary from '../english.txt';

const words = dictionary.trim().split(/\s+/);
const tgData = hex('005200000000007fff7f11');
const tgInit = hex('020134000000009149ae51c1e4689710cebf7830297b16acfbadb363a920a537893e7ffeeca768');
const w5Init = hex('0201340006000020834b7b72b112147e1b2fb457b84e74d1a30f04f737d4f62a668e9552d2b72f');
const w5Data = hex('0051800000003fffff88');

function mnemonic() {
  const entropy = crypto.getRandomValues(new Uint8Array(16));
  const phrase = [];
  let bits=0, remaining=0;
  for(const byte of entropy) {
    bits=(bits<<8)|byte;
    remaining+=8;
    if(remaining>=11) {
      remaining-=11;
      phrase.push(words[(bits>>>remaining)&2047]);
    }
  }
  phrase.push(words[((bits&127)<<4)|(sha256(entropy)[0]>>>4)]);
  return phrase.join(' ');
}
async function derive(phrase) {
  const key = await crypto.subtle.importKey('raw',bytes(phrase),'PBKDF2',false,['deriveBits']);
  const seed = await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes('mnemonic'),iterations:2048,hash:'SHA-512'},key,512);
  return new Uint8Array(seed);
}
let getPublicKey = key => ed25519.getPublicKey(key);
const masterKey=bytes('ed25519 seed');
const pathInput = new Uint8Array(37);
const pathView = new DataView(pathInput.buffer);
function publicKey(seed, path=[44,607,0]) {
  let pair = hmac(sha512,masterKey,seed);
  for (const index of path) {
    pathInput.set(pair.subarray(0,32),1);
    pathView.setUint32(33,index+0x80000000);
    pair = hmac(sha512,pair.subarray(32),pathInput);
  }
  return getPublicKey(pair.subarray(0,32));
}
const check58=createBase58check(sha256);
function otherAddress(seed,chain){
  const {format,coin}=networks[chain];
  const account=HDKey.fromMasterSeed(seed).derive(pathFor(chain));
  const pub=account.publicKey;
  if(format==='taproot'){
    const {lift_x,bytesToNumberBE,taggedHash,pointToBytes}=schnorr.utils;
    const x=pub.slice(1);
    const internal=lift_x(bytesToNumberBE(x));
    const tweak=bytesToNumberBE(taggedHash('TapTweak',x));
    const output=tweak===0n?internal:internal.add(secp256k1.ProjectivePoint.BASE.multiply(tweak));
    return bech32m.encode(coin===0?'bc':'ltc',[1,...bech32m.toWords(pointToBytes(output))]);
  }
  if(format==='cash'||coin===133||coin===3){
    const hash=ripemd160(sha256(pub));
    if(format==='cash') return cashaddr.encode('bitcoincash','P2PKH',hash).split(':')[1];
    return check58.encode(join(new Uint8Array(coin===133?[0x1c,0xb8]:[0x1e]),hash));
  }
  const point=secp256k1.ProjectivePoint.fromHex(pub);
  if(coin===195){
    const hash=keccak_256(point.toRawBytes(false).subarray(1)).slice(-20);
    return check58.encode(join(new Uint8Array([65]),hash));
  }
  const address=bytesToHex(keccak_256(point.toRawBytes(false).subarray(1)).slice(-20));
  const checksum=bytesToHex(keccak_256(bytes(address)));
  return '0x'+Array.from(address,(c,i)=>parseInt(checksum[i],16)>=8?c.toUpperCase():c).join('');
}
function friendly(hash) {
  const raw = join(new Uint8Array([81,0]),hash);
  let crc = 0;
  for (const byte of raw) {
    crc ^= byte << 8;
    for(let i=0;i<8;i++) crc = ((crc<<1) ^ (crc & 32768 ? 0x1021 : 0)) & 65535;
  }
  return btoa(String.fromCharCode(...raw,crc>>8,crc&255)).replaceAll('+','-').replaceAll('/','_');
}
function w5Address(pub) {
  const tail = new Uint8Array(33);
  tail[0] = 128;
  pub.forEach((b,i) => {
    tail[i] |= b>>1;
    tail[i+1] = b<<7;
  });
  tail[32] |= 32;
  return friendly(sha256(join(w5Init,sha256(join(w5Data,tail)))));
}
function tgAddress(pub) {
  return friendly(sha256(join(tgInit,sha256(join(tgData,pub)))));
}
async function accelerator() {
  try {
    const {instance} = await WebAssembly.instantiate(binary);
    const {memory,buffer,run} = instance.exports;
    const input = new Uint8Array(memory.buffer,buffer(),512);
    const output = new Uint8Array(memory.buffer,buffer()+512,256);
    const batch = phrases => {
      input.fill(0);
      phrases.forEach((phrase,i)=>input.set(bytes(phrase),128*i));
      run();
      return phrases.map((_,i)=>output.subarray(i*64,i*64+64));
    };
    const sample = Array.from({length:4},mnemonic);
    const expected = await Promise.all(sample.map(derive));
    if(batch(sample).every((row,i)=>row.every((b,j)=>b===expected[i][j]))) return batch;
  } catch {}
  return null;
}
// A multisig has no phrase of its own. Each attempt is a new number for its first order.
function searchMultisig({mode,targets,trackTargets,multisig}){
  const {config,bounceable,start,step,index}=multisig;
  const ignoreCase=mode==='any';
  const all=new Set(targets.Multisig),seen=new Set();
  const sizes=[...new Set(targets.Multisig.map(x=>x.length))].sort((a,b)=>b-a);
  const alphabet=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'].map(c=>ignoreCase?c.toLowerCase():c);
  // The last three characters come from the last 18 bits. Rule out most attempts by them alone.
  const tails=new Set(targets.Multisig.map(x=>x.slice(-3)));
  const possible=Uint8Array.from({length:1<<18},(_,i)=>{
    const tail=alphabet[i>>12]+alphabet[i>>6&63]+alphabet[i&63];
    return Number(tails.has(tail)||tails.has(tail.slice(1))||tails.has(tail.slice(2)));
  });
  const addressOf=addressSearch(config,bounceable);
  const signers=config.signers.map(formatAddress);
  const size=65536;
  let attempts=0,last=performance.now(),hits=[];
  postMessage({engine:'JavaScript'});
  for(let base=start+index*size;;base+=step*size){
    if(!Number.isSafeInteger(base+size)) throw Error('Out of numbers');
    for(let seqno=base;seqno<base+size;seqno++){
      const raw=addressOf(seqno);
      attempts++;
      if(!possible[(raw[33]&3)<<16|raw[34]<<8|raw[35]]) continue;
      const text=btoa(String.fromCharCode(...raw)).replaceAll('+','-').replaceAll('/','_');
      const key=ignoreCase?text.toLowerCase():text;
      const matched=[];
      for(const n of sizes){
        const tail=key.slice(-n);
        if(!all.has(tail)||seen.has(tail)) continue;
        matched.push(tail);
        if(trackTargets) seen.add(tail);
      }
      if(!matched.length) continue;
      // Rebuild the contract state from scratch before showing an address that will hold funds.
      const state=multisigState(config,seqno);
      const address=accountAddress(state.hash,bounceable);
      if(address!==text) throw Error('Multisig mismatch');
      const stateInit=state.stateInit();
      const hit={wallet:'Multisig',address,ending:address.slice(-matched[0].length),network:'mainnet',
        format:'multisig-v2',threshold:config.threshold,signers,firstOrderId:String(seqno),
        stateInit,deployLink:deployLink(accountAddress(state.hash,false),stateInit),activation:'required'};
      if(trackTargets) hit.matches=matched;
      hits.push(hit);
      if(hits.length===500) flush(base+size);
    }
    if(hits.length||performance.now()-last>=300) flush(base+size);
  }
  function flush(next){
    postMessage({attempts,hits,next});
    attempts=0;
    hits=[];
    last=performance.now();
  }
}
self.onmessage = async ({data:{mode,targets,kinds,trackTargets,gpu,multisig}}) => {
  try {
    if(multisig) return searchMultisig({mode,targets,trackTargets,multisig});
    const hasExternal=kinds.some(k=>networks[k]);
    const size=gpu?(hasExternal?128:2048):4;
    const batch = gpu?await gpuBatch(size):await accelerator();
    if(gpu){
      const sample=Array.from({length:size},mnemonic);
      const test=await batch(sample);
      for(const i of [0,1,63,64,size-1]){
        const expected=await derive(sample[i]);
        if(!expected.every((v,j)=>v===test[i][j])) throw Error('GPU mismatch');
      }
    }
    try {
      await sodium.ready;
      const key=crypto.getRandomValues(new Uint8Array(32));
      const fastKey=secret=>sodium.crypto_sign_seed_keypair(secret).publicKey;
      const expected=getPublicKey(key);
      if(fastKey(key).every((b,i)=>b===expected[i])) getPublicKey=fastKey;
    } catch {}
    // Networks with the same alphabet share one target list, so index each list once.
    const lists = new Map();
    for(const kind of kinds){
      const list=targets[kind];
      if(!lists.has(list)) lists.set(list,{all:new Set(list),sizes:[...new Set(list.map(t=>t.length))].sort((a,b)=>b-a)});
    }
    const found = new Map(kinds.map(kind=>[kind,new Set()]));
    const ignoreCase = mode==='any';
    function matches(address,{all,sizes},seen) {
      const key=ignoreCase ? address.toLowerCase() : address;
      const endings=[];
      for(const n of sizes) {
        const tail=key.slice(-n);
        if(all.has(tail) && !seen.has(tail)) {
          endings.push(tail);
          if(trackTargets) seen.add(tail);
        }
      }
      return endings;
    }
    let attempts=0,last=performance.now();
    postMessage({engine:gpu?'WebGPU':batch?'WebAssembly SIMD':'Web Crypto'});
    // Overlap the next GPU dispatch with address checks for the previous batch.
    let phrases=Array.from({length:batch?size:1},mnemonic);
    let pending=gpu?batch(phrases):null;
    while(true) {
      const seeds=gpu?await pending:batch?batch(phrases):[await derive(phrases[0])];
      const next=Array.from({length:batch?size:1},mnemonic);
      if(gpu) pending=batch(next);
      const hits=[];
      for(let i=0;i<seeds.length;i++){
        let tonKey;
        attempts++;
        for(const wallet of kinds){
          const list=lists.get(targets[wallet]);
          const seen=found.get(wallet);
          if(seen.size===list.all.size) continue;
          const external=!!networks[wallet];
          let address;
          if(wallet==='Solana') address=base58.encode(publicKey(seeds[i],[44,501,0,0]));
          else if(external) address=otherAddress(seeds[i],wallet);
          else {
            tonKey ??= publicKey(seeds[i]);
            address=wallet==='W5R1'?w5Address(tonKey):tgAddress(tonKey);
          }
          const matched=matches(address,list,seen);
          if(!matched.length) continue;
          if(gpu){
            const expected=await derive(phrases[i]);
            if(!expected.every((v,j)=>v===seeds[i][j])) throw Error('GPU mismatch');
          }
          const tg=wallet==='WalletTg';
          const hit={wallet,address,ending:address.slice(-matched[0].length),network:'mainnet',
            format:tg?'WalletTg-12+12':'BIP39-12',phrase:tg?phrases[i]+' '+mnemonic():phrases[i],
            activation:tg?'required':'app'};
          if(external){
            hit.path=pathFor(wallet);
            if(wallet==='Ethereum') hit.group='EVM';
            hit.activation='none';
          }
          if(trackTargets) hit.matches=matched;
          hits.push(hit);
        }
      }
      phrases=next;
      if(hits.length || performance.now()-last>=300) {
        postMessage({attempts,hits});
        attempts=0;
        last=performance.now();
      }
    }
  } catch { postMessage({error:true}); }
};
