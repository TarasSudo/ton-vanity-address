import constants from '../seeds.cpp';

// SHA-512 words are pairs of unsigned 32-bit halves, high half first.
// Reuse the round constants in the CPU implementation.
function roundConstants(){
  const block=constants.split('constexpr U K[] = {')[1].split('};')[0];
  const values=block.match(/0x[0-9a-f]+ULL/g);
  if(values.length!==80) throw Error('Invalid round constants');
  return new Uint32Array(values.flatMap(value=>{
    const word=value.slice(2,-3).padStart(16,'0');
    return [parseInt(word.slice(0,8),16),parseInt(word.slice(8),16)];
  }));
}
function shader(){
  return `
alias Word = vec2u;
alias Digest = array<Word,8>;
struct Job { inner:Digest, outer:Digest, u:Digest, sum:Digest }
@group(0) @binding(0) var<storage,read_write> jobs:array<Job>;
@group(0) @binding(1) var<storage,read> K:array<Word,80>;
fn add(a:Word,b:Word)->Word {
  let low=a.y+b.y;
  return Word(a.x+b.x+u32(low<a.y),low);
}
fn rot(a:Word,n:u32)->Word {
  return (a>>Word(n)) | (a.yx<<Word(32u-n));
}
fn shr(a:Word,n:u32)->Word {
  return (a>>Word(n)) | Word(0u,a.x<<(32u-n));
}
fn mac(pad:Digest,msg:Digest)->Digest {
  var w:array<Word,16>;
  for(var j=0u;j<8u;j++){w[j]=msg[j];}
  w[8]=Word(0x80000000u,0u);
  w[15]=Word(0u,1536u);
  var a=pad[0];var b=pad[1];var c=pad[2];var d=pad[3];
  var e=pad[4];var f=pad[5];var g=pad[6];var h=pad[7];
  for(var block=0u;block<80u;block+=16u){
    ${Array.from({length:16},(_,i)=>`{
      if(block!=0u){
        let x=w[${(i+1)%16}];let y=w[${(i+14)%16}];
        let s0=rot(x,1u)^rot(x,8u)^shr(x,7u);
        let s1=rot(y,19u)^rot(y.yx,29u)^shr(y,6u);
        w[${i}]=add(add(w[${i}],s0),add(w[${(i+9)%16}],s1));
      }
      let big1=rot(e,14u)^rot(e,18u)^rot(e.yx,9u);
      let big0=rot(a,28u)^rot(a.yx,2u)^rot(a.yx,7u);
      let t=add(add(h,big1),add(g^(e&(f^g)),add(K[block+${i}u],w[${i}])));
      let v=add(big0,(a&b)|(c&(a^b)));
      h=g;g=f;f=e;e=add(d,t);d=c;c=b;b=a;a=add(t,v);
    }`).join('\n')}
  }
  return Digest(add(pad[0],a),add(pad[1],b),add(pad[2],c),add(pad[3],d),
                add(pad[4],e),add(pad[5],f),add(pad[6],g),add(pad[7],h));
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  let inner=jobs[i].inner;
  let outer=jobs[i].outer;
  var u=jobs[i].u;
  var sum=jobs[i].sum;
  // U1 is prepared on the CPU. 23 dispatches of 89 rounds complete BIP39.
  for(var r=0u;r<89u;r++){
    u=mac(outer,mac(inner,u));
    for(var j=0u;j<8u;j++){sum[j]^=u[j];}
  }
  jobs[i].u=u;
  jobs[i].sum=sum;
}`;
}
import {sha512} from '@noble/hashes/sha2';
import {hmac} from '@noble/hashes/hmac';
import {utf8ToBytes} from '@noble/hashes/utils';

const salt=new Uint8Array([...utf8ToBytes('mnemonic'),0,0,0,1]);
export async function gpuBatch(size){
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(!adapter || adapter.info?.isFallbackAdapter) throw Error('No hardware adapter');
  const device=await adapter.requestDevice();
  const module=device.createShaderModule({code:shader()});
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const input=new Uint32Array(size*64);
  const storage=device.createBuffer({size:input.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
  const output=device.createBuffer({size:input.byteLength,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const table=roundConstants();
  const rounds=device.createBuffer({size:table.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
  device.queue.writeBuffer(rounds,0,table);
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:storage}},{binding:1,resource:{buffer:rounds}}]});
  return async phrases=>{
    for(let i=0;i<size;i++){
      const mac=hmac.create(sha512,utf8ToBytes(phrases[i]));
      input.set(mac.iHash.get(),64*i);
      input.set(mac.oHash.get(),64*i+16);
      const first=new DataView(mac.update(salt).digest().buffer);
      for(let j=0;j<16;j++) input[64*i+32+j]=input[64*i+48+j]=first.getUint32(j*4);
    }
    device.queue.writeBuffer(storage,0,input);
    const encoder=device.createCommandEncoder();
    const pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0,group);
    for(let r=0;r<23;r++) pass.dispatchWorkgroups(size/64);
    pass.end();
    encoder.copyBufferToBuffer(storage,0,output,0,input.byteLength);
    device.queue.submit([encoder.finish()]);
    await output.mapAsync(GPUMapMode.READ);
    const data=new Uint32Array(output.getMappedRange());
    const result=phrases.map((_,i)=>{
      const seed=new Uint8Array(64);
      const view=new DataView(seed.buffer);
      for(let j=0;j<16;j++) view.setUint32(j*4,data[64*i+48+j]);
      return seed;
    });
    output.unmap();
    return result;
  };
}
