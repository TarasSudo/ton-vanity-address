// Official TON multisig v2: https://github.com/ton-blockchain/multisig-contract-v2
// The address is the hash of the contract code and its first data cell. The search changes only
// next_order_seqno, the number of the first order, so signers and threshold stay as entered.
import {bytesToHex} from '@noble/hashes/utils';
import {cell,crc16,fromBase64,parseBoc,stateInit,transferLink,uint} from './ton.js';
// Compiled code, representation hash d3d14da9a627f0ec3533341829762af92b9540b21bf03665fac09c2b46eabbac.
const codeBoc='te6ccgECEgEABJUAART/APSkE/S88sgLAQIBYgILAsrQM9DTAwFxsJJfA+D6QDAi10nAAJJfA+AC0x8BIMAAkl8E4AHTPwHtRNDT/wEB0wcBAdTTBwEB9ATSAAEB0SiCEPcYUQ+64w8FREPIUAYBy/9QBAHLBxLMAQHLB/QAAQHKAMntVAMHAZ44BtP/ASizjhIghP+6kjAkllMFuvLj8OIFpAXeAdIAAQHTBwEB0y8BAdTRI5EmkSriUjB49A5vofLj7x7HBfLj7yD4I77y4G8g+COhVG1wBAHU+AcDgwz5QTADgwj5QTD4B1AGoYEn+AGgcPg2gRIGcPg2oIEr7HD4NqCBHZhw+DagIqYGIqCBBTkmoCegcPg4I6SBApgnoHD4OKADpgZYoIEG4FAFoFAFoEMDcPg3WaABoBy+8uBk+ChQAwUCuAFwAshYzxYBAcv/yYgiyMsB9AD0AMsAyXAh+QB0yMsCEsoHy//J0MiCEJxz+6JYCgLLH8s/JgHLB1JQzFALAcsvG8wqAcoACpUZAcsHCJEw4hAkcECJgBiAUNs8EQYAko5FyFgBywVQBc8WUAP6AlRxIyPtRO1F7UefW8hQA88XyRN3UAPLa8zM7WftZe1kdH/tEZh2ActrzAHPF+1B7fEB8v/JAfsA2wYCmjY4JoIQdQl/XbqOugaCEKMsWb+6jqn4KBjHBfLgZQPU0RA0EDZGUPgAf46NIXj0fG+lIJEy4w0Bs+ZbEDVQNJI0NuJQVBPjDUAVUDMECQgC4jYE0/8BAdMvAQHTBwEB0/8BAdTR+ChQBQFwAshYzxYBAcv/yYgiyMsB9AD0AMsAyXAB+QB0yMsCEsoHy//J0BvHBfLgZSb5ABq6UZO+GbDy4GYH+CO+8uBvRBRQVvgAf46NIXj0fG+lIJEy4w0Bs+ZbEQkB+gLXTNDTHwEgghDxOB5buo5qghAdDPvTuo5ebETTBwEB1CF/cI4XURJ49HxvpTIhmVMCuvLgZwKkAt4BsxLmbCEgwgDy4G4jwgDy4G1TMLvy4G0B9AQhf3COF1ESePR8b6UyIZlTArry4GcCpALeAbMS5mwhMNFVI5Ew4uMNCgAQMNMH1AL7ANECASAMDgFDv3T/aiaGn/gIDpg4CA6mmDgID6AmkAAIDoiBqvgoD8EdDA0AwvgHA4MM+UEwA4MI+UEw+AdQBqGBJ/gBoHD4NoESBnD4NqCBK+xw+DaggR2YcPg2oCKmBiKggQU5JqAnoHD4OCOkgQKYJ6Bw+DigA6YGWKCBBuBQBaBQBaBDA3D4N1mgAaACAWYPEADxsMr7UTQ0/8BAdMHAQHU0wcBAfQE0gABAdEjf3COF1ESePR8b6UyIZlTArry4GcCpALeAbMS5mwhUjC68uBsIX9wjhdREnj0fG+lMiGZUwK68uBnAqQC3gGzEuZsITAiwgDy4G4kwgDy4G1SQ7vy4G0BkjN/kQPiA4AFZsMn+CgBAXACyFjPFgEBy//JiCLIywH0APQAywDJcAH5AHTIywISygfL/8nQgEQhCAmMFqAYchWwszwXcsN9YFccUdYcFZ8q18EnjQLz1klHz';
const codeHash='d3d14da9a627f0ec3533341829762af92b9540b21bf03665fac09c2b46eabbac';
export const maxSigners=32;
// 0.1 TON pays for deployment and leaves the rest on the multisig for storage.
const deployAmount='100000000';

// Hashmap with fixed-length keys, using the shortest label for each edge.
function dictionary(entries,size){
  const [first]=entries[0],last=entries.at(-1)[0];
  let n=0;
  while(n<size && first[n]===last[n]) n++;
  const label=first.slice(0,n);
  const width=size?Math.ceil(Math.log2(size+1)):0;
  const options=['0'+'1'.repeat(n)+'0'+label,'10'+uint(n,width||1).slice(width?0:1)+label];
  if(n && !label.includes(label[0]==='0'?'1':'0')) options.push('11'+label[0]+uint(n,width));
  const edge=options.reduce((best,x)=>x.length<best.length?x:best);
  if(n===size) return cell(edge+entries[0][1]);
  const branch=bit=>dictionary(entries.filter(([key])=>key[n]===bit).map(([key,value])=>[key.slice(n+1),value]),size-n-1);
  return cell(edge,[branch('0'),branch('1')]);
}
let code;
function contractCode(){
  code??=parseBoc(fromBase64(codeBoc));
  if(bytesToHex(code.hash)!==codeHash) throw Error('Multisig code mismatch');
  return code;
}
// config: signers in raw form and threshold. No proposers, orders are numbered one after another.
export function multisigState({signers,threshold},seqno){
  const entries=signers.map((address,i)=>{
    const [workchain,hash]=address.split(':');
    return [uint(i,8),'100'+(workchain==='0'?'00000000':'11111111')+uint('0x'+hash,256)];
  });
  const data=cell(uint(seqno,256)+uint(threshold,8)+uint(signers.length,8)+'00',[dictionary(entries,8)]);
  return stateInit(contractCode(),data);
}
export const deployLink=(address,init)=>transferLink(address,deployAmount,init);

const K=new Int32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const iv=new Int32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
const w=new Int32Array(64);
function compress(state,view,offset){
  for(let i=0;i<16;i++) w[i]=view.getInt32(offset+4*i);
  for(let i=16;i<64;i++){
    const x=w[i-15],y=w[i-2];
    w[i]=((x>>>7|x<<25)^(x>>>18|x<<14)^x>>>3)+w[i-7]+((y>>>17|y<<15)^(y>>>19|y<<13)^y>>>10)+w[i-16]|0;
  }
  let a=state[0],b=state[1],c=state[2],d=state[3],e=state[4],f=state[5],g=state[6],h=state[7];
  for(let i=0;i<64;i++){
    const t=h+((e>>>6|e<<26)^(e>>>11|e<<21)^(e>>>25|e<<7))+(g^e&(f^g))+K[i]+w[i]|0;
    const u=((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+(a&b|c&(a|b))|0;
    h=g;g=f;f=e;e=d+t|0;d=c;c=b;b=a;a=t+u|0;
  }
  state[0]+=a;state[1]+=b;state[2]+=c;state[3]+=d;state[4]+=e;state[5]+=f;state[6]+=g;state[7]+=h;
}
// Both hashed cells are 71 bytes, so each takes two padded SHA-256 blocks.
function block(input){
  if(input.length!==71) throw Error('Unexpected cell size');
  const bytes=new Uint8Array(128);
  bytes.set(input);
  bytes[71]=128;
  const view=new DataView(bytes.buffer);
  view.setUint32(124,71*8);
  return view;
}
// Returns address(seqno), which leaves the 36 address bytes in a shared buffer.
export function addressSearch(config,bounceable){
  const {data,init}=multisigState(config,0);
  const inner=block(data.input),outer=block(init.input);
  const state=new Int32Array(8);
  const raw=new Uint8Array(36),view=new DataView(raw.buffer);
  raw[0]=bounceable?0x11:0x51;
  return seqno=>{
    // The seqno fills bytes 2–33 of the data cell. Safe integers only reach the last eight.
    inner.setUint32(26,seqno/4294967296);
    inner.setUint32(30,seqno);
    state.set(iv);
    compress(state,inner,0);
    compress(state,inner,64);
    for(let i=0;i<8;i++) outer.setInt32(39+4*i,state[i]);
    state.set(iv);
    compress(state,outer,0);
    compress(state,outer,64);
    for(let i=0;i<8;i++) view.setInt32(2+4*i,state[i]);
    view.setUint16(34,crc16(raw,34));
    return raw;
  };
}
