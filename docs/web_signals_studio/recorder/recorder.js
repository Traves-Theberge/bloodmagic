import "../../components/scan/scan-view.js";
import "../../components/light/signal-window.js";
import {loadControls} from "../../components/light/controls.js";
import {project,lower} from "../../components/scan/view.js";
import {sendProject,exampleURL} from "../../components/project/handoff.js";
import {devices} from "./devices.js";
import {timedSurvey,sceneOf,clockOf,count,clamp,nearest} from "./flight.js";
import {$,set,charts,compass} from "./plots.js";

const params=new URLSearchParams(location.search);
const scan=$("scan"),range=$("range"),canvas=$("envelope"),file=$("fileDialog");
let survey,line,scene,plots,index=0,time=0,locked=false,playing=false,repeat=false,ticket=0,prev=0,job;
let original=null;
const stepSize=1_000_000;
const frac=t=>line.duration?t/line.duration:0;
const fromStop=n=>n/stepSize*line.duration;
const clock=t=>clockOf(line,t);
const fmt=(x,n=2)=>x.toLocaleString("en-US",{minimumFractionDigits:n,maximumFractionDigits:n});
const info=()=>({
  ready:!!scene,mode:3,source:line?.id,position:index,time,playing,locked,
  count:line?.n,renderer:scan.dataset.render,view:{...scan.view},
  first:line?fromStop(range.start):0,last:line?fromStop(range.end):0
});
const panel=devices(()=>{
  pause();job?.abort();job=null;
  scan.setScene(null);survey=line=scene=plots=original=null;
  $("workspace").disabled=false;
  $("recording").hidden=true;
  $("progress").hidden=true;
  file.close();
});
window.__bloodmagic={snapshot:()=>panel.active()?panel.snapshot():info(),
  seek(seconds){
    if(panel.active()){
      const {first,last}=panel.snapshot(),value=first+seconds*1000;
      if(!Number.isFinite(value)||value<first||value>last)return {ok:false};
      panel.seek(value);return {ok:true};
    }
    if(!line||!Number.isFinite(seconds)||seconds<0||seconds>line.duration)return {ok:false};
    pause();locked=false;paint(nearest(line.time,seconds));return {ok:true};
  },
  selectReturn(n){
    if(!line||!Number.isInteger(n)||n<0||n>=line.n)return {ok:false};
    select(n);return {ok:true};
  }
};

function limits(){
  const first=lower(line.time,fromStop(range.start)),last=range.end===stepSize?line.n:lower(line.time,fromStop(range.end)+1e-9);
  return {first,last};
}
function totals(){
  const {first,last}=limits();
  const rows=last-first;
  set("summary",count(rows)+" of "+count(line.n)+" returns    /    "+((range.end-range.start)*line.duration/stepSize).toFixed(3)+" s");
  $("save").disabled=rows===0;
  $("reset").disabled=range.start===0&&range.end===stepSize;
}
function paint(n,position=line.time[n]){
  index=n;time=position;
  const j=n*8,k=scene.ids[n]*4,p=survey.cloud.points,flags=p[k+3]>>>0;
  scan.toggleAttribute("locked",locked);scan.seek(time,playing?-1:n);
  set("time",clock(time));set("ordinal","#"+count(n+1));
  set("height",fmt(p[k+2]));set("east",fmt(p[k]));set("north",fmt(p[k+1]));
  set("intensity",count(flags&65535));set("angle",scene.data[j+6].toFixed(2)+"°");set("class",flags>>>16&255);
  set("elapsed",Math.min(.3,line.time[n]).toFixed(2)+" S");
  set("kind",locked?"Selected return":"Laser return");
  const x=frac(time)*100;
  $("playhead").style.left=x+"%";
  canvas.setAttribute("aria-valuenow",n+1);canvas.setAttribute("aria-valuetext",clock(time)+" "+line.axis);
  plots.update(n);
}
function pause(){
  playing=false;prev=0;cancelAnimationFrame(ticket);
  $("play").setAttribute("aria-label","Play");$("play").title="Play (Space)";
  $("playIcon").setAttribute("d","M6 4l14 8-14 8z");
}
function tick(now){
  if(!playing)return;
  const start=fromStop(range.start),end=fromStop(range.end);
  const t=time+(prev?(now-prev)*.001*Number($("speed").value):0);
  prev=now;
  const {first,last}=limits();
  if(first>=last){pause();return;}
  let v=t;
  if(t>=end){
    if(repeat&&end>start)v=start+(t-start)%(end-start);
    else {pause();paint(last-1);return;}
  }
  const j=clamp(lower(line.time,v+1e-9)-1,first,last-1);
  paint(j,Math.max(v,line.time[first]));
  ticket=requestAnimationFrame(tick);
}
function toggle(){
  if(!line||!line.duration)return;
  if(playing){pause();paint(index);return;}
  const {first,last}=limits();
  if(first>=last)return;
  if(index<first||index>=last-1)time=line.time[first];
  $("playIcon").setAttribute("d","M5 5h5v14H5zm9 0h5v14h-5z");
  $("play").setAttribute("aria-label","Pause");$("play").title="Pause (Space)";
  playing=true;prev=0;locked=false;ticket=requestAnimationFrame(tick);
}
function select(n){
  if(!line)return;
  pause();locked=true;paint(clamp(n,0,line.n-1));
}
function marks(){
  if(!scene||!scan.clientWidth)return;
  const {k}=project(scan.view,scan.clientWidth,scan.clientHeight,scene.span);
  const dx=100/k,p=10**Math.floor(Math.log10(dx));
  const distance=p*[1,2,5,10].find(q=>q*p>=dx*.65);
  $("bar").style.width=(k*distance)+"px";
  set("scale",Number(distance.toPrecision(4))+(survey.archive?" m":" units"));
  compass(scan.view);
}
function resize(){
  if(!scene||!scan.clientWidth)return;
  plots.resize();plots.update(index);marks();
}
function camera(id){
  let tilt=.61,yaw=.82,zoom=1.035,dy=-.021;
  if(id==="plan"){yaw=0;tilt=Math.PI/2;zoom=.91;}
  if(id==="side"){tilt=.04;yaw=0;zoom=1.18;}
  scan.view={yaw,tilt,zoom,dy,dx:0};scan.redraw();
  if(id==="orbit")scan.home={...scan.view};
  for(const button of ["orbit","plan","side"])$(button).setAttribute("aria-pressed",id===button);
  marks();
}
function openLine(id,seekAt){
  if(!survey)return;
  pause();
  line=survey.lines.find(l=>l.id===id)??survey.lines.reduce((a,b)=>a.n>b.n?a:b);
  const {cloud,archive}=survey;
  $("strip").value=String(line.id);
  scene=sceneOf(survey,line);
  scan.setScene(scene);
  camera("orbit");
  plots=charts(scene,select);
  set("title",survey.name);
  set("origin",archive?"USGS 3DEP   /   05 AUG 2018":"Local file   /   LAS "+cloud.format);
  set("extent",(archive?"Crater rim   /   ":"")+count(scene.n)+" returns"+(cloud.stride===1?"":"   /   1 in "+cloud.stride));
  set("basis",line.axis);
  set("crs",cloud.epsg?"EPSG "+cloud.epsg:"Source grid");
  set("units",archive?"m  NAVD88":cloud.vertical?"Z · EPSG "+cloud.vertical:"Z · source units");
  canvas.setAttribute("aria-valuemin","1");canvas.setAttribute("aria-valuemax",line.n);
  range.configure({min:0,max:stepSize,step:1,page:25000,format:value=>clock(fromStop(value)),labels:["Start of selection","End of selection"]});
  $("play").disabled=$("loop").disabled=$("speed").disabled=!line.duration;
  range.toggleAttribute("inert",!line.duration);
  locked=false;
  plots.resize();totals();
  paint(nearest(line.time,Number.isFinite(seekAt)?seekAt:.47*line.duration));
  $("progress").hidden=true;
  document.body.dataset.ready="1";
}
async function install(input,bench=false){
  pause();panel.pause();job?.abort();
  const controller=job=new AbortController();
  $("problem").hidden=true;$("progress").hidden=false;
  const recorded=bench||/\.(?:ndjson|jsonl)(?:\.gz)?$/i.test(input?.name||"");
  set("progress",recorded?"Reading devices…":"Reading survey…");
  try{
    const [candidate]=await Promise.all([
      recorded?panel.read(input,controller.signal):
        timedSurvey(input,controller.signal,(p,note)=>set("progress",note||"Reading returns · "+Math.round(100*p)+"%")),
      StudioUI.loadFonts(),loadControls()
    ]);
    if(job!==controller)return;
    if(!await panel.askDiscard()){job=null;$("progress").hidden=true;return}
    if(job!==controller)return;
    job=null;
    if(recorded){
      panel.display(candidate);
      const at=Number(params.get("at"));
      if(bench&&params.has("at")&&Number.isFinite(at))panel.seek(candidate.first+at*1000);
      return;
    }
    panel.release();$("recording").hidden=false;
    survey=candidate;original=input;
    $("workspace").disabled=false;
    $("strip").replaceChildren(...survey.lines.map(l=>new Option("Strip "+l.id,l.id)));
    openLine(input?null:Number(params.get("pass")),input?NaN:parseFloat(params.get("at")));
    file.close();
  }catch(e){if(job===controller)failure(e)}
}
function failure(error){
  if(error.name==="AbortError")return;
  set("problem",error.message);$("problem").hidden=false;
  $("progress").hidden=!!scene;
  if(!scene)set("progress","Choose a recording with Open");
  job=null;if(!file.open)file.showModal();
}

for(const id of ["orbit","plan","side"])$(id).onclick=()=>camera(id);
$("context").onclick=()=>{
  scan.context=!scan.context;$("context").setAttribute("aria-pressed",scan.context);scan.redraw();
};
$("colour").onchange=e=>{scan.mode=e.target.selectedIndex;scan.redraw()};
scan.addEventListener("pick",e=>select(e.detail.index));
scan.addEventListener("viewchange",marks);
$("play").onclick=toggle;
$("strip").onchange=e=>openLine(+e.target.value);
$("prev").onclick=()=>select(index-1);$("next").onclick=()=>select(index+1);
$("loop").onclick=()=>{$("loop").setAttribute("aria-pressed",repeat=!repeat)};
$("reset").onclick=()=>{range.setRange(0,stepSize);totals()};
range.addEventListener("rangeinput",e=>{
  pause();const {first,last}=limits();
  if(last>first)select(e.detail.side==="start"?first:last-1);
  totals();
});
function scrub(e){
  if(!line||e.shiftKey)return;
  const rect=canvas.getBoundingClientRect();
  select(nearest(line.time,clamp((e.clientX-rect.left)/rect.width,0,1)*line.duration));
}
canvas.onpointerdown=e=>{if(e.button===0){canvas.setPointerCapture(e.pointerId);scrub(e)}};
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))scrub(e)};
canvas.onkeydown=e=>{
  if(!line)return;
  const keys={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:line.n-1,
    PageUp:nearest(line.time,time+line.duration/20),PageDown:nearest(line.time,time-line.duration/20)};
  if(Object.hasOwn(keys,e.key)){select(keys[e.key]);e.preventDefault()}
};
addEventListener("keydown",e=>{
  if(e.code==="Space"&&!e.repeat&&!document.querySelector("dialog[open]")&&
    !e.target.closest("button,input,a,select,bm-signal-window")){e.preventDefault();if(panel.active())panel.toggle();else toggle()}
});
$("open").onclick=()=>{pause();panel.pause();$("problem").hidden=true;file.showModal()};
$("example").onclick=()=>install();
$("tryBench").onclick=$("sample").onclick=()=>{$("connectDialog").close();install(null,true)};
$("sourceFile").onchange=e=>{
  const input=e.target.files[0];e.target.value="";
  if(input)install(input);
};
file.addEventListener("close",()=>{
  if(job){job.abort();job=null;$("progress").hidden=!!scene;}
});
$("workspace").onclick=()=>{
  if(panel.active()){panel.project();return}
  if(!line)return;
  pause();
  const camera={...scan.view,strip:line.id,time,mode:scan.mode};
  if(survey.archive){
    window.open(exampleURL("rim",camera),"_blank","noopener");
    return;
  }
  if(!confirm("Open this entire survey and the selected time in a local workspace tab? The file stays in memory until you choose to save a copy."))return;
  const error=msg=>set("hint",msg);
  try{sendProject(original,camera,error)}
  catch(e){error(e.message)}
};
$("save").onclick=()=>{
  if(panel.active()){panel.exportTake();return}
  pause();const {first,last}=limits();
  set("exportSummary","Strip "+line.id+" · "+count(last-first)+" sampled returns. CSV retains the original "+(survey.cloud.pulses.adjusted?"adjusted GPS times":"GPS week seconds")+".");
  $("saveDialog").showModal();
};
function download(blob,ext){
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);
  a.download="strip-"+line.id+"-"+(index+1)+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$("csv").onclick=()=>{
  const {first,last}=limits(),{points,pulses,epsg,vertical}=survey.cloud;
  const chunks=["source,scanner,"+(pulses.adjusted?"adjusted_gps_s":"gps_week_s")+",x,y,z,epsg,vertical_epsg,angle_deg,intensity,class,return,returns\r\n"];
  for(let i=first;i<last;){
    let part="";
    for(const end=Math.min(last,i+4096);i<end;i++){
      const n=scene.ids[i],j=n*4,f=points[j+3]>>>0;
      part+=[line.id,pulses.channels[n],pulses.gps[n],points[j],points[j+1],points[j+2],epsg||"",vertical||"",
        +pulses.angles[n].toFixed(3),f&65535,f>>>16&255,f>>>24&15,f>>>28].join(",")+"\r\n";
    }
    chunks.push(part);
  }
  download(new Blob(chunks,{type:"text/csv"}),"csv");$("saveDialog").close();
};
$("still").onclick=()=>{
  const c=scan.toCanvas(),g=c.getContext("2d");
  const size=Math.max(12,Math.round(c.width*.014));
  g.font="600 "+size+"px 'IBM Plex Sans Condensed'";
  g.fillStyle="#eaf6ff";g.fillText(survey.name.toUpperCase(),size,size*2,c.width-size*2);
  g.fillStyle="#ffa45f";g.font=Math.round(size*.72)+"px 'JetBrains Mono'";
  g.fillText("STRIP "+line.id+"   /   "+clock(line.time[index])+" "+line.axis+"   /   #"+(index+1),size,c.height-size);
  c.toBlob(blob=>download(blob,"png"));$("saveDialog").close();
};
new ResizeObserver(resize).observe($("recording"));
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
window.addEventListener("studio-motion",()=>{if(StudioUI.reduced)pause()});
if(params.get("software")==="1"){for(const view of [scan,$("history")]){view.setAttribute("software","");view.prepare()}}
install(null,params.get("view")==="bench");
