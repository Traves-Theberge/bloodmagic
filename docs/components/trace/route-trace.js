import {loadTrace} from "./kernel.js";
import {camera,routeMap,routeChart} from "./trace.js";
import {loadGeodesy,clamp,clock,nearestRun,plan} from "./network.js";
import {selectAt,markerTime,stepClock} from "./cursor.js";
import {el} from "../project/dom.js";

const css=`
:host{display:block;background:#0b0f12;color:#e9eeef;font:500 13px/1.4 var(--bm-ui,system-ui);color-scheme:dark;container-type:inline-size}
*{box-sizing:border-box;min-width:0}
.controls,footer{display:flex;align-items:center;gap:8px;padding:12px 14px}
.controls{border-bottom:1px solid #293239}
button,select{height:33px;border:1px solid #313b42;border-radius:0;background:#161e23;font:inherit;padding:0 8px;color:inherit;cursor:pointer}
button{background:#eef0ed;color:#0b1013;min-width:62px}
select:first-of-type{max-width:28%;color:#ffa466}
select:last-of-type{max-width:48%}
output{font:600 22px var(--bm-display,sans-serif);font-variant-numeric:tabular-nums;margin-left:auto}
canvas{display:block;width:100%;height:100px;touch-action:none;cursor:pointer}
.chart{position:relative;height:var(--trace-chart-height,176px);margin:0 14px}
footer{justify-content:space-between;flex-wrap:wrap;border-top:1px solid #293239;color:#b0c0ca;font:11px var(--bm-data,monospace);overflow-wrap:anywhere}
footer span:first-child{color:#ffad7d}
:focus-visible{outline:2px solid #95c9da;outline-offset:2px}
@container(max-width:515px){
  .controls{display:grid;grid-template-columns:minmax(64px,auto) 1fr auto;gap:5px}
  .controls select{max-width:100%}
  .controls select:last-of-type{grid-column:1/-1;grid-row:2;width:100%}
  .chart{margin:0 10px}
  footer{font-size:10px}
}
`;

// Standalone scheduled-route inspector. One instance owns its resources.
// Loading is transactional and can be superseded by a later load or close.
export class RouteTrace extends HTMLElement{
  constructor(){
    super();
    const root=this.attachShadow({mode:"open"});
    const header=el("div","controls"),footer=el("footer");
    this.toggle=el("button","","Play");this.toggle.type="button";
    this.lines=el("select");this.lines.setAttribute("aria-label","Route");
    this.runs=el("select");this.runs.setAttribute("aria-label","Run");
    this.time=el("output");this.time.setAttribute("aria-live","off");
    this.strip=el("canvas");this.strip.setAttribute("aria-hidden","true");
    this.plot=el("div","chart");this.status=el("span");this.source=el("span");
    footer.append(this.status,this.source);
    header.append(this.toggle,this.lines,this.runs,this.time);
    root.append(el("style","",css),header,this.strip,this.plot,footer);
    this.version=0;this.frame=0;
    this.resizer=new ResizeObserver(()=>this.draw());
    this.lines.onchange=()=>this.select(this.lines.value);
    this.runs.onchange=()=>{
      const run=this.model.net.runs[+this.runs.value];
      this.move(run,clamp(this.model.state.time,run.first,run.last));
    };
    this.toggle.onclick=()=>this.frame?this.pause():this.play();
    this.toggle.disabled=true;
    this.strip.onpointerdown=e=>{
      if(!this.model||e.button!==0||this.drag)return;
      const {map,net,state}=this.model;
      const hit=map.pick(e.offsetX,e.offsetY,state,e.pointerType==="touch"?18:10);
      if(!hit)return;
      const picked=selectAt(net,state,hit);
      if(!picked)return;
      this.strip.setPointerCapture(e.pointerId);
      this.drag={pointer:e.pointerId,run:picked.run};
      this.move(picked.run,picked.time);
    };
    this.strip.onpointermove=e=>{
      if(e.pointerId!==this.drag?.pointer||!this.model)return;
      const {net,map,state}=this.model,{run}=this.drag;
      const distance=map.distance(run.line,e.offsetX,e.offsetY);
      const time=markerTime(net,run,distance,state.time);
      if(time!=null)this.move(run,time);
    };
    this.strip.onlostpointercapture=this.strip.onpointercancel=()=>{this.drag=null};
  }
  connectedCallback(){
    this.resizer.observe(this);this.resizer.observe(this.plot);
    document.fonts.ready.then(()=>{if(this.isConnected)this.draw()});
  }
  disconnectedCallback(){
    this.resizer.disconnect();this.pause();this.drag=null;
  }
  async load(data,{line,run,time,rate=1}={}){
    const version=++this.version;
    if(!Number.isFinite(rate)||rate<=0||rate>1000)throw Error("Choose a positive rate up to 1000×.");
    const kernel=await loadTrace();
    let geo,net;
    try{
      if(data?.coordinates==="WGS84")geo=await loadGeodesy();
      if(version!==this.version){kernel.close();return false}
      net=plan(data,kernel,geo);
      const trip=run===undefined?null:net.runs.find(r=>r.id===run);
      if(run!==undefined&&(!trip||(line!==undefined&&trip.line.id!==line)))throw Error("Unknown run on this route.");
      const route=trip?.line??(line===undefined?net.lines[0]:net.lines.find(l=>l.id===line));
      if(!route)throw Error("Unknown route.");
      const t=time??trip?.first??net.start;
      if(!Number.isFinite(t))throw Error("Use numeric schedule seconds.");
      const start=clamp(t,net.min,net.max);
      const state={...camera(),solo:true,compact:true,diagram:1,time:start,run:trip??nearestRun(route,start)};
      this.release();
      const chart=routeChart(this.plot,kernel,{onSeek:v=>this.seek(v),onSelect:(r,t)=>this.move(r,t)});
      const map=routeMap(this.strip,kernel);
      this.model={net,kernel,map,chart,state,rate};
      this.toggle.disabled=false;
      this.lines.replaceChildren(...net.lines.map(l=>new Option("Route "+l.id,l.id)));
      this.source.textContent=net.source;
      this.draw();return true;
    }catch(e){net?.close();kernel.close();throw e}
    finally{geo?.close()}
  }
  snapshot(){
    if(!this.model)return null;
    const {net,state}=this.model,{time,run}=state;
    const i=run.index*3,p=net.positions,stop=run.calls[p[i+2]]?.stop;
    return {time,line:run.line.id,run:run.id,playing:!!this.frame,distance:p[i]>=0?p[i]:null,
      stop:stop?.id??null,atStop:!!stop&&p[i+1]===p[i+2]};
  }
  draw(notify=false){
    if(!this.model)return;
    const {net,map,chart,state}=this.model,{run,time}=state;
    net.sample(time);
    if(this.current!==run.line){
      this.current=run.line;this.lines.value=run.line.id;
      this.runs.replaceChildren(...run.line.runs.map(r=>new Option(clock(r.first)+"  →  "+r.calls.at(-1).stop.name,r.index)));
    }
    if(this.runs.value!==String(run.index))this.runs.value=String(run.index);
    const i=run.index*3,p=net.positions,call=run.calls[p[i+2]];
    const detail=call?(p[i+1]===p[i+2]?"At ":"Next ")+call.stop.name+"  /  "+clock(call.arrival):
      time<run.first?"Before this run":"After this run";
    if(this.status.textContent!==detail)this.status.textContent=detail;
    if(this.time.textContent!==clock(time))this.time.textContent=clock(time);
    map.draw(net,state);chart.draw(net,run,time);
    if(notify)this.dispatchEvent(new CustomEvent("tracechange",{bubbles:true,composed:true,detail:this.snapshot()}));
  }
  move(run,time){
    this.pause();
    const {state,net}=this.model;
    state.run=run;state.time=clamp(time,net.min,net.max);this.draw(true);
  }
  select(id){
    const line=this.model?.net.lines.find(l=>l.id===id);
    if(!line)return false;
    const t=this.model.state.time;
    this.move(nearestRun(line,t),t);return true;
  }
  seek(seconds){
    if(!Number.isFinite(seconds)||!this.model)return false;
    this.move(this.model.state.run,seconds);return true;
  }
  play(){
    if(!this.model||this.frame||!this.isConnected)return;
    const {net,state,rate}=this.model;
    const end=state.time>=net.end?net.max:Math.max(net.end,state.run.last);
    if(state.time>=end)state.time=net.start;
    let last=performance.now();this.toggle.textContent="Pause";
    const step=now=>{
      stepClock(state,net,Math.min(200,now-last)*rate/1000,end);last=now;
      this.frame=requestAnimationFrame(step);this.draw(true);
    };
    this.frame=requestAnimationFrame(step);
  }
  pause(){
    cancelAnimationFrame(this.frame);this.frame=0;this.toggle.textContent="Play";
  }
  release(){
    this.pause();this.drag=null;this.current=null;
    if(!this.model)return;
    const {net,map,chart,kernel}=this.model;
    map.close();chart.close();net.close();kernel.close();this.model=null;
  }
  close(){
    this.version++;this.release();this.toggle.disabled=true;
    this.runs.replaceChildren();this.lines.replaceChildren();
    this.status.textContent=this.source.textContent=this.time.textContent="";
    this.strip.width=1;
  }
}
if(!customElements.get("bm-route-trace"))customElements.define("bm-route-trace",RouteTrace);
