// One retained schedule, one reusable projection arena. Do not keep a view
// over WASM memory across allocations. Return owned output or fill the host's
// typed array so chart caches survive a new project and memory growth.
export async function loadTrace(url=new URL("./route_trace.wasm",import.meta.url)){
  const response=await fetch(url);
  if(!response.ok)throw Error("Could not open the route module.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  return traceKernel(instance.exports);
}

const doubles=(data,n)=>data&&Number.isSafeInteger(data.length)&&data.length>=6&&
  data.length<=n&&data.length%3===0;

export function traceKernel(wasm){
  let scratch=0,size=0,closed=false;
  const schedules=new Set();
  function reserve(n){
    if(closed)throw Error("Route module is closed.");
    const p=wasm.blood_alloc(n,8)>>>0;
    if(!p)throw Error("Route memory unavailable.");
    return p;
  }
  function prepare(need){
    if(closed)throw Error("Route module is closed.");
    if(need>size){
      const next=reserve(need);
      if(scratch)wasm.blood_free(scratch,size);
      scratch=next;size=need;
    }
  }
  function put(path,extra=0){
    if(!doubles(path,1200000))throw Error("Expected 2–400,000 XY and value triples.");
    const bytes=path.length*8;
    prepare(2*bytes+extra);
    new Float64Array(wasm.memory.buffer,scratch,path.length).set(path);
    return scratch+bytes;
  }
  function hit(path,x,y){
    const result=put(path);
    if(!wasm.hit_trace(scratch,path.length,x,y,result,4))return null;
    const [edge,fraction,value,pixels]=new Float64Array(wasm.memory.buffer,result,4);
    return {edge,fraction,value,pixels};
  }
  function unfold(path,axis,amount,target){
    const result=put(path);
    if(!wasm.unfold(scratch,path.length,axis[0],axis[1],axis[2],axis[3],amount,result,path.length))
      throw Error("Use an ordered distance axis and a transition between 0 and 1.");
    const out=target??new Float64Array(path.length);
    if(!(out instanceof Float64Array)||out.length!==path.length)throw Error("Wrong route buffer size.");
    out.set(new Float64Array(wasm.memory.buffer,result,path.length));
    return out;
  }
  function schedule(runs){
    if(!Array.isArray(runs)||!runs.length||runs.length>8192)throw Error("Choose 1–8,192 runs.");
    const n=runs.length,starts=new Uint32Array(n+1);
    let len=0;
    for(let i=0;i<n;i++){
      if(!doubles(runs[i],600000)||(len+=runs[i].length)>1200000)
        throw Error("Expected distance, arrival and departure triples. Limit the total to 400,000 stops.");
      starts[i+1]=len;
    }
    const bytes=8*len+24*n+4*n;
    let addr=reserve(bytes);
    const output=addr+8*len,ends=output+24*n;
    function close(){
      if(addr)wasm.blood_free(addr,bytes);
      addr=0;schedules.delete(close);
    }
    try{
      const data=new Float64Array(wasm.memory.buffer,addr,len);
      for(let i=0;i<n;i++)data.set(runs[i],starts[i]);
      new Uint32Array(wasm.memory.buffer,ends,n).set(starts.subarray(1));
      if(!wasm.validate_runs(addr,len,ends,n))
        throw Error("Check stop order, arrival and departure. Each leg needs a positive travel time.");
    }catch(e){close();throw e}
    function sample(time,target=new Float64Array(n*3)){
      if(!addr||!(target instanceof Float64Array)||target.length!==n*3||
        !wasm.sample_runs(addr,len,ends,n,time,output,n*3))throw Error("Invalid frame request.");
      target.set(new Float64Array(wasm.memory.buffer,output,n*3));
      return target;
    }
    function passage(index,distance){
      if(!addr||!Number.isInteger(index)||index<0||index>=n)throw Error("Unknown run.");
      const i=starts[index];
      if(!wasm.passage(addr+8*i,starts[index+1]-i,distance,output,2))return null;
      const [arrival,departure]=new Float64Array(wasm.memory.buffer,output,2);
      return {arrival,departure};
    }
    function section(index,path,epoch,rate){
      if(!addr||!Number.isInteger(index)||index<0||index>=n)throw Error("Unknown run.");
      const i=starts[index],words=starts[index+1]-i;
      const result=put(path,words*8);
      const len=wasm.time_section(scratch,path.length,addr+8*i,words,epoch,rate,result,path.length+words);
      if(!len)throw Error("A section needs the exact route and stop distances.");
      return new Float64Array(wasm.memory.buffer,result,len).slice();
    }
    function plot(index,{start,end,length,left,right,top,bottom}){
      if(!addr||!Number.isInteger(index)||index<0||index>=n)throw Error("Unknown run.");
      const i=starts[index],words=starts[index+1]-i;
      prepare(16*words);
      if(!wasm.plot_trace(addr+8*i,words,start,end,length,left,right,top,bottom,scratch,words*2))
        throw Error("Invalid time or distance chart bounds.");
      return new Float64Array(wasm.memory.buffer,scratch,words*2).slice();
    }
    schedules.add(close);
    return {sample,passage,section,plot,close};
  }
  function close(){
    for(const release of schedules)release();
    if(scratch)wasm.blood_free(scratch,size);
    scratch=size=0;closed=true;
  }
  return {schedule,hit,unfold,close};
}
