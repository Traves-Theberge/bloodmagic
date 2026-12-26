import "./route-trace.js";

const $=id=>document.getElementById(id);
let traces=[...document.querySelectorAll("bm-route-trace")];
const outputs=document.querySelectorAll(".status output");
let syncing=false,current,version=0;

// Each panel owns its selection. Only the shared clock crosses the boundary.
// A seek emits its own tracechange, so guard against reflecting it back.
function follow(peer,time){
  syncing=true;
  try{
    peer.seek(time);
    const state=peer.snapshot();
    if(state&&state.distance==null)peer.select(state.line);
  }finally{syncing=false}
}
function render(index,state){
  outputs[index].textContent=state.distance==null?"Outside this run":state.distance.toFixed(1)+" m";
}
function connect(trace,index){
  const peer=traces[1-index];
  trace.addEventListener("tracechange",event=>{
    render(index,event.detail);
    if(!syncing&&$("link").checked)follow(peer,event.detail.time);
  });
  trace.addEventListener("pointerdown",()=>{if($("link").checked)peer.pause()});
}
$("link").onchange=()=>{
  const cursor=traces[0].snapshot();
  if(cursor&&$("link").checked)follow(traces[1],cursor.time);
};

// Open the bundled sample or a private version 1 network. An invalid file
// leaves both currently mounted route strips available.
async function open(file){
  const turn=++version;
  $("problem").hidden=true;
  const next=traces.map(trace=>trace.cloneNode(false));
  try{
    if(file?.size>8*1024*1024)throw Error("Choose a file up to 8 MiB.");
    const url=new URL("../../web_interchange_studio/data/parcel.json",import.meta.url);
    const data=file?JSON.parse(await file.text()):await (await fetch(url)).json();
    if(turn!==version)return;
    const loaded=await Promise.all(next.map((trace,i)=>trace.load(data,{
      line:data?.lines?.[i]?.id,time:file?undefined:50450,rate:5
    })));
    if(turn!==version||!loaded.every(Boolean))return;
    traces.forEach((trace,i)=>{trace.close();trace.replaceWith(next[i])});
    traces=next;
    traces.forEach(connect);
    current=file;
    $("network").textContent=data.name;
    traces.forEach((trace,i)=>render(i,trace.snapshot()));
  }catch(error){
    if(turn!==version)return;
    $("problem").hidden=false;
    $("problem").textContent=error instanceof SyntaxError?"Invalid JSON. Check your file.":error.message;
  }finally{
    if(traces!==next)for(const trace of next)trace.close();
  }
}
$("reset").onclick=()=>open(current);
$("open").onclick=()=>$("file").click();
$("file").onchange=()=>{
  const file=$("file").files[0];
  if(file)open(file);
  $("file").value="";
};
open();
