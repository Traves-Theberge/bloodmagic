import {$,el,text} from "../components/project/dom.js";
import {runLink} from "./run-link.js";
import {clock} from "../components/trace/network.js";
import {routeSheet} from "../components/trace/sheet.js";
import {stopCSV,routeImage} from "../components/trace/export.js";

function link(label,to){
  const a=el("a","",label);
  a.href=to;a.target="_blank";a.rel="noopener noreferrer";
  return a;
}
function save(name,data,type){
  const file=data instanceof Blob?data:new Blob([data],{type});
  const a=link(name,URL.createObjectURL(file));
  a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function action(id,label,fn,primary=false){
  const b=el("button",primary?"primary":"",label);
  b.type="button";b.id=id;b.onclick=fn;
  return b;
}
function group(...children){
  const n=el("div","actions");n.append(...children);return n;
}

export function filePanels({open,read,stop,seek,example,parcel}){
  const dialog=$("dialog"),body=$("contents"),problem=$("problem");
  let generation=0,url=null;
  function clear(){
    if(url)URL.revokeObjectURL(url);
    url=null;generation++;
  }
  function modal(title,kind){
    stop();clear();
    body.replaceChildren();problem.hidden=true;
    text("dialogTitle",title);dialog.className=kind;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  dialog.onclose=clear;
  $("dismiss").onclick=()=>dialog.close();
  function error(e){
    problem.hidden=false;
    problem.textContent=e instanceof SyntaxError?"Invalid JSON. Check the file and try again.":e.message;
  }
  function showOpen(){
    modal("Open routes","import");
    const file=el("input");
    file.id="file";file.type="file";file.accept=".json,application/json";
    file.setAttribute("aria-label","Local route schedule");
    const choose=input=>{
      try{open(input);dialog.close()}catch(e){error(e)}
    };
    async function load(f){
      if(!f)return;
      const id=++generation;
      try{
        if(f.size>8*1024*1024)throw Error("Choose a JSON file up to 8 MiB.");
        const input=JSON.parse(await f.text());
        if(id===generation&&dialog.open)choose(input);
      }catch(e){if(id===generation)error(e)}
      file.value="";
    }
    file.onchange=()=>load(file.files[0]);
    const caption=el("p","","Choose a route JSON file in WGS 84 or local metres. It stays in this browser tab.");
    const guide=link("File format and limits ↗","../guides/?read=interchange");
    const starter=el("a","","Download starter JSON");
    starter.href="./data/parcel.json";starter.download="parcel.json";
    body.append(caption,file,group(starter,guide),el("h3","","Examples"),
      group(action("midtown","Midtown Manhattan",()=>choose(example)),
        action("parcel","Parcel exchange",()=>choose(parcel))),
      el("p","hint","The city uses a weekday schedule. Parcel exchange is an illustrative conveyor model with dwell times and a return run."));
  }
  function showExport(){
    modal("Export","export");
    const {net,raw,state,kernel,blocks,software,north}=read();
    const {run,time}=state;
    const name="route-"+(run.line.id.replace(/[^A-Za-z0-9_-]+/g,"-")||"trace")+"-"+clock(time).replaceAll(":","");
    const summary=el("p","",net.name+"  /  Route "+run.line.id+"  /  "+clock(time));
    if((raw===example||raw===parcel)&&/^https?:$/.test(location.protocol)){
      const href=runLink(location.href,raw===parcel?"parcel":"midtown",{line:run.line.id,run:run.id,time},state.mode);
      const a=link("Link to this run ↗",href);
      a.id="runLink";a.title="Open or copy the link for this example, view and scheduled second.";
      summary.className="export-run";summary.append(a);
    }
    const buttons=group(
      action("png","View PNG",async e=>{
        const button=e.currentTarget,id=generation;
        button.disabled=true;button.textContent="Rendering…";
        try{
          const blob=await routeImage(net,{...state},kernel,{blocks,software});
          if(id===generation)save(name+".png",blob);
        }catch(err){if(id===generation)error(err)}
        finally{button.textContent="View PNG";button.disabled=false}
      }),action("csv","Run CSV",()=>save(name+".csv",stopCSV(run),"text/csv;charset=utf-8")),
      action("json","Network JSON",()=>save("network.json",JSON.stringify(raw),"application/json"))
    );
    body.append(summary,buttons,el("p","hint","The 3600 × 2400 PNG uses this camera. CSV lists each call in travel order. JSON includes the entire route network without city buildings."));
    try{
      const sheet=routeSheet(net,run,time,{buildings:blocks?.blocks,north});
      const file=new Blob([sheet],{type:"image/svg+xml"});
      const preview=el("img");
      preview.alt="Print sheet for route "+run.line.id;
      preview.src=url=URL.createObjectURL(file);
      buttons.prepend(action("svg","Print sheet SVG",()=>save(name+".svg",file),true));
      body.insertBefore(preview,buttons);
    }catch(e){error(e)}
  }
  function showStops(){
    modal("Run stops","stops");
    const {net,state}=read(),{run}=state;
    const next=net.positions[run.index*3+2];
    const title=el("p","destination","Route "+run.line.id+"   →   "+run.calls.at(-1).stop.name);
    const list=el("div","call-list");
    const labels=el("div","call-labels");
    for(const label of ["Stop","Arrival","Departure","Wait"])labels.append(el("span","",label));
    list.append(labels);
    for(const [i,{stop,arrival,departure}] of run.calls.entries()){
      const button=el("button","call");
      button.type="button";button.dataset.call=String(i);
      const active=i===next,wait=departure-arrival;
      if(active)button.setAttribute("aria-current","step");
      const number=el("span","seq",String(i+1).padStart(2,"0"));
      const name=el("span","where",stop.name);
      const id=el("span","place");id.append(number,name);
      button.append(id,el("span","",clock(arrival)),el("span","",clock(departure)),el("span","",wait?wait+" s":"—"));
      button.setAttribute("aria-label",stop.name+". Arrive "+clock(arrival)+". Depart "+clock(departure)+". Go to arrival.");
      button.onclick=()=>{dialog.close();seek(arrival)};
      list.append(button);
    }
    body.append(title,el("p","hint","Select a stop to jump to its scheduled arrival."),list);
    if(run.calls.length>10&&next>0)list.querySelector('[aria-current]')?.scrollIntoView({block:"center"});
  }
  function showInfo(){
    modal("Interchange","about");
    const {net,blocks,raw}=read();
    body.append(el("p","",net.name+" · "+net.lines.length+" routes · "+net.runs.length+" runs"),
      el("p","","Select a route or train. Pick a stop for its scheduled arrival. Drag a train or the time chart to seek. Select a trace in the chart to follow another run. In Time, each trace follows the route from top to bottom as its clock advances. Pick or drag a trace to inspect the run."),
      el("p","","Drag to orbit. Shift-drag to pan. Scroll or pinch to zoom. With the map focused, use the arrows, Shift, +, − or 0. Space toggles playback. Tab to the chart to step by a second."),
      el("h3","","Data"),el("p","",net.source));
    if(blocks&&!blocks.local){
      body.append(el("p","","Static weekday extract · "+raw.edition+". The positions between scheduled calls are estimates. Service may differ. Use official sources for travel."),
        el("p","","Building outlines and roof heights come from NYC Open Data. The ground is flat. Windows are illustrative. Separate uses schematic spacing. Actual track depths are unknown."),
        group(link("MTA schedule ↗","https://www.mta.info/developers"),
          link("Feed terms ↗","https://www.mta.info/developers/terms-and-conditions"),
          link("NYC footprints ↗","https://data.cityofnewyork.us/City-Government/Building-Footprints/5zhs-2jue/about_data")));
    }else{
      body.append(el("p","","Distances follow the "+(net.geographic?"WGS 84 route":"local metre grid")+". Positions are interpolated between scheduled calls. Vertical spacing is schematic."));
    }
    body.append(group(link("Field guide ↗","../guides/?read=interchange")));
  }
  $("stops").onclick=showStops;
  $("info").onclick=showInfo;$("open").onclick=showOpen;$("export").onclick=showExport;
}
