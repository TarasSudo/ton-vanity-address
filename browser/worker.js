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
function publicKey(seed) {
  let pair = hmac(sha512,masterKey,seed);
  for (const index of [44,607,0]) {
    pathInput.set(pair.subarray(0,32),1);
    pathView.setUint32(33,index+0x80000000);
    pair = hmac(sha512,pair.subarray(32),pathInput);
  }
  return getPublicKey(pair.subarray(0,32));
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
self.onmessage = async ({data:{mode,targets,kinds,trackTargets}}) => {
  try {
    const batch = await accelerator();
    try {
      await sodium.ready;
      const key=crypto.getRandomValues(new Uint8Array(32));
      const fastKey=secret=>sodium.crypto_sign_seed_keypair(secret).publicKey;
      const expected=getPublicKey(key);
      if(fastKey(key).every((b,i)=>b===expected[i])) getPublicKey=fastKey;
    } catch {}
    const lengths = [...new Set(targets.map(t=>t.length))].sort((a,b)=>b-a);
    const active = new Map(kinds.map(kind=>[kind,new Set(targets)]));
    const ignoreCase = mode==='any';
    function matches(address,remaining) {
      const key=ignoreCase ? address.toLowerCase() : address;
      const found=[];
      for(const n of lengths) {
        const tail=key.slice(-n);
        if(remaining.has(tail)) {
          found.push(tail);
          if(trackTargets) remaining.delete(tail);
        }
      }
      return found;
    }
    let attempts=0,last=performance.now();
    postMessage({engine:batch?'WebAssembly SIMD':'Web Crypto'});
    while(true) {
      const phrases=Array.from({length:batch?4:1},mnemonic);
      const seeds=batch?batch(phrases):[await derive(phrases[0])];
      const hits=[];
      for(let i=0;i<seeds.length;i++){
        const pub=publicKey(seeds[i]);
        attempts++;
        for(const wallet of kinds){
          const remaining=active.get(wallet);
          if(!remaining.size) continue;
          const address=wallet==='W5R1'?w5Address(pub):tgAddress(pub);
          const matched=matches(address,remaining);
          if(!matched.length) continue;
          const tg=wallet==='WalletTg';
          const hit={wallet,address,ending:address.slice(-matched[0].length),network:'mainnet',
            format:tg?'WalletTg-12+12':'BIP39-12',phrase:tg?phrases[i]+' '+mnemonic():phrases[i],
            activation:tg?'required':'app'};
          if(trackTargets) hit.matches=matched;
          hits.push(hit);
        }
      }
      if(hits.length || performance.now()-last>=300) {
        postMessage({attempts,hits});
        attempts=0;
        last=performance.now();
      }
    }
  } catch { postMessage({error:true}); }
};
