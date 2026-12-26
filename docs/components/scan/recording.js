// A recording is a list of original lines and time-indexed views over them.
// No device or network access here. The same reader drives files, a growing
// recording, the browser inputs and saved projects.
const utf8=new TextEncoder();
export const MAX_BYTES=32*1024*1024;
const MAX_ROWS=100000,MAX_OBSERVATIONS=250000,MAX_LINE=2*1024*1024;
export class Capacity extends Error {}
const capacity=()=>{throw new Capacity("Recording full. Export this take before starting another.")};
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const stamp=x=>Number.isSafeInteger(x)&&x>=0&&x<=253402300799999;
const metric=(x,max)=>Number.isFinite(x)&&Math.abs(x)<=max;
const scalar=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const title=(s,n)=>typeof s==="string"&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);

function reading(s,v,extra={}){
  check(title(s,128)&&utf8.encode(s).length<=128&&s.length>0&&!/[ +#]/.test(s)&&s.split("/").length<=16&&
    Number.isFinite(v),"Invalid sensor topic or value.");
  return {kind:"scalar",topic:s,value:v,...extra};
}
function parseObject(text){
  // Native sensor sequence numbers may occupy the full unsigned 64 bits.
  const data=JSON.parse(text,(key,value,ctx)=>{
    if(key==="seq"&&typeof value==="number"&&!Number.isSafeInteger(value)){
      check(ctx?.source&&/^\d{1,20}$/.test(ctx.source),"Use quoted digits for a long sequence.");
      return ctx.source;
    }
    return value;
  });
  check(data&&typeof data==="object"&&!Array.isArray(data),"Expected a recording object.");
  return data;
}
function bus(r,wire=false){
  const {topic,value,quality,unit,ts_ms,seq}=r;
  check((wire&&ts_ms===undefined||stamp(ts_ms))&&(unit===undefined||title(unit,48))&&
    (quality===undefined||Number.isFinite(quality)&&quality>=0&&quality<=1),"Invalid sensor time, unit or quality.");
  if(seq!==undefined)check((typeof seq==="string"||Number.isSafeInteger(seq))&&/^\d{1,20}$/.test(seq)&&
    BigInt(seq)<=18446744073709551615n,"Invalid sequence.");
  return reading(topic,value,{unit:unit??"",quality,seq:seq===undefined?undefined:String(seq),measured:ts_ms});
}
function serial(line,engine){
  check(typeof line==="string"&&line.length<=2048&&/^[ -~]+$/.test(line),"Invalid receiver line.");
  if(line.startsWith("$"))return [{kind:"position",source:"GNSS",...engine.gnss(line)}];
  if(line.startsWith("{"))return [bus(parseObject(line),true)];
  const pairs=line.split(",");
  check(pairs.length<=64,"Too many channels per line.");
  return pairs.map(pair=>{
    const i=pair.indexOf("="),v=pair.slice(i+1).trim();
    check(i>0&&scalar.test(v),"Expected numeric key=value pairs.");
    return reading(pair.slice(0,i).trim(),Number(v),{unit:""});
  });
}

// Check the JPEG frame dimensions before asking the browser to allocate an
// image. A short text row alone does not bound the decoded surface.
function dimensions(bytes){
  const byte=i=>bytes.charCodeAt(i),word=i=>byte(i)*256+byte(i+1);
  check(word(0)===0xffd8&&word(bytes.length-2)===0xffd9,"Truncated camera still.");
  let w,h,i=2;
  while(i<bytes.length-3){
    check(byte(i++)===255,"Invalid JPEG marker.");
    while(i<bytes.length&&byte(i)===255)i++;
    const marker=byte(i++),size=word(i);
    check(size>=2&&i+size<=bytes.length-2,"Invalid JPEG segment.");
    if(marker===0xda){
      check(w&&h,"Missing camera dimensions.");return {w,h};
    }
    if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)){
      check(!w&&size>=8&&[0xc0,0xc1,0xc2].includes(marker),"Unsupported JPEG frame.");
      h=word(i+3);w=word(i+5);
      check(w>=1&&h>=1&&w<=4096&&h<=4096&&w*h<=8000000,"Choose a camera still up to 8 megapixels.");
    }
    i+=size;
  }
  throw Error("Incomplete camera image.");
}

export function decodeLine(text,engine){
  check(text.length<=MAX_LINE,"Recording row too long.");
  const r=parseObject(text);
  check(stamp(r.ts_ms)&&(r.sample===undefined||typeof r.sample==="boolean"),"Missing or invalid ts_ms or sample flag.");
  const row={text,ms:r.ts_ms,sample:r.sample===true};
  switch(r.type){
    case "bldr":{
      check(typeof r.hex==="string"&&r.hex.length>=136&&r.hex.length<=12408&&r.hex.length%2===0&&
        /^[\da-f]+$/i.test(r.hex),"Invalid BLDR hex data.");
      const bytes=new Uint8Array(r.hex.length/2);
      for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(r.hex.slice(i*2,i*2+2),16);
      row.parts=[{kind:"scan",...engine.projectScan(bytes)}];
      break;
    }
    case "serial":row.parts=serial(r.line,engine);break;
    case "fix":{
      const {lat,lon,accuracy,altitude}=r;
      check(metric(lat,90)&&metric(lon,180)&&metric(accuracy,1e9)&&accuracy>=0&&
        (altitude==null||metric(altitude,1e9)),"Invalid location or accuracy.");
      row.parts=[{kind:"position",source:"Location",valid:true,lat,lon,accuracy,altitude,datum:"Ellipsoid"}];
      break;
    }
    case "frame":{
      // Only embedded JPEG snapshots. Never resolve paths or remote URLs.
      check(typeof r.jpeg==="string"&&r.jpeg.startsWith("/9j/")&&r.jpeg.length%4===0&&
        /^[A-Za-z0-9+/]+={0,2}$/.test(r.jpeg),"Invalid camera still.");
      const bytes=atob(r.jpeg);
      row.parts=[{kind:"frame",...dimensions(bytes),src:"data:image/jpeg;base64,"+r.jpeg}];
      break;
    }
    case undefined:case "scalar":row.parts=[bus(r)];break;
    default:throw Error("Unknown record type.");
  }
  return row;
}

// Upper bound. Ties use input order. Querying just before the first sample
// returns no data, even when that first sample is very close.
export function after(rows,ms){
  let a=0,b=rows.length;
  while(a<b){const m=(a+b)>>>1;if(rows[m].ms<=ms)a=m+1;else b=m}
  return a;
}
export const at=(rows,ms)=>rows[after(rows,ms)-1];

export class Recording {
  constructor(engine,name){
    this.engine=engine;this.name=name;
    this.rows=[];this.scans=[];this.frames=[];this.positions=new Map();this.channels=new Map();
    this.rejected=0;this.samples=0;this.bytes=0;this.observations=0;this.unsorted=false;
    this.reason="";
  }
  get first(){return this.rows[0]?.ms??0}
  get last(){return this.rows.at(-1)?.ms??0}
  get duration(){return this.last-this.first}
  get size(){return this.rows.length}
  get sample(){return this.samples>0&&this.samples===this.size}
  accept(text,origin="file"){
    if(!text.trim())return;
    if(this.size>=MAX_ROWS||this.bytes+text.length>MAX_BYTES)capacity();
    try{
      const row=decodeLine(text,this.engine);
      const bytes=utf8.encode(text).length+1;
      if(this.bytes+bytes>MAX_BYTES||this.observations+row.parts.length>MAX_OBSERVATIONS)capacity();
      const topics=new Set(row.parts.filter(p=>p.kind==="scalar"&&!this.channels.has(p.topic)).map(p=>p.topic));
      if(this.channels.size+topics.size>128)throw Error("Choose a recording with at most 128 channels.");
      this.bytes+=bytes;this.observations+=row.parts.length;
      if(row.sample)this.samples++;
      if(this.size&&row.ms<this.last)this.unsorted=true;
      row.origin=origin;
      this.rows.push(row);
      for(const p of row.parts){
        p.ms=row.ms;p.sample=row.sample;p.origin=origin;
        if(p.kind==="scan")this.scans.push(p);
        if(p.kind==="frame")this.frames.push(p);
        if(p.kind==="position"||p.kind==="scalar"){
          const map=p.kind==="position"?this.positions:this.channels,key=p.source??p.topic;
          if(!map.has(key))map.set(key,[]);
          map.get(key).push(p);
        }
      }
      return row;
    }catch(e){
      if(e instanceof Capacity)throw e;
      this.rejected++;this.reason=e.message;
    }
  }
  order(){
    if(this.unsorted){
      for(const rows of [this.rows,this.scans,this.frames,...this.positions.values(),...this.channels.values()]){
        rows.sort((a,b)=>a.ms-b.ms);
      }
      this.unsorted=false;
    }
    return this;
  }
  // Snapshot and position disclosure is explicit. An NMEA position is a
  // whole row, so excluding it also excludes its original wire sentence.
  lines({frames=false,positions=false,start=this.first,end=this.last}={}){
    return this.rows.filter(r=>r.ms>=start&&r.ms<=end&&
      (frames||r.parts[0].kind!=="frame")&&(positions||r.parts[0].kind!=="position")).map(r=>r.text+"\n");
  }
}

// Decode one bounded chunk at a time. Following a file holds the final
// fragment until its newline arrives. Opening a closed file accepts EOF.
export class Lines {
  constructor(){this.decoder=new TextDecoder("utf-8",{fatal:true});this.tail=""}
  push(bytes,emit,done=false){
    const text=this.tail+this.decoder.decode(bytes,{stream:!done});
    let start=0;
    for(let stop=text.indexOf("\n");stop>=0;stop=text.indexOf("\n",start)){
      if(stop-start>MAX_LINE)throw Error("Recording row too long.");
      emit(text.slice(start,stop).replace(/\r$/,""));
      start=stop+1;
    }
    this.tail=text.slice(start);
    if(this.tail.length>MAX_LINE)throw Error("Recording row too long.");
    if(done&&this.tail){emit(this.tail);this.tail=""}
  }
}

export async function readRecording(file,engine,signal){
  check(file.size<=MAX_BYTES,"Choose up to 32 MiB of recording data.");
  const recording=new Recording(engine,file.name);
  const gz=/\.gz$/i.test(file.name);
  if(gz)check(typeof DecompressionStream==="function","Unzip the recording before opening it here.");
  const stream=gz?file.stream().pipeThrough(new DecompressionStream("gzip")):file.stream();
  const input=stream.getReader(),lines=new Lines();
  const accept=t=>recording.accept(t);
  let total=0,last=performance.now();
  try{
    while(true){
      signal?.throwIfAborted();
      const {done,value}=await input.read();
      total+=value?.length||0;
      check(total<=MAX_BYTES,"Uncompressed data exceeds 32 MiB.");
      lines.push(value,accept,done);
      if(done)break;
      if(performance.now()-last>=30){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now()}
    }
  }finally{await input.cancel().catch(()=>{})}
  check(recording.size,recording.reason||"No complete observations in this recording.");
  return recording.order();
}
