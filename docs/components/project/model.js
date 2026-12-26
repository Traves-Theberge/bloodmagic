import {layers} from "./tree.js";
import {maxSource,chunkBytes} from "./identity.js";

// File contract v1. No handles, runtime objects, fetch URLs or file paths.
// Decode into a fresh object, validating a complete candidate before swapping
// the open workspace. Unknown fields never round-trip into later exports.
export const format="bloodmagic-workspace",version=1,manifestLimit=4*1024*1024;
export const maxDatasets=24,maxViews=48,maxNotes=500;
export const copy=value=>structuredClone(value);
export const active=project=>project.datasets.find(d=>d.id===project.focus);
export const nextId=rows=>rows.reduce((n,r)=>Math.max(n,r.id+1),1);
export const byId=(rows,id)=>rows.find(r=>r.id===id);
export const types={
  site:["blueprint.json"],survey:["las","laz","las.gz","laz.gz"],log:["ndjson","jsonl","ndjson.gz","jsonl.gz"],
  route:["geojson","gpx"],cloud:["las","laz","las.gz","laz.gz"]
};
export const builtins={campus:"site",rim:"survey",bench:"log",trails:"route",bedretto:"cloud"};
// Preserve attribution for the distributed samples across imports, file
// renames, image exports and manifest round trips.
const credits={
  bedretto:"Pooya Hamdi (2026) · Bedretto Tunnel · https://doi.org/10.3929/ethz-c-000801363 · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · 10 cm E57 to LAZ",
  trails:"USDA Forest Service · National Forest System Trails · USGS 3DEP n47w123 · Terrain resampled to a 10 m grid, NAVD88 · Elevations are estimates"
};
export const className={site:"Blueprint",survey:"Survey",log:"Recording",route:"Route",cloud:"Point cloud"};
export function detect(name){
  const lower=name.toLowerCase();
  for(const [kind,list] of Object.entries(types)){
    for(const ext of list)if(lower.endsWith("."+ext))return {kind,ext};
  }
  throw Error("Choose a blueprint, LAS or LAZ, Recorder NDJSON, GPX or route GeoJSON.");
}
export function check(ok,message="Invalid workspace data."){
  if(!ok)throw Error(message);
}
const uint=(n,max=2147483647)=>{check(Number.isSafeInteger(n)&&n>=0&&n<=max);return n};
const id=n=>{uint(n);check(n!==0);return n};
const flag=v=>{check(typeof v==="boolean");return v};
function text(t,max=80,empty=false){
  check(typeof t==="string"&&t.length<=max&&(empty||t.trim().length>0)&&!/[\x00-\x1f\x7f]/.test(t),"Invalid or oversized text in workspace.");
  return t;
}
function number(x,min=-1e12,max=1e12){check(Number.isFinite(x)&&x>=min&&x<=max,"Invalid project coordinate.");return x}
function list(items,max){check(Array.isArray(items)&&items.length<=max,"Invalid list or too many project records.");return items}
function unique(rows,what){
  check(new Set(rows.map(r=>r.id)).size===rows.length,"Duplicate "+what+" ID.");
  return rows;
}

export function initialPose(kind){
  const p={yaw:kind==="site"?-.55:kind==="log"?-.51:.82,tilt:kind==="log"?.43:.56,
    zoom:1,dx:0,dy:0,gap:0,strip:0,time:0,mode:0,channel:0,station:0};
  if(kind==="route")Object.assign(p,{route:0,distance:0,yaw:-.32,tilt:.79});
  if(kind==="cloud")Object.assign(p,{cut:.5,angle:0,thickness:.03,yaw:-.28,tilt:.68});
  return p;
}
export function readPose(p,kind){
  const pose={yaw:number(p.yaw,-65536,65536),tilt:number(p.tilt,.01,Math.PI/2),zoom:number(p.zoom,.08,80),
    dx:number(p.dx,-200,200),dy:number(p.dy,-200,200),gap:number(p.gap,0,30),
    strip:uint(p.strip,65535),time:number(p.time,0,1e12),mode:uint(p.mode,2),channel:uint(p.channel,127),station:uint(p.station,16384)};
  if(kind==="route")Object.assign(pose,routeLocation(p));
  if(kind==="cloud"){
    Object.assign(pose,section(p));
    if(p.face!==undefined&&flag(p.face))pose.face=true;
  }
  return pose;
}

function routeLocation(p){return {route:uint(p.route,255),distance:number(p.distance,0,5000000)}}
function section(p){
  return {cut:number(p.cut,0,1),angle:number(p.angle,0,180),thickness:number(p.thickness,.0001,1)};
}

// Source keys stay stable across layer moves, renames and relinks.
export const surfaceKey=id=>"terrain-"+id;
export function sources(d){
  const rows=[{id:d.id,name:d.name,ref:d.ref}];
  if(d.ref.surface)rows.push({id:surfaceKey(d.id),name:d.name+" · Terrain",ref:d.ref.surface});
  return rows;
}
export function missingSource(d,files){
  return sources(d).find(s=>!s.ref.builtin&&!files.has(s.id));
}

export function createDataset(id,kind,name,ref,levels=[]){
  const rows=layers(kind,levels);
  if(kind==="site"&&ref.builtin!=="campus"){
    const exclude=new Set(["terrain","contours","cloud","aerial"]);
    for(let i=rows.length-1;i>=0;i--)if(exclude.has(rows[i].role)||rows[i].id===9)rows.splice(i,1);
  }
  const data={id,kind,name,ref,pose:initialPose(kind),layers:rows,notes:[],bookmarks:[]};
  if(Object.hasOwn(credits,ref.builtin))data.credit=credits[ref.builtin];
  if(ref.builtin==="bedretto")data.units="m";
  return data;
}
export function createProject(title,datasets){
  return {format,version,title,focus:datasets[0].id,datasets,output:{width:2400,labels:true}};
}
export function bookmark(data,name,note=0){
  check(data.bookmarks.length<maxViews,"A dataset supports up to 48 bookmarks.");
  return {id:nextId(data.bookmarks),name:text(name),pose:copy(data.pose),layers:copy(data.layers),note};
}
export function recall(data,mark){
  data.pose=copy(mark.pose);data.layers=copy(mark.layers);
}
export function removeNote(data,key){
  data.notes=data.notes.filter(n=>n.id!==key);
  for(const b of data.bookmarks)if(b.note===key)b.note=0;
}
function readRef(kind,ref){
  if(Object.hasOwn(ref,"builtin")){
    check(typeof ref.builtin==="string"&&Object.hasOwn(builtins,ref.builtin)&&builtins[ref.builtin]===kind,
      "Unknown bundled dataset.");
    return {builtin:ref.builtin};
  }
  const source=readFileRef(types[kind],ref);
  if(kind==="route"&&Object.hasOwn(ref,"surface"))source.surface=readFileRef(["tif","tiff"],ref.surface);
  return source;
}
function readFileRef(extensions,ref){
  check(extensions.includes(ref.ext)&&ref.bytes>0,"Unknown local source or file type.");
  const bytes=uint(ref.bytes,maxSource);
  const hashes=list(ref.sha256,Math.ceil(maxSource/chunkBytes));
  check(hashes.length===Math.ceil(bytes/chunkBytes)&&hashes.every(t=>typeof t==="string"&&/^[0-9a-f]{64}$/.test(t)),
    "Invalid source file identity.");
  return {ext:ref.ext,bytes,sha256:hashes.slice()};
}
function readLayers(input,schema,kernel){
  const rows=unique(list(input,512).map(row=>{
    const base=byId(schema,id(row.id));
    check(base&&row.role===base.role&&row.parent===base.parent&&row.level===base.level,"Unexpected or misparented layer.");
    return {...base,name:text(row.name,128),visible:flag(row.visible),opacity:uint(row.opacity,100)};
  }),"layer");
  check(rows.length===schema.length,"Incomplete workspace layer tree.");
  kernel.compose(rows);
  return rows;
}
function readNote(n,levels,kind){
  check(Array.isArray(n.at)&&n.at.length===3&&Number.isInteger(n.level)&&n.level>=-1&&n.level<levels,"Invalid note anchor.");
  check((kind==="site")===(n.level>=0)&&(!n.clock||kind==="log")&&
    (kind!=="log"||n.at[2]===n.time)&&
    (kind!=="site"||n.time===0)&&(kind==="survey"||n.strip===0),"Annotation and coordinate frame disagree.");
  const route=kind==="route",cloud=kind==="cloud";
  const extra=route?{...routeLocation(n),datum:text(n.datum,48)}:cloud?section(n):{};
  if(route||cloud)check(n.time===0,"Spatial annotations cannot carry a recording time.");
  const at=route?[number(n.at[0],-180,180),number(n.at[1],-85.05112877,85.05112877),
    n.at[2]===null?null:number(n.at[2],-1e6,1e6)]:n.at.map(x=>number(x));
  return {...extra,id:id(n.id),title:text(n.title),detail:text(n.detail,360,true),at,
    level:n.level,clock:flag(n.clock??false),strip:uint(n.strip,65535),time:number(n.time,0,1e12)};
}
function readDataset(input,kernel){
  const {kind}=input;
  check(typeof kind==="string"&&Object.hasOwn(types,kind),"Invalid workspace dataset type.");
  const ref=readRef(kind,input.ref);
  const levels=list(input.layers,512).filter(r=>r.role==="floor").length;
  check(kind==="site"?levels>0&&levels<=32:!levels,"Invalid floor count.");
  const item=createDataset(id(input.id),kind,text(input.name),ref,Array(levels).fill("Storey"));
  if(!item.credit&&input.credit!==undefined)item.credit=text(input.credit,320,true);
  if(kind==="cloud"&&!item.units&&input.units!==undefined){
    check(["units","m","ft","US ft"].includes(input.units),"Unknown coordinate unit.");
    item.units=input.units;
  }
  item.pose=readPose(input.pose,kind);
  const schema=item.layers;
  item.layers=readLayers(input.layers,schema,kernel);
  item.notes=unique(list(input.notes,maxNotes).map(n=>readNote(n,levels,kind)),"annotation");
  item.bookmarks=unique(list(input.bookmarks,maxViews).map(b=>{
    check(b.note===0||byId(item.notes,b.note),"A bookmark references a missing note.");
    return {id:id(b.id),name:text(b.name),pose:readPose(b.pose,kind),layers:readLayers(b.layers,schema,kernel),note:uint(b.note)};
  }),"bookmark");
  return item;
}
export function validate(value,kernel){
  check(value?.format===format&&value.version===version,"Choose a BloodMagic workspace, version 1.");
  const datasets=unique(list(value.datasets,maxDatasets).map(data=>readDataset(data,kernel)),"dataset");
  const focus=id(value.focus);
  check(byId(datasets,focus),"Missing active dataset.");
  const {width,labels}=value.output;
  check([1600,2400,3840].includes(width),"Unexpected output size.");
  return {format,version,title:text(value.title),focus,datasets,output:{width,labels:flag(labels)}};
}
export function serialize(doc,kernel){
  const text=JSON.stringify(validate(doc,kernel));
  check(new Blob([text]).size<=manifestLimit,"Manifest exceeds 4 MiB. Reduce the number of views or notes.");
  return text;
}
export function parse(text,kernel){
  check(text.length<=manifestLimit&&new Blob([text]).size<=manifestLimit,"Manifest exceeds 4 MiB.");
  let decoded;
  try{decoded=JSON.parse(text)}catch{throw Error("Invalid workspace JSON.")}
  try{return validate(decoded,kernel)}
  catch(e){if(e instanceof TypeError)throw Error("Incomplete workspace. Check the file and try again.");throw e}
}
