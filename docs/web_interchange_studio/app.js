import {selectAt,markerTime,stepClock} from "../components/trace/cursor.js";
import {filePanels} from "./files.js";
import {$,el,icons,press,icon,options} from "../components/project/dom.js";
import {loadTrace} from "../components/trace/kernel.js";
import {loadGeodesy,plan,tangent,nearestRun,clamp,clock,seconds} from "../components/trace/network.js";
import {camera,routeMap,activity,routeChart} from "../components/trace/trace.js";
import {timePose} from "../components/trace/section.js";
import {cityPose,splitPose} from "../components/trace/network-map.js";
import {cityLayer,fixtures,readBlocks} from "../components/trace/city.js";

function text(id,label){
  const n=$(id);if(n.textContent!==label)n.textContent=label;
}
const params=new URL(location.href).searchParams;
const modes=["city","split","section","lines"];
const labels=["42nd Street","Seventh Avenue","Eighth Avenue","Sixth Avenue","Broadway","Lexington Avenue","42nd Street shuttle"];
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches||params.get("reduced")==="1";
const dataPath=new URL("./data/",import.meta.url);
async function resource(path){
  const r=await fetch(new URL(path,dataPath));
  if(!r.ok)throw Error("The sample could not be read.");
  return r;
}
function region(element){
  const a=element.getBoundingClientRect(),b=$("stage").getBoundingClientRect();
  return [a.left-b.left,a.top-b.top,a.right-b.left,a.bottom-b.top];
}

async function start(){
  icons();
  const [kernel,geo,example,blocks,parcel]=await Promise.all([
    loadTrace(),loadGeodesy(),resource("midtown.json").then(r=>r.json()),
    resource("blocks.bin").then(r=>r.arrayBuffer()).then(readBlocks),resource("parcel.json").then(r=>r.json())
  ]);
  const state={...camera(),mode:"city",playing:false};
  let net,raw,map,preset,scene,seekFrame=0,playingFrame=0,transition=0,rows=[],currentLine;
  let drag=null,travel=0,gesture=null;
  const touches=new Map();
  function closeOptions(){
    $("setup").hidden=true;$("layers").setAttribute("aria-expanded","false");
  }
  const chart=routeChart($("chart"),kernel,{onSeek:seek,onSelect:select});
  chart.slider.id="seek";
  function install(nextScene,software=false){
    const canvas=$("blocks").cloneNode(false);
    let next;
    try{
      const base=nextScene?cityLayer(canvas,nextScene,{software}):null;
      next=routeMap($("routes"),kernel,{base});
    }
    catch(e){
      if(software||!nextScene)throw e;
      return install(nextScene,true);
    }
    if(next.gpu)canvas.addEventListener("webglcontextlost",()=>{
      if(map===next&&canvas.isConnected){install(nextScene,true);request()}
    },{once:true});
    const previous=map;
    $("blocks").replaceWith(canvas);map=next;previous?.close();
  }
  function open(rawInput,initialLoad=false){
    if(!initialLoad&&JSON.stringify(rawInput)===JSON.stringify(example))rawInput=example;
    const sample=rawInput===example;
    const nextScene=sample?blocks:fixtures(rawInput);
    const candidate=plan(rawInput,kernel,geo,sample?tangent(-73.9858,40.7556,29,84438,111054):null);
    try{
      if(!map||scene!==nextScene)install(nextScene,params.has("software"));
    }catch(e){candidate.close();throw e}
    stop();cancelAnimationFrame(transition);closeOptions();press("pan",false);
    drag=gesture=null;touches.clear();
    net?.close();net=candidate;raw=rawInput;preset=sample;scene=nextScene;
    const line=initialLoad&&net.lines.find(l=>l.id===params.get("line"));
    const run=initialLoad&&net.runs.find(r=>r.id===params.get("run")&&(!line||line===r.line));
    let initial=run?run.first:preset?seconds("08:09:00"):raw===parcel?seconds("14:02:01"):net.start;
    if(initialLoad&&params.has("time"))try{initial=clamp(seconds(params.get("time")),net.min,net.max)}catch{}
    Object.assign(state,camera(),{time:initial,run:run||nearestRun(line||net.lines[0],initial),mode:"city",mass:!!scene});
    text("place",net.name);$("place").title=net.name;
    text("edition",sample?"New York City  /  Weekday":raw===parcel?"Conveyors  /  Example":"Local schedule");
    text("projection",sample?"City":"Plan");
    text("axis",net.geographic?"N":"Y");
    $("north").title=net.geographic?"Orient north":"Orient Y up";
    $("north").setAttribute("aria-label",$("north").title);
    text("structures",sample?"Buildings":"Equipment");
    $("mass").closest("label").hidden=$("wire").closest("label").hidden=!scene;
    text("credits",sample?"MTA schedule · NYC Open Data · Estimates only":net.source);
    currentLine=null;
    options("service",net.lines.map(l=>[l.index,"Route "+l.id]),state.run.line.index);
    rows=net.lines.map(l=>{
      const node=el("button"),mark=el("canvas"),number=el("span");
      node.type="button";node.title=sample?labels[l.index]:"Route "+l.id;
      node.setAttribute("aria-label","Route "+l.id);
      node.dataset.line=l.id;
      node.append(el("b","",l.id),mark,number);
      node.onclick=()=>service(l);
      return {node,mark,number,line:l};
    });
    $("routeList").replaceChildren(...rows.map(r=>r.node));
    for(const key of ["marks","mass","solo"])$(key).checked=state[key];
    $("isolate").checked=state.solo;$("motion").checked=state.trails;
    $("wire").value=state.wire;
    $("message").hidden=true;
    setMode(initialLoad&&modes.includes(params.get("view"))?params.get("view"):"city",true);
  }
  function choose(run){
    if(!run)return;
    state.run=run;
    const {line}=run;
    if(line!==currentLine){
      options("trip",line.runs.map(r=>[r.index,clock(r.first)+"  →  "+r.calls.at(-1).stop.name]),run.index);
      $("service").value=line.index;
      $("service").title="Route "+line.id;
      for(const {node,line:l} of rows)node.setAttribute("aria-pressed",String(l===line));
      text("lineTitle","Route "+line.id);
      $("lineTitle").title="Route "+line.id;
      currentLine=line;
    }
    if($("trip").value!==String(run.index))$("trip").value=String(run.index);
  }
  function service(line){
    const changed=line!==state.run.line;
    choose(nearestRun(line,state.time));
    if(changed&&state.mode==="section")setMode("section");
    else paint();
  }
  function select(run,time){
    stop();choose(run);state.time=clamp(time,net.min,net.max);paint();
  }
  function seek(time){
    stop();state.time=clamp(time,net.min,net.max);paint();
  }
  function request(){
    if(!seekFrame)seekFrame=requestAnimationFrame(()=>{seekFrame=0;paint()});
  }
  function paint(){
    if(!net)return;
    const {run,time}=state;
    choose(run);
    const {line}=run;
    net.sample(time);
    const left=$("legend").offsetWidth?region($("legend"))[2]+15:10;
    const blocked=["identity","camera","readout","mobileLine"].filter(id=>$(id).offsetWidth).map(id=>region($(id)));
    if(left>10)blocked.push([0,0,left,$("stage").clientHeight]);
    const frame=map.draw(net,state,{left,blocked});
    const p=net.positions,idx=run.index*3,d=p[idx];
    let active=0;
    for(const row of rows){
      const count=activity(row.mark,net,row.line,line===row.line);
      if(count!=null&&row.number.textContent!==String(count))row.number.textContent=String(count);
    }
    for(let i=0;i<p.length;i+=3)if(p[i]>=0&&(!(state.solo||state.mode==="section")||net.runs[i/3].line===line))active++;
    const noun=preset?"train":"run";
    text("trainCount",active+" active "+noun+(active===1?"":"s"));
    text("routeCount",state.mode==="section"?"Route "+line.id:state.solo?"Solo":net.lines.length+(net.lines.length===1?" route":" routes"));
    text("time",clock(time));
    const journey=Math.abs(d-run.calls[0].stop.d);
    const units=m=>m>=1000?(m/1000).toFixed(2)+" km":Math.round(m*10)/10+" m";
    text("descriptor",d>=0?(p[idx+1]===p[idx+2]?"At stop":"In transit")+" · "+units(journey):time<run.first?"Before this run":"After this run");
    text("progress",run.calls.length+" stops   /   "+units(Math.abs(run.calls.at(-1).stop.d-run.calls[0].stop.d)));
    chart.draw(net,run,time);
    if(frame){
      const size=[.01,.02,.05,.1,.2,.5,1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,20000,50000].filter(u=>u*frame.scale<=114).pop()||1;
      $("ruler").style.width=Math.min(120,size*frame.scale)+"px";
      text("ruler",size>=1000?size/1000+" km":size+" m");
      const a=state.yaw+(preset?29*Math.PI/180:0);
      $("north").style.transform="rotate("+Math.atan2(-Math.sin(a),Math.cos(a)*frame.s)+"rad)";
    }
    $("prev").disabled=time<=run.first;
    $("next").disabled=time>=run.calls.at(-1).arrival;
    $("reset").hidden=d>=0;
    text("reset",time<run.first?"Jump to departure":"Jump to start");
    const next=run.calls[p[idx+2]];
    const desc=d<0?$("descriptor").textContent:(p[idx+1]===p[idx+2]?"At ":"Next ")+next.stop.name+" at "+clock(next.arrival);
    text("summary","Route "+line.id+". "+desc+". "+$("trainCount").textContent+".");
  }
  function setMode(mode,instant=false){
    cancelAnimationFrame(transition);
    state.mode=mode;
    drag=gesture=null;touches.clear();
    closeOptions();
    text("status",mode==="section"?"Time runs down · Pick a journey or drag along its trace":mode==="lines"?"Drag a marker to seek · Pick a stop for arrival":"Drag to orbit · Shift to pan · Wheel to zoom");
    const flat=mode==="lines";
    for(const key of modes)press(key,key===mode);
    $("readout").hidden=flat;$("depth").hidden=mode!=="split"&&mode!=="section";
    text("depth",mode==="section"?"Vertical axis · Schedule time":preset?"Diagram spacing · Depth unknown":"Diagram spacing");
    for(const key of ["fit","pan","in","out"])$(key).disabled=flat;
    $("mass").disabled=$("wire").disabled=flat||!scene;
    for(const id of ["isolate","solo"]){
      $(id).disabled=mode==="section";
      $(id).checked=state.solo||mode==="section";
    }
    if(flat)press("pan",false);
    const goal={spread:Number(mode==="split"),diagram:Number(flat),temporal:Number(mode==="section")};
    state.orient=null;
    if(!flat)Object.assign(goal,{zoom:1,x:0,y:0,...(mode==="split"?splitPose:mode==="section"?timePose(state.run.line):cityPose)});
    if(goal.yaw!=null)goal.yaw+=2*Math.PI*Math.round((state.yaw-goal.yaw)/(2*Math.PI));
    const entries=Object.keys(goal).map(key=>[key,state[key],goal[key]]);
    const begin=performance.now();
    function step(now){
      const t=instant||reduced()?1:clamp((now-begin)/790,0,1);
      const v=t*t*(3-2*t);
      for(const [k,a,b] of entries)state[k]=t===1?b:a+(b-a)*v;
      paint();
      transition=t<1?requestAnimationFrame(step):0;
    }
    step(begin);
  }
  function stop(){
    if(!state.playing)return;
    cancelAnimationFrame(playingFrame);playingFrame=0;
    state.playing=false;
    $("play").replaceChildren(icon("play"));
    $("play").setAttribute("aria-label","Play");$("play").title="Play (Space)";
  }
  function play(){
    if(state.playing){stop();return}
    state.playing=true;
    const until=state.time>=net.end?net.max:Math.max(net.end,state.run.last);
    if(state.time>=until)state.time=net.start;
    $("play").replaceChildren(icon("pause"));$("play").setAttribute("aria-label","Pause");$("play").title="Pause (Space)";
    let before=performance.now();
    function step(now){
      if(!state.playing)return;
      stepClock(state,net,Math.min(200,now-before)*Number($("speed").value)/1000,until);
      before=now;
      paint();playingFrame=requestAnimationFrame(step);
    }
    playingFrame=requestAnimationFrame(step);
  }
  function jump(dir){
    const {time,run}=state;
    const call=dir>0?run.calls.find(c=>c.arrival>time):run.calls.findLast(c=>c.arrival<time);
    if(call)seek(call.arrival);
  }
  for(const key of modes)$(key).onclick=()=>setMode(key);
  $("service").onchange=e=>service(net.lines[+e.target.value]);
  $("trip").onchange=e=>{
    const run=net.runs[+e.target.value];
    select(run,clamp(state.time,run.first,run.last));
  };
  $("play").onclick=play;
  $("prev").onclick=()=>jump(-1);$("next").onclick=()=>jump(1);
  $("reset").onclick=()=>seek(state.run.first);
  $("fit").onclick=()=>setMode(state.mode);
  $("pan").onclick=()=>press("pan",$("pan").getAttribute("aria-pressed")!=="true");
  $("layers").onclick=()=>{
    $("setup").hidden=!$("setup").hidden;
    $("layers").setAttribute("aria-expanded",String(!$("setup").hidden));
  };
  for(const [id,key] of [["isolate","solo"],["solo","solo"],["marks","marks"],["motion","trails"],["mass","mass"]]){
    $(id).onchange=e=>{
      state[key]=e.target.checked;
      if(key==="solo")$("isolate").checked=$("solo").checked=state.solo;
      paint();
    };
  }
  $("wire").oninput=e=>{state.wire=+e.target.value;request()};
  $("north").onclick=()=>{
    setMode("city",true);
    state.yaw=preset?-29*Math.PI/180:0;state.tilt=Math.PI/2;
    state.orient={yaw:state.yaw,tilt:state.tilt,spread:0};paint();
  };
  const zoom=factor=>{state.zoom=clamp(state.zoom*factor,.35,9);request()};
  $("in").onclick=()=>zoom(1.25);$("out").onclick=()=>zoom(.8);
  const canvas=$("routes");
  const where=e=>{
    const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];
  };
  canvas.onwheel=e=>{
    if(state.diagram||transition)return;
    e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-120,120)*.002));
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0||transition)return;
    const [x,y]=where(e),pan=e.shiftKey||$("pan").getAttribute("aria-pressed")==="true";
    if(e.pointerType==="touch"&&!state.diagram){
      touches.set(e.pointerId,[x,y]);
      if(touches.size===2){
        const [[a,b],[u,v]]=touches.values();
        gesture={span:Math.max(4,Math.hypot(u-a,v-b)),x:(u+a)/2,y:(v+b)/2,origin:{...state}};
        drag=null;canvas.setPointerCapture(e.pointerId);return;
      }
      if(touches.size>2){touches.delete(e.pointerId);return}
    }
    if(drag)return;
    const hit=pan?null:map.pick(x,y,state,e.pointerType==="touch"?20:11);
    canvas.setPointerCapture(e.pointerId);
    drag={x,y,id:e.pointerId,pan,hit,origin:{...state}};travel=0;
    $("setup").hidden=true;$("layers").setAttribute("aria-expanded","false");
  };
  canvas.onpointermove=e=>{
    const [x,y]=where(e);
    if(touches.has(e.pointerId)){
      touches.set(e.pointerId,[x,y]);
      if(gesture&&touches.size===2){
        const [[a,b],[u,v]]=touches.values(),{span,origin}=gesture;
        state.zoom=clamp(origin.zoom*Math.hypot(u-a,v-b)/span,.35,9);
        state.x=origin.x+((u+a)/2-gesture.x)/canvas.clientWidth;
        state.y=origin.y+((v+b)/2-gesture.y)/canvas.clientHeight;
        request();return;
      }
    }
    if(!drag){
      if(e.pointerType!=="touch")canvas.style.cursor=map.pick(x,y,state)?"pointer":state.diagram?"default":"grab";
      return;
    }
    if(drag.id!==e.pointerId)return;
    const dx=x-drag.x,dy=y-drag.y,{hit,origin,pan}=drag;
    travel=Math.max(travel,Math.hypot(dx,dy));
    if(travel<4)return;
    if(hit?.track){
      const time=kernel.hit(hit.track,x,y)?.value;
      if(Number.isFinite(time))select(hit.run,time);
    }else if(hit?.run){
      const distance=map.distance(hit.line,x,y);
      const t=markerTime(net,hit.run,distance,state.time);
      if(t!=null)select(hit.run,t);
    }else if(!state.diagram){
      if(pan){
        state.x=origin.x+dx/Math.max(1,canvas.clientWidth-$("legend").offsetWidth-48);
        state.y=origin.y+dy/canvas.clientHeight;
      }else{
        state.yaw=origin.yaw-dx*.005;state.tilt=clamp(origin.tilt+dy*.004,.08,Math.PI/2);
      }
      request();
    }
  };
  canvas.onpointerup=e=>{
    if(touches.delete(e.pointerId))gesture=null;
    if(drag?.id!==e.pointerId)return;
    const {hit}=drag;drag=null;
    if(travel>=4||!hit)return;
    if(!hit.run&&!hit.stop){service(hit.line);return}
    const picked=selectAt(net,state,hit);
    if(picked)select(picked.run,picked.time);
  };
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{
    if(touches.delete(e.pointerId))gesture=null;
    if(drag?.id===e.pointerId)drag=null;
  };
  canvas.onkeydown=e=>{
    if(state.diagram||transition)return;
    const dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft");
    const dy=Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp");
    if(dx||dy){
      if(e.shiftKey){state.x+=dx*.05;state.y+=dy*.05}
      else{state.yaw-=dx*.08;state.tilt=clamp(state.tilt+dy*.055,.08,Math.PI/2)}
      request();
    }else if(e.key==="+"||e.key==="=")zoom(1.25);
    else if(e.key==="-")zoom(.8);
    else if(e.key==="0")setMode(state.mode);
    else return;
    e.preventDefault();
  };
  document.addEventListener("keydown",e=>{
    if($("dialog").open||e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==="Escape"&&!$("setup").hidden){closeOptions();$("layers").focus()}
    if(e.code==="Space"&&!e.target.closest("input,select,button,a")){
      e.preventDefault();if(!e.repeat)play();
    }
  });
  document.addEventListener("pointerdown",e=>{if(!e.target.closest("#setup,#layers"))closeOptions()});
  filePanels({open,example,parcel,stop,seek,read:()=>({
    net,raw,state,kernel,blocks:scene,software:!map.gpu,north:preset?29*Math.PI/180:0
  })});
  open(params.get("sample")==="parcel"?parcel:example,true);
  new ResizeObserver(request).observe($("stage"));
  await document.fonts.ready;paint();
  window.__bloodmagic={snapshot:()=>({engine:"Blood",name:net.name,gpu:map.gpu,
    buildings:preset?blocks.blocks.length:0,fixtures:scene?.local?scene.blocks.length:0,lines:net.lines.length,runs:net.runs.length,
    time:state.time,mode:state.mode,diagram:state.diagram,spread:state.spread,temporal:state.temporal,
    playing:state.playing,yaw:state.yaw,zoom:state.zoom,x:state.x,y:state.y,solo:state.solo,
    position:net.positions[state.run.index*3]>=0?map.location(state.run.line,net.positions[state.run.index*3]):null,
    line:state.run.line.id,run:state.run.index,runID:state.run.id,distance:net.positions[state.run.index*3]})};
  document.body.dataset.ready="true";
}
start().catch(e=>{$("message").hidden=false;text("message",e.message);console.error(e)});
