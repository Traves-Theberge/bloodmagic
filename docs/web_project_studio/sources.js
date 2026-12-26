import {geometry} from "../web_blueprint_studio/geometry.js";
import {station} from "../web_blueprint_studio/station.js";
import {Drawing} from "../web_blueprint_studio/drawing.js";
import {unpack,maxDocument} from "../web_blueprint_studio/project.js";
import {registeredRaster,registeredCloud,footprint} from "../web_blueprint_studio/facility-field.js";
import {readCloud} from "../web_map_studio/lidar.js";
import {readTiff} from "../web_map_studio/geotiff.js";
import {imageFile} from "../web_map_studio/ingest.js";
import {signals} from "../web_signals_studio/bridge.js";
import {readRecording} from "../components/scan/recording.js";
import {timedSurvey} from "../web_signals_studio/recorder/flight.js";
import {bookmark,byId,check,createDataset,createProject} from "../components/project/model.js";

export async function asset(path,signal){
  const res=await fetch(new URL(path,import.meta.url),{signal});
  check(res.ok,"The studio couldn’t load "+path.split("/").pop()+". Check the connection and try again.");
  return res;
}
export async function wasm(path,signal){
  const {instance}=await WebAssembly.instantiate(await (await asset(path,signal)).arrayBuffer());
  return instance.exports;
}
const sampleDir="../web_blueprint_studio/samples/",atlas="../web_map_studio/";
async function sampleFile(path,signal){
  const res=await asset(path,signal);
  return new File([await res.blob()],path.split("/").pop());
}
async function readSite(file,signal){
  if(file)check(file.size<=maxDocument,"Use a Blueprint Studio project up to 128 MiB.");
  const doc=file?unpack(await file.text()):station();
  check(doc.levels.every(l=>l.calibrated),"Calibrate each storey in Blueprint Studio before opening a workspace.");
  const kit=geometry(await wasm("../web_blueprint_studio/atlas_plans.wasm",signal));
  const {parts}=new Drawing(kit,doc);
  const b=[Math.min(...parts.map(p=>p.bounds[0])),Math.min(...parts.map(p=>p.bounds[1])),
    Math.max(...parts.map(p=>p.bounds[2])),Math.max(...parts.map(p=>p.bounds[3]))];
  const base=Math.min(...doc.levels.map(l=>l.z)),peak=Math.max(...doc.levels.map(l=>l.z+l.height));
  const site={doc,parts,b,base,peak,grid:null,local:!!file};
  if(file)return site;

  // Same site control, horizontal epoch and NAVD88 project zero as
  // Blueprint Studio. No terrain is implicitly tied to an imported plan.
  const [reader,elevation,returns,photo,world]=await Promise.all([
    wasm(atlas+"map_atlas_studio.wasm",signal),sampleFile(sampleDir+"cascade-ground.tif",signal),
    sampleFile(sampleDir+"cascade-returns.laz",signal),sampleFile(atlas+"data/rim-aerial.jpg",signal),
    sampleFile(atlas+"data/rim-aerial.jgw",signal)
  ]);
  const grid=footprint({b}),options={kernel:kit,site:doc.site,wasm:reader,signal,grid,zero:2242,epoch:2010,assume:true,epsg:6339};
  const bytes=new Uint8Array(await elevation.arrayBuffer());
  const raw=await readTiff({name:elevation.name,size:bytes.length,signal,read(offset,n){
    signal?.throwIfAborted();return bytes.slice(offset,offset+n);
  }});
  Object.assign(grid,registeredRaster({...options,source:raw}));
  const aerial=await imageFile(reader,[photo,world],32610);
  Object.assign(grid,registeredRaster({...options,source:aerial,texture:true}));
  const cloud=await readCloud(reader,returns,signal);
  grid.cloud=await registeredCloud({...options,cloud});
  grid.peak=grid.heights.reduce((n,v)=>Number.isFinite(v)?Math.max(n,Math.abs(v)):n,1);
  site.grid=grid;
  return site;
}
export async function readData(kind,file,signal,progress){
  if(kind==="site")return readSite(file,signal);
  if(kind==="survey")return timedSurvey(file,signal,progress);
  const core=await signals();
  const input=file||new File([await (await asset("../web_signals_studio/data/bench.bin",signal)).blob()],"bench.ndjson.gz");
  return readRecording(input,core,signal);
}

export function hasLayer(source,role){
  switch(role){
    case "routes":return !!source.doc?.context?.some(r=>r.kind!=="boundary");
    case "boundary":return !!source.doc?.context?.some(r=>r.kind==="boundary");
    case "cloud":case "aerial":case "terrain":case "contours":return !!source.grid;
    case "sweep":case "strip":return !!(source.cloud||source.scans?.length);
    case "context":return source.lines?.length>1;
    case "fix":return !!source.positions?.size;
    case "sensor":return !!source.channels?.size;
    case "photo":return !!source.frames?.length;
    case "devices":case "doors":return source.parts?.some(p=>p.devices.some(d=>(d.type.group==="opening")===(role==="doors")));
    default:return true;
  }
}
export const lineOf=(source,pose)=>source.cloud?source.lines.find(l=>l.id===pose.strip):null;
export function timeSpan(source,pose){
  return source.cloud?lineOf(source,pose)?.duration:(source.duration||0)/1000;
}
export function checkData(data,source){
  if(data.kind==="site"){
    check(source.parts.length===data.layers.filter(r=>r.role==="floor").length,"Storey count changed. Check the project source.");
    return;
  }
  for(const pose of [data.pose,...data.bookmarks.map(b=>b.pose),...data.notes]){
    if(data.kind==="log"&&pose.channel!=null)check(pose.channel<Math.max(1,source.channels.size)&&
      pose.station<Math.max(1,source.positions.size),"Unknown recording channel.");
    const span=timeSpan(source,pose);
    check(Number.isFinite(span)&&pose.time<=span+.00001,"The saved strip or time is outside this dataset.");
  }
}
function safe(text,limit=80){
  return text.replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,limit);
}
export function makeDataset(id,kind,name,ref,source){
  const levels=source.doc?.levels.map((l,i)=>safe(l.name)||"Storey "+(i+1));
  const data=createDataset(id,kind,name,ref,levels);
  for(const r of data.layers){
    if(ref.builtin!=="campus"&&!hasLayer(source,r.role))r.visible=false;
    if(r.role==="floor")r.visible=source.doc.levels[r.level].visible;
  }
  if(kind==="survey"){
    const line=source.lines.reduce((a,b)=>a.n>b.n?a:b);
    data.pose.strip=line.id;data.pose.time=line.duration*.47;
  }else if(kind==="log"){
    data.pose.time=source.duration/1000;
    if(source.frames.length&&!source.positions.size&&!source.channels.size&&!source.scans.length){
      data.layers.find(r=>r.role==="photo").visible=true;
    }
  }
  return data;
}

function saveView(item,name,pose,configure=()=>{},note=0){
  const first=bookmark(item,name,note);
  Object.assign(first.pose,pose);
  configure(first.layers);
  item.bookmarks.push(first);
}
export function demoSite(id,source){
  const item=makeDataset(id,"site","Cascade 17",{builtin:"campus"},source);
  const add=(level,kind,title,detail)=>{
    const found=source.parts[level].devices.find(d=>d.item.kind===kind);
    if(!found)return;
    item.notes.push({id:item.notes.length+1,title,detail:found.item.tag+" · "+detail,
      at:Array.from(found.anchor),level,time:0,strip:0,clock:false});
  };
  add(1,"double","Hall entrance","Check door swing against the clear path to the service gallery.");
  add(5,"gateway","Mast gateway","Trace the uplink back to the equipment wing.");
  add(2,"air","Air monitor","Confirm the mounting height at this sampling point.");
  saveView(item,"Site overview",{},()=>{},1);
  saveView(item,"Vertical services",{yaw:-.8,tilt:.32,gap:5,zoom:.99},rows=>{
    byId(rows,9).opacity=24;byId(rows,6).visible=false;
  });
  saveView(item,"Process floor",{yaw:0,tilt:Math.PI/2,zoom:1.04},rows=>{
    for(const r of rows)if(r.role==="floor")r.visible=r.level===1;
    byId(rows,9).visible=false;byId(rows,6).visible=false;
  },1);
  saveView(item,"Ground survey",{yaw:.32,tilt:1.13,zoom:.61},rows=>{
    byId(rows,2).visible=false;byId(rows,12).visible=true;
    byId(rows,10).opacity=38;byId(rows,1).visible=false;
  });
  return item;
}

export function sample(kind,id,site){
  if(kind==="site")return demoSite(id,site);
  if(kind==="survey"){
    const item=createDataset(id,kind,"Crater rim",{builtin:"rim"});
    Object.assign(item.pose,{strip:10006,time:11,yaw:.82,tilt:.61,zoom:1.06});
    saveView(item,"Return sweep",{});
    saveView(item,"Overhead",{yaw:0,tilt:Math.PI/2,zoom:.93});
    saveView(item,"Profile",{yaw:0,tilt:.04,zoom:1.14,mode:2});
    return item;
  }
  const item=createDataset(id,kind,"Loopback",{builtin:"bench"});
  Object.assign(item.pose,{time:12.5,zoom:.99});
  saveView(item,"Scan history",{});
  saveView(item,"Sensor plane",{yaw:0,tilt:Math.PI/2,zoom:1.045});
  saveView(item,"Time profile",{yaw:0,tilt:.02,zoom:1.23});
  return item;
}
export async function example(signal){
  const doc=station(),kit=geometry(await wasm("../web_blueprint_studio/atlas_plans.wasm",signal));
  const site=new Drawing(kit,doc);
  const campus=sample("site",1,site);
  return createProject("Field review",[campus,sample("survey",2),sample("log",3)]);
}
