import {$,icons,text,icon} from "../components/project/dom.js";
import * as ui from "./panels.js";
import {workspaceKernel} from "../components/project/kernel.js";
import {projectShelf} from "../components/project/storage.js";
import {receiveProject} from "../components/project/handoff.js";
import {History} from "../components/project/history.js";
import {identity,matchSource} from "../components/project/identity.js";
import {byId,active,initialPose,recall,check,copy,nextId,detect,className,missingSource,surfaceKey,maxDatasets,createProject,serialize} from "../components/project/model.js";
import {hitNote} from "../components/project/view.js";
import {Painter} from "./painter.js";
import {wasm,example,sample,readData,makeDataset,checkData,timeSpan} from "./sources.js";
import {controls} from "./controls.js";
import {Dialogs} from "./dialogs.js";

const params=new URL(location.href).searchParams;
const abort=e=>e?.name==="AbortError";
function report(error){
  if(abort(error))return;
  const message=error.name==="QuotaExceededError"?"Browser storage is full. Exclude local copies or export a ZIP.":error.message||String(error);
  if($("modal").open){text("problem",message);$("problem").hidden=false}
  else ui.status(message,true);
}

function locate(d,n){
  if(d.kind==="route")Object.assign(d.pose,{distance:n.distance,route:n.route});
  else if(d.kind==="cloud")Object.assign(d.pose,{cut:n.cut,thickness:n.thickness,angle:n.angle});
  else if(d.kind!=="site"){d.pose.time=n.time;d.pose.strip=n.strip}
}
class Workspace{
  constructor(kernel){
    this.kernel=kernel;
    this.history=new History(kernel);
    this.shelf=projectShelf(kernel);
    this.painter=new Painter(kernel,()=>this.invalidate(),params.get("software")==="1");
    this.folded=new Set();
    this.dialogs=new Dialogs(this);
    this.source=null;
    this.files=new Map();
    this.tool="rotate";
    this.run=null;
    this.observer=new ResizeObserver(()=>this.invalidate());
    this.observer.observe($("stage"));
  }
  get data(){return active(this.project)}
  get home(){return initialPose(this.data.kind)}
  get plan(){return this.kernel.compose(this.data.layers)}
  progress(n,label){
    if(label)text("working",label);
    if(Number.isFinite(n))$("progress").value=n;
    else $("progress").removeAttribute("value");
  }
  async during(label,action,cancellable=true){
    if(this.run)return;
    this.pause();
    const control=this.run=new AbortController();
    this.progress(null,label);
    $("cancel").hidden=!cancellable;
    $("cancel").onclick=()=>control.abort();
    $("busy").oncancel=e=>{e.preventDefault();if(cancellable)control.abort()};
    $("busy").showModal();
    try{return await action(control.signal)}
    finally{
      $("busy").close();this.run=null;
    }
  }
  async task(fn){
    try{await fn()}catch(e){report(e)}
  }
  async sourceFor(data,files,signal){
    const file=files.get(data.id);
    if(missingSource(data,files))return null;
    const src=await readData(data.kind,file,signal,(value,label)=>this.progress(value,label),
      {kernel:this.kernel,surface:files.get(surfaceKey(data.id))});
    signal.throwIfAborted();
    checkData(data,src);
    return src;
  }
  install(project,files,entry,source,unsaved=false,selected){
    this.pause();
    this.project=project;this.files=files;this.entry=entry;
    this.history.reset(project);
    if(unsaved)this.history.saved="";
    this.setSource(source,selected);
    document.body.dataset.ready="1";
  }
  setSource(source,selected){
    this.source=source;
    if(!source)$("scene").width=0;
    this.painter.install(this.data,source);
    this.point=null;
    this.layer=this.data.layers.find(r=>r.role==="floor"&&r.level===Math.min(1,(source?.parts.length||1)-1))?.id||1;
    const p=this.data.pose;
    this.selected=selected??this.data.bookmarks.find(({note,pose})=>note&&pose.time===p.time&&
      pose.strip===p.strip&&pose.route===p.route&&pose.distance===p.distance&&
      pose.cut===p.cut&&pose.angle===p.angle&&pose.thickness===p.thickness)?.note??0;
    this.folded.clear();this.tool="rotate";this.rendered=null;
    this.refresh();
  }
  async open(project,files,entry,signal){
    serialize(project,this.kernel);
    const source=await this.sourceFor(active(project),files,signal);
    signal.throwIfAborted();
    this.install(project,files,entry,source,false,0);
  }
  focus(id){
    if(this.project.focus===id)return;
    this.task(()=>this.during("Opening dataset…",async signal=>{
      const source=await this.sourceFor(byId(this.project.datasets,id),this.files,signal);
      signal.throwIfAborted();
      this.project.focus=id;
      this.setSource(source);
    }));
  }
  async add({kind,file,title,replace=false,surface,staticView=false},signal){
    check(replace||this.project.datasets.length<maxDatasets,"Use at most 24 datasets per project.");
    const id=replace?1:nextId(this.project.datasets);
    let ref;
    if(file){
      const type=detect(file.name);kind=type.kind;
      if(kind==="survey"&&staticView)kind="cloud";
      const hash=await identity(file,signal,n=>this.progress(n,"Identifying file…"));
      ref={...hash,ext:type.ext};
      if(surface){
        check(kind==="route"&&/\.tiff?$/i.test(surface.name),"Choose a route and an elevation GeoTIFF.");
        const ext=surface.name.split(".").pop().toLowerCase();
        ref.surface={...await identity(surface,signal,n=>this.progress(n,"Identifying terrain…")),ext};
        surface=new File([surface],"terrain-"+id+"."+ext,{lastModified:0});
      }
      file=new File([file],"dataset-"+id+"."+type.ext,{lastModified:0});
    }
    this.progress(null,"Reading dataset…");
    const src=await readData(kind,file,signal,(n,label)=>this.progress(n,label),{surface,kernel:this.kernel,auto:!!file});
    if(src.static)kind="cloud";
    const item=file?makeDataset(id,kind,"Local "+className[kind].toLowerCase()+" "+id,ref,src):sample(kind,id,src);
    checkData(item,src);
    signal.throwIfAborted();
    const project=replace?createProject(title,[item]):copy(this.project);
    if(!replace){project.datasets.push(item);project.focus=id}
    const files=replace?new Map():new Map(this.files);
    if(file)files.set(id,file);
    if(surface)files.set(surfaceKey(id),surface);
    serialize(project,this.kernel);
    this.install(project,files,replace?null:this.entry,src,true);
  }
  async remove(id,signal){
    const project=copy(this.project),files=new Map(this.files);
    check(project.datasets.length>1,"A project needs at least one dataset.");
    project.datasets=project.datasets.filter(d=>d.id!==id);
    files.delete(id);files.delete(surfaceKey(id));
    project.focus=project.datasets[0].id;
    const source=await this.sourceFor(active(project),files,signal);
    signal.throwIfAborted();
    this.install(project,files,this.entry,source,true);
  }
  async relink(file,signal){
    const d=this.data;
    const missing=missingSource(d,this.files);
    check(missing,"All originals are linked.");
    const checked=await matchSource({...missing.ref,id:missing.id},file,signal,n=>this.progress(n,"Checking original bytes…"));
    const files=new Map(this.files);
    files.set(missing.id,checked);
    const src=await this.sourceFor(d,files,signal);
    signal.throwIfAborted();
    this.files=files;this.setSource(src);
    ui.status(src?"Original verified · Available in this session.":"Route verified · Relink the terrain file to continue.");
  }
  invalidate(){
    if(this.frame)return;
    this.frame=requestAnimationFrame(()=>{
      this.frame=0;
      try{this.draw()}catch(e){report(e)}
    });
  }
  draw(){
    if(!this.source)return;
    const canvas=$("scene"),w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<2||h<2)return;
    this.rendered=this.painter.draw(canvas,w,h,this.data,{selected:this.selected,cursor:this.point});
    const plot=Math.round(this.rendered.ctx.plot?.h||0)+"px";
    if($("stage").style.getPropertyValue("--plot")!==plot)$("stage").style.setProperty("--plot",plot);
  }
  refresh(thumbs=true){
    if(!byId(this.data.layers,this.layer))this.layer=1;
    if(!byId(this.data.notes,this.selected))this.selected=0;
    ui.panels(this,thumbs);ui.tool(this);this.invalidate();
  }
  edit(fn,thumbs=false){
    this.pause();
    this.project=this.history.edit(this.project,fn);
    this.refresh(thumbs);
  }
  begin(){
    this.pause();this.history.begin(this.project);
  }
  end(){
    try{this.history.finish(this.project)}
    catch(e){this.project=this.history.cancel(this.project);this.refresh();report(e);return}
    ui.markView(this);ui.title(this);
  }
  travel(forward){
    this.task(()=>this.during(forward?"Redo…":"Undo…",async signal=>{
      const from=forward?this.history.future:this.history.past;
      if(!from.length)return;
      const candidate=JSON.parse(from.at(-1)),switching=this.project.focus!==candidate.focus;
      const source=switching?await this.sourceFor(active(candidate),this.files,signal):this.source;
      signal.throwIfAborted();
      this.project=this.history.travel(this.project,forward);
      this.point=null;
      if(switching)this.setSource(source);
      else this.refresh();
    }));
  }
  hint(){
    ui.tool(this);
    if(this.source){
      ui.status(this.data.kind==="route"?"Select the route or its profile to inspect a distance":
        this.data.kind==="cloud"?"Select a point in the cloud or the cross-section":
        this.data.kind==="log"?"XY in sensor metres · Z is time":
        this.data.kind==="survey"?"Choose a return to inspect its coordinates and time":
        this.source.local?"Vector model · Sheet images stay in Blueprint Studio":"Select a device or pin a note on the active floor");
    }
  }
  choose(tool){
    this.tool=tool;
    if(tool==="pin")this.pause();
    this.hint();
  }
  pick(x,y){
    if(!this.source)return;
    this.pause();
    if(this.frame||!this.rendered)this.draw();
    const note=hitNote(this.rendered.hits,x,y);
    if(note&&this.tool!=="pin"){this.selectNote(note);return}
    const row=byId(this.data.layers,this.layer);
    const point=this.painter.pick(this.rendered,x,y,this.data,row?.role==="floor"?row.level:-1);
    if(!point){ui.status(this.data.kind==="route"?"Select a visible route or its profile.":
      "Choose a visible return or a point on the active floor.",true);return}
    this.selected=0;this.point=point;
    if(this.data.kind!=="site"){
      this.edit(d=>locate(d,point));
    }else{ui.selection(this);this.invalidate()}
    if(this.tool==="pin"){this.choose("rotate");this.dialogs.note()}
    else ui.status("Selection updated · Annotate here to save it.");
  }
  selectNote(id){
    const n=byId(this.data.notes,id);
    if(!n)return;
    this.pause();this.selected=id;this.point=null;
    this.edit(d=>locate(d,n));
    const hidden=!this.plan.find(r=>r.role==="notes")?.alpha||
      n.level!==-1&&!this.plan.find(r=>r.role==="floor"&&r.level===n.level)?.alpha;
    if(hidden)ui.status("This annotation or its floor is hidden. Enable the layer to see it.",true);
  }
  recall(id){
    this.point=null;
    this.selected=byId(this.data.bookmarks,id).note;
    this.edit(d=>recall(d,byId(d.bookmarks,id)));
  }
  pause(){
    if(!this.playing)return;
    cancelAnimationFrame(this.playing);this.playing=0;
    $("play").replaceChildren(icon("play"));$("play").title="Play";$("play").setAttribute("aria-label","Play");
    this.end();
  }
  play(){
    if(this.playing){this.pause();return}
    const p=this.data.pose,route=this.data.kind==="route";
    if(!route&&this.data.kind!=="survey"&&this.data.kind!=="log")return;
    const field=route?"distance":"time",end=route?this.source.lines[p.route].length:timeSpan(this.source,p);
    if(!end)return;
    this.begin();
    this.point=null;this.selected=0;ui.selection(this);
    const start=performance.now(),offset=p[field]>=end?0:p[field];
    $("play").replaceChildren(icon("pause"));$("play").title="Pause";$("play").setAttribute("aria-label","Pause");
    const step=now=>{
      p[field]=Math.min(end,offset+(now-start)/1000*(route?end/26:1));
      ui.cursor(this);this.invalidate();
      if(p[field]>=end)this.pause();
      else this.playing=requestAnimationFrame(step);
    };
    this.playing=requestAnimationFrame(step);
  }
  async receive(signal){
    const {file,pose}=await receiveProject();
    signal.throwIfAborted();
    await this.add({file,replace:true,title:"Field review"},signal);
    const d=this.data,p=d.pose,s=this.source;
    if(pose){
      if(d.kind==="survey"&&s.lines.some(l=>l.id===pose.strip))p.strip=pose.strip;
      const at=d.kind==="log"?(pose.ms-s.first)/1000:pose.time;
      if(Number.isFinite(at))p.time=Math.max(0,Math.min(at,timeSpan(s,p)));
      if(d.kind==="log"){
        p.channel=Math.max(0,[...s.channels.keys()].indexOf(pose.topic));
        p.station=Math.max(0,[...s.positions.keys()].indexOf(pose.source));
      }
      const camera=copy(p);
      for(const key of ["yaw","tilt","zoom","dx","dy","mode"])if(Number.isFinite(pose[key]))camera[key]=pose[key];
      d.pose=camera;
      try{serialize(this.project,this.kernel)}catch{d.pose=p}
    }
    this.refresh();
    ui.status("Session copy · Keep the source via Dataset or include it when saving.");
  }
  async loadSample(signal){
    const sample=params.get("dataset");
    const project=await example(signal,sample);
    const d=project.datasets.find(x=>x.ref.builtin===sample)||active(project);
    project.focus=d.id;
    const source=await this.sourceFor(d,new Map(),signal);
    if(sample===d.ref.builtin){
      if(d.kind==="survey"&&params.has("strip")&&source.lines.some(l=>l.id===Number(params.get("strip"))))
        d.pose.strip=Number(params.get("strip"));
      const at=Number(params.get("at"));
      if(params.has("at")&&Number.isFinite(at)&&at>=0)d.pose.time=at;
      d.pose.time=Math.min(timeSpan(source,d.pose),d.pose.time);
      const camera=["yaw","tilt","zoom","dx","dy","gap","mode"];
      if(d.kind==="route")camera.push("route","distance");
      if(d.kind==="cloud")camera.push("cut","angle","thickness");
      const candidate=copy(d.pose);
      for(const k of camera)if(params.has(k))candidate[k]=Number(params.get(k));
      const prior=d.pose;
      d.pose=candidate;
      try{serialize(project,this.kernel);checkData(d,source)}catch{d.pose=prior}
    }
    this.install(project,new Map(),null,source);
  }
}
async function start(){
  icons();
  const kernel=workspaceKernel(await wasm("../web_map_studio/atlas_workspace.wasm"));
  const app=new Workspace(kernel);
  if(params.has("receive")){
    try{await app.during("Opening studio snapshot…",signal=>app.receive(signal),false)}
    catch(e){
      await app.during("Opening field review…",signal=>app.loadSample(signal),false);
      report(e);
    }
  }else await app.during("Opening field review…",signal=>app.loadSample(signal),false);
  controls(app);
  window.__bloodmagic={snapshot(){
    const d=app.data;
    return {ready:!!app.source,kind:d.kind,builtin:d.ref.builtin||null,focus:d.id,datasets:app.project.datasets.length,
      layers:d.layers.length,bookmarks:d.bookmarks.length,notes:d.notes.length,selection:app.selected,layer:app.layer,
      pose:copy(d.pose),saved:!!app.entry,dirty:app.history.dirty(app.project),
      points:app.source?.cloud?.count,total:app.source?.cloud?.total,section:app.rendered?.ctx.cut?.count,
      routes:d.kind==="route"?app.source?.lines.length:undefined,
      gpu:d.kind==="cloud"?!!app.painter.cloud.points.gpu:d.kind==="route"?!!app.painter.route.mesh?.gl:!!app.painter.scan.gpu,engine:"Blood"};
  }};
}
start().catch(e=>{
  report(e);
  const panel=$("missing");
  panel.hidden=false;
  panel.querySelector("h2").textContent="Workspace unavailable";
  text("missingText",e.message);
  text("relink","Reload");$("relink").onclick=()=>location.reload();
});
