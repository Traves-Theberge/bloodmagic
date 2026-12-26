import {readCloud} from "../../web_map_studio/lidar.js";

export const clamp=(x,a,b)=>Math.min(b,Math.max(x,a));
export const count=n=>n.toLocaleString("en-US");
export const sampleFile=new URL("../data/rim-passes.laz",import.meta.url);

// Keep source times as seconds at full precision. The bundled strips are
// surveyed on 2018-08-05, when GPS was 18 seconds ahead of UTC. A local
// LAS can use undated week seconds, or a different GPS–UTC offset.
export function clockOf(line,t) {
  const seconds=line.origin+t;
  if(line.archive)return new Date(Math.round((seconds+1315964782)*1000)).toISOString().slice(11,-1);
  return seconds.toFixed(6);
}

export async function timedSurvey(file,signal,progress=()=>{},allowStatic=false) {
  const archive=!file;
  const response=await fetch(new URL("../../web_map_studio/map_atlas_studio.wasm",import.meta.url),{signal});
  if(!response.ok)throw Error("Survey reader unavailable.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  if(!file){
    const sample=await fetch(sampleFile,{signal});
    if(!sample.ok)throw Error("Could not load the recording. Choose a local file.");
    file=await sample.blob();
  }
  const cloud=await readCloud(instance.exports,file,signal,progress,{timed:allowStatic?"auto":true});
  if(!cloud.pulses)return {cloud,static:true,reader:instance.exports};
  const {pulses,count:n,points,lo,hi}=cloud;
  // Many terrestrial writers choose a timed point format but leave
  // the GPS column constant. There is no timeline to scrub in that case.
  if(allowStatic&&pulses.gps.subarray(0,n).every(t=>t===pulses.gps[0])){
    cloud.pulses=null;
    return {cloud,static:true,reader:instance.exports};
  }
  const groups=new Map();
  for(let i=0;i<n;i++){
    const source=pulses.sources[i];
    let line=groups.get(source);
    if(!line){
      if(groups.size===4096)throw Error("Choose an area with at most 4,096 point source IDs.");
      groups.set(source,line={id:source,n:0,archive});
    }
    line.n++;
  }
  for(const line of groups.values())line.ids=new Uint32Array(line.n);
  for(let i=n-1;i>=0;i--){
    const line=groups.get(pulses.sources[i]);line.ids[--line.n]=i;
  }
  const lines=[...groups.values()].sort((a,b)=>a.id-b.id);
  for(const line of lines){
    const ids=line.ids;
    const tag=i=>pulses.gps[i];
    for(let i=1;i<ids.length;i++)if(tag(ids[i-1])>tag(ids[i])){
      ids.sort((a,b)=>tag(a)-tag(b));break;
    }
    line.n=ids.length;
    line.origin=tag(ids[0]);
    line.time=Float64Array.from(ids,i=>tag(i)-line.origin);
    line.duration=line.time.at(-1);
    if(!Number.isFinite(line.duration))throw Error("Unusable time extent.");
    line.axis=archive?"UTC":pulses.adjusted?"Adjusted GPS · s":"GPS week · s";
  }
  const span=hi.map((q,i)=>q-lo[i]);
  if(span.some(d=>d>1e12))throw Error("Check the survey scale.");
  const center=lo.map((q,i)=>q+span[i]*.5);
  return {cloud,lines,center,span,archive,name:archive?"Mount St. Helens":file.name};
}

// A whole point source is contiguous so the moving strip draws in two
// small calls without rebuilding buffers as time advances.
export function sceneOf(survey,line) {
  const {cloud,span,center}=survey;
  const {points,pulses,count:n,lo}=cloud;
  const ids=new Uint32Array(n);ids.set(line.ids);
  for(let i=0,j=line.n;i<n;i++)if(pulses.sources[i]!==line.id)ids[j++]=i;
  const data=new Float32Array(8*n);
  for(let j=0;j<n;j++){
    const i=ids[j],a=i*4,b=j*8;
    data[b]=points[a]-center[0];data[b+1]=points[a+1]-center[1];data[b+2]=points[a+2]-center[2];
    data[b+3]=j<line.n?line.time[j]:-1;
    data[b+4]=Math.min(1,(points[a+3]&65535)/cloud.top);
    data[b+5]=(points[a+2]-lo[2])/(span[2]||1);
    data[b+6]=pulses.angles[i];data[b+7]=.65;
  }
  return {data,n,span,center,line,ids};
}

export function nearest(seq,t){
  let a=0,b=seq.length-1;
  while(a<b){const m=(a+b)>>>1;if(seq[m]<t)a=m+1;else b=m;}
  return a && t-seq[a-1]<=seq[a]-t?a-1:a;
}
