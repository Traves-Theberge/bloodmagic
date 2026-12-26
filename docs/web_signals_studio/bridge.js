// Reuse one aligned allocation. Views returned from envelope and beam are
// owned copies so a second chart, or a memory growth, cannot invalidate them.
export async function signals(){
  const response=await fetch(new URL("../web_map_studio/atlas_signals.wasm",import.meta.url));
  if(!response.ok)throw Error("Could not load the field module.");
  return bridge((await WebAssembly.instantiate(await response.arrayBuffer())).instance.exports);
}

export function bridge(wasm){
  let ptr=0,capacity=0;
  function release(){
    if(ptr)wasm.blood_free(ptr,capacity);
    ptr=capacity=0;
  }
  function reserve(n){
    if(n>capacity){
      release();
      ptr=wasm.blood_alloc(n,8)>>>0;
      if(!ptr)throw RangeError("Insufficient memory for the requested field.");
      capacity=n;
    }
    return wasm.memory.buffer;
  }
  function beam(tilt,offset,step,count){
    if(!Number.isSafeInteger(count)||count<1||count>4096)throw RangeError("Invalid beam length.");
    const memory=reserve(count*16);
    if(!wasm.beam(tilt,offset,step,ptr,count*2))throw RangeError("Invalid beam geometry.");
    return new Float64Array(memory,ptr,count*2).slice();
  }
  const ms=t=>{
    if(!Number.isSafeInteger(t)||t<0)throw Error("Expected non-negative whole milliseconds.");
    return BigInt(t);
  };
  function envelope(series,start,end,width,gap=series.gap){
    const {times,values}=series,n=times.length;
    if(!(times instanceof BigUint64Array)||!(values instanceof Float64Array)||n!==values.length||
       n>1_000_000||!Number.isInteger(width)||width<1||width>16384)throw RangeError("Invalid trace dimensions.");
    const buffer=reserve(16*n+20*(width+1));
    const out=ptr+16*n,meta=out+20*width;
    new BigUint64Array(buffer,ptr,n).set(times);
    new Float64Array(buffer,ptr+8*n,n).set(values);
    if(!wasm.envelope(ms(start),ms(end),ms(gap),ptr,n,ptr+8*n,n,out,5*width,meta,5))
      throw Error("Invalid observation order, interval or value.");
    const [count,missing,gaps,low,high]=new Uint32Array(buffer,meta,5);
    return {count,missing,gaps,low,high,columns:new Uint32Array(buffer,out,5*width).slice()};
  }
  // Independent from the transient chart arena. A channel is copied once
  // when the comparison opens. Each subsequent query reads five words.
  function index(series){
    const {times,values}=series,n=times.length,gap=ms(series.gap);
    if(!(times instanceof BigUint64Array)||!(values instanceof Float64Array)||n!==values.length||n>1_000_000){
      throw RangeError("Invalid indexed trace dimensions.");
    }
    const words=wasm.signal_index_words(n)>>>0;
    const bytes=16*n+4*(words+5);
    let base=wasm.blood_alloc(bytes,8)>>>0;
    if(!base)throw RangeError("Insufficient memory for the interval index.");
    const table=base+16*n,meta=table+4*words;
    function release(){
      if(base)wasm.blood_free(base,bytes);
      base=0;
    }
    try{
      const buffer=wasm.memory.buffer;
      new BigUint64Array(buffer,base,n).set(times);
      new Float64Array(buffer,base+8*n,n).set(values);
      if(!wasm.index_signals(base,n,base+8*n,n,gap,table,words))throw Error("Invalid observation order or value.");
    }catch(e){release();throw e;}
    function stats(start,end){
      if(!base)throw Error("Interval index closed.");
      if(!wasm.indexed_stats(ms(start),ms(end),gap,base,n,base+8*n,n,table,words,meta,5)){
        throw Error("Invalid indexed time interval.");
      }
      const [count,missing,gaps,low,high]=new Uint32Array(wasm.memory.buffer,meta,5);
      return {count,missing,gaps,low,high};
    }
    return {stats,release};
  }
  function state(recorded,stamp,now,maxAge){
    if(stamp==null)return "Missing";
    return ["Recorded","Current","Stale","Future"][wasm.freshness(recorded,ms(stamp),ms(now),ms(maxAge))];
  }
  function stationOffset(origin,site){
    if(!origin||!site)return null;
    const buffer=reserve(16);
    if(!wasm.station_offset(origin.lon,origin.lat,site.lon,site.lat,ptr,2))return null;
    const [b,d]=new Float64Array(buffer,ptr,2);
    return {b,d};
  }
  const encoder=new TextEncoder();
  function gnss(line){
    if(typeof line!=="string"||line.length>254||!/^\$[ -~]+$/.test(line))throw Error("Invalid receiver sentence.");
    const raw=encoder.encode(line+"\r\n");
    const buffer=reserve(304);
    new Uint8Array(buffer,ptr,raw.length).set(raw);
    const result=wasm.gnss(ptr,raw.length,ptr+256,6);
    if(!result)throw Error("Invalid GGA or RMC sentence. Check the fields and checksum.");
    const fields=line.split(",");
    const fix={receiver:fields[0].slice(1),utc:fields[1],valid:result!==1};
    if(!fix.valid)return fix;
    const [lat,lon,a,b,c,d]=new Float64Array(wasm.memory.buffer,ptr+256,6);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error("Invalid position.");
    return result===2?{...fix,lat,lon,altitude:a,datum:"MSL",quality:b,satellites:c,hdop:d}:
      {...fix,lat,lon,knots:a,course:b<0?null:b,date:fields[9]};
  }
  function projectScan(packet){
    if(!(packet instanceof Uint8Array)||packet.length<68||packet.length>6204)throw Error("Invalid scan length.");
    const raw=new DataView(packet.buffer,packet.byteOffset,packet.byteLength);
    const n=raw.getUint16(6,true);
    if(60+8*n!==packet.length)throw Error("Invalid scan size.");
    const offset=packet.length+4;
    new Uint8Array(reserve(offset+16*n),ptr,packet.length).set(packet);
    const hits=wasm.project_scan(ptr,packet.length,ptr+offset,2*n);
    if(hits<0)throw Error("Invalid BLDR scan. Check the packet and CRC32C.");
    const xy=new Float64Array(wasm.memory.buffer,ptr+offset,2*n).slice();
    return {n,hits,xy,seq:raw.getBigUint64(8,true).toString(),deviceUs:raw.getBigUint64(16,true).toString(),
      start:raw.getFloat64(24,true),step:raw.getFloat64(32,true),min:raw.getFloat64(40,true),max:raw.getFloat64(48,true)};
  }
  function asOf(times,cursor){
    if(!(times instanceof BigUint64Array)||times.length>1000000)throw Error("Invalid receipt times.");
    if(!times.length)return -1;
    new BigUint64Array(reserve(times.byteLength),ptr,times.length).set(times);
    return wasm.as_of(ptr,times.length,ms(cursor));
  }
  return {gnss,projectScan,asOf,envelope,index:wasm.indexed_stats?index:null,state,beam,range:wasm.range,stationOffset,release};
}
