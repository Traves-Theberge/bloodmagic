import "../components/project/layer-tree.js";
import {$,button,el,text,options,press} from "../components/project/dom.js";
import {byId,className,copy,recall,missingSource} from "../components/project/model.js";
import {neighbor} from "../components/project/tree.js";
import {timeSpan,hasLayer} from "./sources.js";
import {moment,sourceLabel} from "./painter.js";

const number=n=>n.toLocaleString("en-US");
const two=i=>String(i).padStart(2,"0");
const deg=n=>Math.round(n*180/Math.PI);
export const unit=(value,n=2)=>Number(value.toFixed(n)).toLocaleString("en-US",{maximumFractionDigits:n,minimumFractionDigits:n});
function stats(parent,rows){
  for(const [key,value] of rows){
    const line=el("dl","stat");
    const cell=el("dd","",value);cell.title=value;
    line.append(el("dt","",key),cell);
    parent.append(line);
  }
}
const sourceNames={campus:"Fictional",rim:"USGS",bench:"Sample",bedretto:"ETH",trails:"USFS"};
export const status=(message,warn=false)=>{
  text("status",message);$("status").title=message;$("status").classList.toggle("warn",warn);
};
function datasets(app){
  const {project,files}=app,parent=$("datasetList");
  text("dataCount",two(project.datasets.length));
  options("switchDataset",project.datasets.map(d=>[d.id,d.name]),project.focus);
  const top=parent.scrollTop;
  parent.replaceChildren();
  for(const d of project.datasets){
    const missing=!!missingSource(d,files),own=files.has(d.id)&&!missing;
    const b=button(className[d.kind]+" · "+d.name,d.kind,d.name,()=>app.focus(d.id));
    b.className="dataItem";b.dataset.dataset=d.id;b.classList.toggle("missing",missing);
    b.setAttribute("aria-current",String(project.focus===d.id));
    b.append(el("small","",own?"Local":missing?"Relink":sourceNames[d.ref.builtin]));
    parent.append(b);
  }
  parent.scrollTop=top;
  const current=parent.querySelector('[aria-current=true]');
  if(current){
    const a=current.getBoundingClientRect(),b=parent.getBoundingClientRect();
    if(a.top<b.top)parent.scrollTop-=b.top-a.top;
    else if(a.bottom>b.bottom)parent.scrollTop+=a.bottom-b.bottom;
  }
}
export function layerTools(app,plan=app.plan){
  const i=plan.findIndex(r=>r.id===app.layer),r=plan[i];
  if(!r)return;
  text("selectedName",r.name);
  $("opacity").value=r.opacity;
  text("weight",r.opacity+"%");
  $("raise").disabled=neighbor(plan,i,-1)===-1;
  $("lower").disabled=neighbor(plan,i,1)===-1;
  $("opacity").disabled=!!app.source&&!hasLayer(app.source,r.role);
}
export function layers(app){
  const plan=app.plan;
  text("layerCount",two(plan.filter(r=>r.role!=="folder").length));
  const unavailable=app.source?plan.filter(r=>!hasLayer(app.source,r.role)).map(r=>r.id):[];
  $("rows").setLayers(app.kernel,app.data.layers,{selected:app.layer,folded:app.folded,unavailable});
  layerTools(app,plan);
}

function info(app){
  const {data:d,source:s}=app;
  const panel=$("stats"),fields=["mode","strip","topic","position","route","angle","thickness"];
  panel.replaceChildren();
  for(const id of fields)$(id+"Wrap").hidden=true;
  if(!s){
    stats(panel,[["Source","External reference"],["Bytes",number(d.ref.bytes)],["Data",className[d.kind]]]);return;
  }
  const config=(id,rows,value)=>{
    if(!rows.length)return;
    $(id+"Wrap").hidden=false;
    options(id,rows,value);
  };
  if(d.kind==="site"){
    const fixtures=s.parts.flatMap(p=>p.devices),doors=fixtures.filter(f=>f.type.group==="opening").length;
    const rows=[["Storeys",s.parts.length],["Wire edges",number(s.parts.reduce((n,p)=>n+p.edges,0))],
      ["Doors",number(doors)],["Devices",number(fixtures.length-doors)]];
    if(s.grid)rows.push(["Laser returns",number(s.grid.cloud.ids.length)],["Project zero","2,242 m NAVD88"]);
    else rows.push(["Reference",s.doc.site?"Site control":"Local metres"]);
    stats(panel,rows);
  }else if(d.kind==="route"){
    const l=s.lines[d.pose.route];
    stats(panel,[["Sections",number(s.lines.length)],["Vertices",number(s.vertices)],
      ["Length",unit(l.length/1000,3)+" km"],["Height",l.seen?s.datum:"Unavailable"],
      ["Range",l.seen?unit(l.min,0)+" – "+unit(l.max,0)+" m":"Plan only"]]);
    config("route",s.lines.map((r,i)=>[i,r.name]),d.pose.route);
  }else if(d.kind==="cloud"){
    const {cloud}=s;
    stats(panel,[["Source",number(cloud.total)],["Displayed",number(cloud.count)],
      ["Grid",cloud.epsg?"EPSG "+cloud.epsg:"Local XYZ"],["XYZ units",d.units&&d.units!=="units"?d.units:"Undeclared"],["Z range",unit(s.lo[2])+" – "+unit(s.hi[2])]]);
    const choices=[[0,"Elevation"]];
    if(cloud.hasIntensity)choices.push([1,"Intensity"]);
    if(cloud.colors)choices.push([2,d.ref.builtin==="bedretto"?"RGB · uniform":"RGB"]);
    config("mode",choices,d.pose.mode);
    const angles=new Set([...Array.from({length:13},(_,i)=>i*15),d.pose.angle]);
    config("angle",[...angles].sort((a,b)=>a-b).map(n=>[n,n+"°"]),d.pose.angle);
    const widths=new Set([.002,.005,.01,.02,.03,.05,.1,.25,1,d.pose.thickness]);
    config("thickness",[...widths].sort((a,b)=>a-b).map(n=>[n,unit(n*100,2)+"%"]),d.pose.thickness);
  }else if(d.kind==="survey"){
    stats(panel,[["Returns",number(s.cloud.count)],["Point sources",s.lines.length],
      ["Grid",s.cloud.epsg?"EPSG "+s.cloud.epsg:"Source units"],["Coordinates",s.archive?"NAVD88 · m":"Source XYZ"]]);
    config("strip",s.lines.map(row=>[row.id,row.id+" · "+number(row.n)]),d.pose.strip);
    config("mode",[[0,"Elevation"],[1,"Intensity"],[2,"Scan angle"]],d.pose.mode);
  }else{
    stats(panel,[["Observations",number(s.observations)],["Sweeps",number(s.scans.length)],["Stills",s.frames.length],
      ["Duration",unit(s.duration/1000,3)+" s"],["Rejected rows",number(s.rejected)]]);
    if(s.scans.length)config("mode",[[0,"Time"],[1,"Range"],[2,"Bearing"]],d.pose.mode);
    config("topic",[...s.channels.keys()].map((v,i)=>[i,v]),d.pose.channel);
    config("position",[...s.positions.keys()].map((v,i)=>[i,v]),d.pose.station);
  }
}

export function selection(app){
  const {data:d,selected,point}=app;
  const notes=$("notes"),sel=$("selection"),coords=$("coordinates"),top=notes.scrollTop;
  notes.replaceChildren();sel.replaceChildren();coords.replaceChildren();
  text("noteCount",two(d.notes.length));
  if(!d.notes.length)notes.append(el("p","empty","Choose Annotate, then select a point to pin a note."));
  for(const n of d.notes){
    const b=button(n.title,null,n.title,()=>app.selectNote(n.id));
    b.className="noteRow";b.dataset.note=n.id;
    b.setAttribute("aria-current",String(selected===n.id));
    b.prepend(el("i","num",two(n.id)));
    b.append(el("small","",d.kind==="route"?unit(n.distance/1000,2)+" km":d.kind==="cloud"?"XYZ":
      d.kind!=="site"?unit(n.time)+"s":n.level<0?"XYZ":"L"+two(n.level+1)));
    notes.append(b);
  }
  notes.scrollTop=top;
  const n=byId(d.notes,selected)||point;
  $("editNote").hidden=!selected;
  $("pinHere").hidden=!point||!!selected||!app.source;
  text("anchorTitle",selected?"Annotation":"Selection");
  if(!n){
    sel.append(el("p","","Select a point in the scene to inspect its coordinates."));
    return;
  }
  sel.append(el("b","",n.title||n.tag||(d.kind==="log"?n.clock?"Recording time":"Recorded point":d.kind==="route"?"Route point":d.kind!=="site"?"Laser return":"Site point")));
  if(n.detail)sel.append(el("p","",n.detail));
  const xyz=n.at;
  if(d.kind==="site"){
    const l=d.layers.find(r=>r.role==="floor"&&r.level===n.level);
    stats(coords,[["Plane",l?l.name:"Project zero"],["X",unit(xyz[0])+" m"],["Y",unit(xyz[1])+" m"],["Z",unit(xyz[2])+" m"]]);
  }else if(d.kind==="survey"){
    stats(coords,[["Strip",n.strip],["X",unit(xyz[0])],["Y",unit(xyz[1])],["Z",unit(xyz[2])],["Time",unit(n.time,4)+" s"]]);
  }else if(d.kind==="route"){
    stats(coords,[["Section",app.source?.lines[n.route]?.name||String(n.route+1)],
      ["Distance",unit(n.distance,1)+" m"],["Longitude",unit(xyz[0],6)+"°"],["Latitude",unit(xyz[1],6)+"°"],
      ["Height",xyz[2]===null?"Unavailable":unit(xyz[2])+" m"],["Reference",n.datum]]);
  }else if(d.kind==="cloud"){
    stats(coords,[["X",unit(xyz[0],3)],["Y",unit(xyz[1],3)],["Z",unit(xyz[2],3)],["Cut",unit(n.angle,1)+"°"]]);
  }else{
    const rows=n.clock?[]:[["Sensor X",unit(xyz[0],3)+" m"],["Sensor Y",unit(xyz[1],3)+" m"]];
    rows.push(["Elapsed",unit(n.time,3)+" s"]);
    stats(coords,rows);
  }
}

export function markView(app){
  const {data}=app;
  const state=JSON.stringify([data.pose,data.layers]);
  let found=false;
  for(const node of $("bookmarks").children){
    if(!node.dataset.view)continue;
    const mark=byId(data.bookmarks,+node.dataset.view);
    const current=!found&&!!mark&&state===JSON.stringify([mark.pose,mark.layers]);
    node.classList.toggle("current",current);
    node.firstChild.setAttribute("aria-current",String(current));
    if(current)found=true;
  }
}

function bookmarks(app){
  const {data,source}=app,parent=$("bookmarks"),left=parent.scrollLeft;
  app.thumbs?.disconnect();
  app.thumbs=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting||!target.isConnected||!source||source!==app.source)continue;
      app.thumbs.unobserve(target);
      const mark=byId(data.bookmarks,+target.dataset.view);
      if(mark){
        const sample=copy(data);recall(sample,mark);
        app.painter.draw(target.querySelector("canvas"),550,226,sample,{labels:false,legend:false,dpr:.8});
      }
    }
  },{root:parent,rootMargin:"0px 80px"});
  parent.replaceChildren();
  text("viewCount",two(data.bookmarks.length));
  if(!data.bookmarks.length)parent.append(el("p","empty","Save this view and layer stack for review."));
  for(const b of data.bookmarks){
    const box=el("div","view"),preview=el("canvas");
    preview.setAttribute("aria-hidden","true");
    box.dataset.view=b.id;
    const focus=button("Recall "+b.name,null,b.name,()=>app.recall(b.id));
    focus.className="recall";focus.prepend(preview);focus.disabled=!source;
    const edit=button("Manage "+b.name,"more",null,()=>app.dialogs.bookmark(b.id));
    edit.className="more";
    box.append(focus,edit);parent.append(box);
    if(source)app.thumbs.observe(box);
  }
  parent.scrollLeft=left;
  markView(app);
}
export function cursor(app){
  const d=app.data,s=app.source,site=d.kind==="site",p=d.pose;
  if(!s)return;
  const el=$("cursor");
  const route=d.kind==="route",cloud=d.kind==="cloud";
  const total=site?30:route?s.lines[p.route].length:cloud?1:timeSpan(s,p);
  el.disabled=!total;
  el.max=total||1;el.step=site?".05":"any";
  el.value=site?p.gap:route?p.distance:cloud?p.cut:p.time;
  text("reading",site?unit(p.gap,1)+" m":moment(d,s).split("   /   ").at(-1));
  el.setAttribute("aria-valuetext",$("reading").textContent);
  text("cursorName",site?"Floor spread":route?"Distance":cloud?"Section":"Time");
  $("play").hidden=site||cloud;$("play").disabled=!total;
  $("resetValue").hidden=!site&&!cloud;
  $("bar").hidden=false;
}
export function camera(app){
  const {pose:p}=app.data;
  $("orientation").querySelector('[value="section"]').hidden=app.data.kind!=="cloud";
  $("orientation").value=p.face?"section":p.yaw===0&&p.tilt===Math.PI/2?"top":p.yaw===0&&p.tilt===.04?"front":
    Math.abs(p.yaw-app.home.yaw)<.00001&&p.tilt===app.home.tilt?"iso":"custom";
  const yaw=p.face?-p.angle*Math.PI/180:p.yaw;
  const angle=((deg(yaw)%360)+360)%360;
  $("axes").querySelector("svg").style.transform="rotate("+(-yaw)+"rad)";
  text("bearing",String(angle).padStart(3,"0")+"°");
  $("in").disabled=p.zoom>=80;
  $("out").disabled=p.zoom<=.08;
}
export function title(app){
  const {project,history,entry}=app;
  const dirty=history.dirty(project);
  text("title",project.title);
  $("title").title=project.title;
  text("saveState",dirty?"Unsaved":entry?"Saved here":"In memory");
  $("saveState").classList.toggle("dirty",dirty);
  $("undo").disabled=!history.past.length;
  $("redo").disabled=!history.future.length;
  document.title=(dirty?"• ":"")+project.title+" · Project workspace";
}
function link(app){
  const a=$("sourceLink"),{data:d,source:s}=app;
  let href,caption;
  if(d.kind==="site"){
    href="../web_blueprint_studio/";caption="Blueprint Studio";
  }else if(d.kind==="route"||d.kind==="cloud"){
    href="../web_map_studio/?mode="+(d.kind==="cloud"?5:8);
    caption=d.kind==="cloud"?"Atlas LiDAR":"Atlas Region";
  }else{
    href="../web_signals_studio/recorder/";
    if(s?.archive)href+="?pass="+d.pose.strip+"&at="+d.pose.time;
    if(d.ref.builtin==="bench")href+="?view=bench&at="+d.pose.time;
    caption="Field Recorder";
  }
  a.href=href;a.textContent=caption+" ↗";
}
export function panels(app,refresh=true){
  const {data:d,source:s}=app;
  title(app);datasets(app);layers(app);info(app);selection(app);link(app);
  if(refresh)bookmarks(app);else markView(app);
  text("name",d.name);
  text("credit",s?sourceLabel(d,s):"External reference");
  $("missing").hidden=!!s;
  $("scene").hidden=!s;
  $("bar").hidden=!s;
  document.querySelector(".center").classList.toggle("offline",!s);
  document.querySelector(".viewportControls").inert=!s;
  $("capture").disabled=$("addNote").disabled=!s;
  $("axes").hidden=!s||(d.kind==="log"&&!s.scans.length);
  if(!s){
    const target=missingSource(d,app.files)||d;
    text("missingText",target.name+" · "+number(target.ref.bytes)+" bytes. Your notes and bookmarks are intact. Choose the original ."+target.ref.ext+" file to restore the view.");
  }
  cursor(app);camera(app);
  if(!s)status("Relink the original source to display this dataset.",true);
  else if(d.kind==="log"&&s.rejected)status(number(s.rejected)+" invalid rows skipped · "+s.reason,true);
  else app.hint();
}
export function tool(app){
  for(const id of ["rotate","pan","pin"])press(id,id===app.tool);
  $("stage").dataset.tool=app.tool;
  const hint=$("modeHint");hint.hidden=app.tool!=="pin";
  if(app.tool==="pin"){
    const row=byId(app.data.layers,app.layer);
    hint.textContent=app.data.kind==="site"?
      "Pin on "+(row?.role==="floor"?row.name:"project zero")+" or snap to a device":
      app.data.kind==="route"?"Select a route or profile":app.data.kind!=="log"?"Select a return":"Select a ray or time";
  }
}
