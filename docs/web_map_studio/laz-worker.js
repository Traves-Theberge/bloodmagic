// One optional Blood worker accepts a File stream or independent ranges.
// Terminating it on cancellation releases both buffers and the WASM heap.
import {decodeNode,take} from "./copc-codec.js?blood=1";

async function load(){
  const response=await fetch(new URL("./map_laz.wasm?blood=1",import.meta.url));
  if(!response.ok)throw Error("LAZ decoder unavailable.");
  return (await WebAssembly.instantiate(await response.arrayBuffer())).instance.exports;
}

async function read(codec,{file,offset,total,recordBytes,stride}){
  const n=codec.input_size(file.size);
  if(!n||n!==file.size)throw Error("LAZ file exceeds decoder limits.");
  const start=codec.blood_alloc(n,16)>>>0;
  if(!start)throw Error("Unable to allocate input buffer.");
  try{
    const bytes=new Uint8Array(codec.memory.buffer,start,n),reader=file.stream().getReader();
    let written=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      bytes.set(value,written);
      written+=value.byteLength;
    }
    if(written!==n)throw Error("Incomplete LAZ file.");
    return take(codec,codec.output_size(total,recordBytes,stride),
      (dst,len)=>codec.decode(start,n,offset,total,recordBytes,stride,dst,len),
      "Invalid or unsupported LASzip records.");
  }finally{codec.blood_free(start,n);}
}

let prefix,codec;
self.onmessage=async({data})=>{
  try{
    if(data.prefix){prefix=data.prefix;return;}
    codec??=await load();
    const raw=data.file?await read(codec,data):decodeNode(codec,prefix,data.chunk,data.count);
    self.postMessage(data.file?{records:raw}:{raw},[raw.buffer]);
  }catch(e){
    const reason=e instanceof WebAssembly.RuntimeError||e instanceof RangeError
      ?"Invalid or oversized point data.":e.message;
    self.postMessage({error:reason+(data.file?" Use the local LAS preparation tool in the guide.":"")});
  }
};
