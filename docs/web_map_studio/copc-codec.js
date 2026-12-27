// The worker owns one freestanding Blood instance. The host only lends
// temporary byte ranges. Reacquire views after any call that can grow memory.
export function take(codec,n,run,message){
  if(!n)throw Error(message);
  const dst=codec.blood_alloc(n,16)>>>0;
  try{
    if(!dst||!run(dst,n))throw Error(message);
    return new Uint8Array(codec.memory.buffer,dst,n).slice();
  }finally{if(dst)codec.blood_free(dst,n);}
}

export function decodeNode(codec,prefix,chunk,count){
  const n=prefix.length+chunk.length;
  if(codec.input_size(n)!==n||!n)throw Error("Point block exceeds the decoder limit.");
  const at=codec.blood_alloc(n,16)>>>0;
  if(!at)throw Error("Unable to allocate a point block.");
  try{
    const data=new Uint8Array(codec.memory.buffer,at,n);
    data.set(prefix);
    data.set(chunk,prefix.length);
    const args=[at,n,prefix.length,count];
    return take(codec,codec.node_size(...args),(dst,len)=>codec.decode_node(...args,dst,len),
      "Inconsistent COPC node size, layout or point count.");
  }finally{codec.blood_free(at,n);}
}

export function pointDecoder(prefix,signal){
  signal?.throwIfAborted();
  const worker=new Worker(new URL("./laz-worker.js?blood=1",import.meta.url),{type:"module"});
  let pending,failed;
  const close=(err)=>{
    worker.terminate();
    signal?.removeEventListener("abort",cancel);
    failed=err??new Error("The point reader is closed.");
    pending?.reject(failed);pending=null;
  };
  const cancel=()=>close(signal.reason);
  signal?.addEventListener("abort",cancel,{once:true});
  worker.onerror=e=>close(Error(e.message||"Point reader unavailable."));
  worker.onmessage=({data})=>{
    if(data.error){close(Error(data.error));return;}
    pending?.resolve(data.raw);pending=null;
  };
  worker.postMessage({prefix});
  return {
    close,
    async decode(chunk,count){
      if(failed)throw failed;
      if(pending)throw Error("Finish reading the current block first.");
      return new Promise((resolve,reject)=>{
        pending={resolve,reject};
        worker.postMessage({chunk,count},[chunk.buffer]);
      });
    }
  };
}
