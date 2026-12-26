import {check,manifestLimit,parse,serialize,sources} from "./model.js";
import {limitLocal,maxEmbedded,matchSource} from "./identity.js";
import {bundle,unbundle} from "./bundle.js";

const dataPath=d=>"data/"+d.id+"."+d.ref.ext;
const asText=str=>new Blob([str],{type:"text/plain;charset=utf-8"});
const readUtf8=async file=>{
  check(file.size<=manifestLimit,"Manifest exceeds 4 MiB.");
  return new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
};

// Test every embedded source before changing the open session. External
// references remain usable without a network, a handle or a retained path.
export async function checkSources(project,input,signal){
  const files=new Map(),refs=project.datasets.flatMap(sources);
  let total=0;
  for(const [id,blob] of input){
    signal?.throwIfAborted();
    const data=refs.find(d=>d.id===id);
    check(data&&!data.ref.builtin&&!files.has(id)&&blob instanceof Blob,"Unexpected project source.");
    total+=blob.size;
    check(blob.size<=maxEmbedded&&total<=limitLocal,
      "Use up to 160 MiB per embedded source and 384 MiB in total. Keep larger files as references.");
    files.set(id,await matchSource({...data.ref,id},blob,signal));
  }
  return files;
}
export async function openProject(file,kernel,signal){
  if(!file.name?.toLowerCase().endsWith(".zip")){
    return {project:parse(await readUtf8(file),kernel),files:new Map()};
  }
  const entries=await unbundle(file,signal);
  const project=parse(await readUtf8(entries.get("manifest.json")),kernel);
  const contents=new Map();
  for(const data of project.datasets.flatMap(sources)){
    if(data.ref.builtin)continue;
    const path=dataPath(data);
    if(entries.has(path)){
      contents.set(data.id,entries.get(path));
      entries.delete(path);
    }
  }
  for(const path of entries.keys())check(!path.startsWith("data/"),"Unexpected dataset file in archive.");
  return {project,files:await checkSources(project,contents,signal)};
}

// Quote text as text, including common spreadsheet formula prefixes.
export function cell(v){
  if(typeof v==="number")return String(v);
  const s=String(v);
  return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
}
export function annotationsCSV(project){
  const routes=project.datasets.some(d=>d.kind==="route");
  const credits=project.datasets.some(d=>d.credit);
  const rows=[["dataset_id","dataset","kind","note_id","title","detail","frame","x","y","z","level_index","strip","seconds",...(routes?["section_index","distance_m"]:[]),...(credits?["source_credit"]:[])]];
  for(const d of project.datasets)for(const n of d.notes){
    rows.push([d.id,d.name,d.kind,n.id,n.title,n.detail,
      d.kind==="site"?"local metres":d.kind==="route"?"WGS 84 lon/lat · "+n.datum:
        d.kind==="cloud"?"LAS XYZ · "+(d.units||"source units"):d.kind==="survey"?"LAS source units":n.clock?"elapsed seconds":"sensor XY metres, elapsed seconds",
      ...(n.clock?["","",n.time]:n.at.map(v=>v??"")),n.level===-1?"":n.level,d.kind==="survey"?n.strip:"",["survey","log"].includes(d.kind)?n.time:"",
      ...(routes?(d.kind==="route"?[n.route,n.distance]:["",""]):[]),...(credits?[d.credit||""]:[])]);
  }
  return rows.map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
}
export function manifestBlob(project,kernel){
  return new Blob([serialize(project,kernel)],{type:"application/json"});
}

// The caller elects each raw source separately. A review ZIP can include
// rendered views of private data even when all originals are omitted.
export async function exportProject(project,kernel,selected,render,signal){
  const text=serialize(project,kernel),snapshot=parse(text,kernel);
  const files=await checkSources(snapshot,selected,signal);
  const active=snapshot.datasets.find(d=>d.id===snapshot.focus);
  const lines=["BloodMagic Workspace 1","Open this ZIP directly in Project Workspace.",
    "Built-in datasets load from the studio. Relink references with the original files.",
    "Names, coordinates, notes and rendered views can contain sensitive information.","","Datasets"];
  async function* entries(){
    yield ["manifest.json",asText(text)];
    yield ["notes.csv",asText(annotationsCSV(snapshot))];
    for(const d of snapshot.datasets.flatMap(sources)){
      const attached=files.get(d.id);
      lines.push([d.id,d.name,d.ref.builtin|| (attached?dataPath(d):"external reference")].join("    "));
      if(attached)yield [dataPath(d),attached];
    }
    for(const d of snapshot.datasets)if(d.credit)lines.push("",d.name+"    "+d.credit);
    if(render){
      lines.push("","Views of "+active.name);
      const views=[null,...active.bookmarks];
      for(const [i,view] of views.entries()){
        signal?.throwIfAborted();
        const name="review/"+String(i).padStart(2,"0")+".png";
        lines.push(name+"    "+(view?view.name:"Current view"));
        yield [name,await render(active,view,i,views.length)];
      }
    }
    yield ["README.txt",asText(lines.join("\r\n")+"\r\n")];
  }
  return bundle(entries());
}
