// TON addresses and cells, shared by the search and the activator.
import {sha256} from '@noble/hashes/sha2';
import {bytesToHex,hexToBytes} from '@noble/hashes/utils';

export function crc16(bytes,length=bytes.length){
  let crc=0;
  for(let i=0;i<length;i++) crc=(crc<<8)&65535^crcTable[crc>>8^bytes[i]];
  return crc;
}
const crcTable=Uint16Array.from({length:256},(_,n)=>{
  let crc=n<<8;
  for(let i=0;i<8;i++) crc=((crc<<1)^(crc&32768?0x1021:0))&65535;
  return crc;
});
export const toBase64=bytes=>btoa(String.fromCharCode(...bytes));
export const fromBase64=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));

export function friendly(hash,bounceable,workchain=0){
  const raw=new Uint8Array(36);
  raw[0]=bounceable?0x11:0x51;
  raw[1]=workchain;
  raw.set(hash,2);
  const crc=crc16(raw,34);
  raw[34]=crc>>8;
  raw[35]=crc;
  return toBase64(raw).replaceAll('+','-').replaceAll('/','_');
}
// Returns the raw form "workchain:hex", or '' for anything that is not a mainnet address.
export function parseAddress(text){
  let workchain,hash;
  if(/^(0|-1):[0-9a-f]{64}$/i.test(text)) [workchain,hash]=text.toLowerCase().split(':');
  else {
    if(!/^[\w+/-]{48}$/.test(text)) return '';
    const raw=fromBase64(text.replaceAll('-','+').replaceAll('_','/'));
    if(crc16(raw)!==0 || ![0x11,0x51].includes(raw[0]) || ![0,255].includes(raw[1])) return '';
    workchain=raw[1]?'-1':'0';
    hash=bytesToHex(raw.subarray(2,34));
  }
  return /^0+$/.test(hash)?'':workchain+':'+hash;
}

// The non-bounceable form that wallets show for their own address.
export function formatAddress(address){
  const [workchain,hash]=address.split(':');
  return friendly(hexToBytes(hash),false,Number(workchain));
}

// Cells hold their bits as a string of 0 and 1. They are built only once per search and per match.
export const uint=(value,size)=>BigInt(value).toString(2).padStart(size,'0');
export const cell=(bits,refs=[])=>{
  const padded=bits.length%8?(bits+'1').padEnd(Math.ceil(bits.length/8)*8,'0'):bits;
  const data=Uint8Array.from(padded.match(/.{8}/g)||[],x=>parseInt(x,2));
  return finish(new Uint8Array([refs.length,Math.floor(bits.length/8)+data.length]),data,refs);
};
function finish(head,data,refs){
  const depth=refs.length?1+Math.max(...refs.map(x=>x.depth)):0;
  const input=new Uint8Array(2+data.length+34*refs.length);
  input.set(head);
  input.set(data,2);
  refs.forEach((ref,i)=>{
    input[2+data.length+2*i]=ref.depth>>8;
    input[3+data.length+2*i]=ref.depth;
    input.set(ref.hash,2+data.length+2*refs.length+32*i);
  });
  return {head,data,refs,depth,input,hash:sha256(input)};
}
// Reads the single-root bag of ordinary cells above.
export function parseBoc(raw){
  let at=4;
  const number=size=>{let n=0;while(size--) n=n*256+raw[at++];return n};
  const flags=number(1),refSize=flags&7,offsetSize=number(1),count=number(refSize);
  at+=2*refSize+offsetSize+refSize;
  const rows=[];
  for(let i=0;i<count;i++){
    const head=raw.slice(at,at+2);
    at+=2;
    const size=Math.ceil(head[1]/2),data=raw.slice(at,at+size);
    at+=size;
    rows.push({head,data,refs:Array.from({length:head[0]&7},()=>number(refSize))});
  }
  const cells=[];
  for(let i=count-1;i>=0;i--) cells[i]=finish(rows[i].head,rows[i].data,rows[i].refs.map(x=>cells[x]));
  return cells[0];
}
export function serialize(root){
  // Every parent goes before its children, as the format requires.
  const order=[],visited=new Set();
  const visit=x=>{
    const key=bytesToHex(x.hash);
    if(visited.has(key)) return;
    visited.add(key);
    for(const ref of [...x.refs].reverse()) visit(ref);
    order.unshift(x);
  };
  visit(root);
  const index=new Map(order.map((x,i)=>[bytesToHex(x.hash),i]));
  const body=order.flatMap(x=>[...x.head,...x.data,...x.refs.map(ref=>index.get(bytesToHex(ref.hash)))]);
  return new Uint8Array([0xb5,0xee,0x9c,0x72,1,2,order.length,1,0,body.length>>8,body.length&255,0,...body]);
}
export function stateInit(code,data){
  const init=cell('00110',[code,data]);
  return {hash:init.hash,data,init,stateInit:()=>toBase64(serialize(init))};
}
// Asks a wallet app to send nanotons with the contract state and an optional message body.
export function transferLink(address,nanotons,init,body){
  return 'ton://transfer/'+address+'?amount='+nanotons+(body?'&bin='+encodeURIComponent(body):'')+'&init='+encodeURIComponent(init);
}
