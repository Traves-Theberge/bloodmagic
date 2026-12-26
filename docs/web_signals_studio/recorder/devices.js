import {Recording,readRecording,at,after,Capacity} from "../../components/scan/recording.js";
import {sendProject,exampleURL} from "../../components/project/handoff.js";
import {scanHistory,rayAt} from "../../components/scan/history.js";
import {line} from "../../web_map_studio/csv-fields.js";
import {signals} from "../bridge.js";
import {$,set} from "./plots.js";
import {polar,track,trace,lanes,valueText} from "./device-plots.js";
import {DeviceInputs,problem,supported} from "./inputs.js";
import {clamp,count} from "./flight.js";

const stamp=ms=>new Date(ms).toISOString().slice(11,23);
const missing="—",views=["stack","scope","mapFix","trace","lens"];
const titles=["Scan history","Polar sweep","Position track","Signal trace","Camera"];
const fmt=(x,n=2)=>Number(x).toFixed(n);
const empty=[];
const keys=[["file","addStream","fileNote","Follow file"],["location","addFix","fixNote","Enable"],["camera","addCamera","lensNote","Preview"]];
function options(menu,map){
  if(menu.length===map.size&&[...map.keys()].every((k,i)=>menu.options[i].value===k))return;
  const selected=menu.value;
  menu.replaceChildren(...Array.from(map.keys(),k=>new Option(k,k)));
  menu.disabled=!map.size;
  if(map.has(selected))menu.value=selected;
}
function download(data,type,name){
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(data,{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function note(message){
  const box=$("deviceIssue");box.hidden=!message;
  box.firstElementChild.textContent=message||"";
}
function channelCSV(name,rows,sample){
  const safe=value=>typeof value==="string"&&/^[=+@-]/.test(value.trim())?"'"+value:value;
  const out=[line(["time","station","channel","unit","value","quality","qualifier","seq"])];
  for(const r of rows)out.push(line([new Date(r.ms).toISOString(),sample||r.sample?"Sample":"Recorder",safe(name),
    safe(r.unit),r.value,r.quality,r.measured==null?"":"measured "+r.measured,r.seq]));
  return out;
}

export function devices(onShow){
  const root=$("field"),history=$("history"),solo=$("solo"),dialog=$("connectDialog"),lanesCanvas=$("lanes");
  const source=$("positionSource"),topic=$("topic"),photo=$("cameraPhoto"),save=$("fieldSave");
  const inputs=new DeviceInputs($("cameraVideo"),accept,sourceChange,issue);
  let engine,loading,r,view="stack",ms=0,attached=false,tail=false,playing=false,firstClock=0,ticket=0;
  let scene,ray=0,dirty=false,update=0,refresher=0,repeat=false,gridChanged=true,photoRef;
  let scanRef,pausedAt=-1;
  const active=()=>!root.hidden;
  const getEngine=()=>engine?Promise.resolve(engine):loading??=signals().then(m=>engine=m).finally(()=>loading=null);
  const channel=()=>r.channels.get(topic.value)??empty;
  const fixes=()=>r.positions.get(source.value)??empty;
  const usableCamera=()=>inputs.open.get("camera")?.ready;
  const latest=()=>!!inputs.count&&tail;
  const picked=()=>at(r.frames,ms);

  function askDiscard(){
    if(!active()||!dirty&&!inputs.count)return Promise.resolve(true);
    return new Promise(resolve=>{
      const modal=$("confirm");
      set("confirmNote","This stops connected sources and clears this tab’s take. Export anything you need first. Files on disk stay unchanged.");
      modal.onclose=()=>resolve(modal.returnValue==="discard");
      $("keep").onclick=()=>modal.close("keep");$("proceed").onclick=()=>modal.close("discard");
      modal.returnValue="";modal.showModal();
    });
  }
  function release(){
    pause();clearInterval(refresher);refresher=0;
    cancelAnimationFrame(update);update=0;
    root.hidden=true;inputs.stopAll();
    history.setScene(null);scene=null;scanRef=null;r=null;photoRef=null;photo.removeAttribute("src");
    dirty=attached=tail=false;note("");
    set("hint","Select a return to inspect it · Shift-drag the timeline to trim");
  }
  function display(take,connected=false){
    release();onShow();
    r=take;ms=r.sample?r.scans[Math.floor(r.scans.length*.72)]?.ms??r.last:r.last;
    root.hidden=false;
    attached=tail=connected;ray=0;pausedAt=-1;gridChanged=true;
    history.home={yaw:-.51,tilt:.43,zoom:1.06,dy:.002,dx:.028};history.reset();
    view="stack";firstClock=0;
    set("hint","Select a ray or drag the timeline to inspect a moment");
    document.body.dataset.ready="1";
    render();
  }
  async function read(input,signal){
    const core=await getEngine(),bench=!input;
    if(!input){
      const res=await fetch(new URL("../data/bench.bin",import.meta.url),{signal});
      if(!res.ok)throw Error("Loopback recording unavailable.");
      input=new File([await res.blob()],"bench.ndjson.gz");
    }
    const result=await readRecording(input,core,signal);
    result.bench=bench;return result;
  }
  function issue(error){
    const message=problem(error);
    if(dialog.open){set("connectIssue",message);$("connectIssue").hidden=false}
    else note(message);
  }
  function accept(text,origin){
    if(!active()||!r)return;
    try{
      const rejected=r.rejected,row=r.accept(text,origin);
      if(row){
        if(origin==="location"||origin==="camera")dirty=true;
        gridChanged=true;
      }else if(r.rejected!==rejected&&r.rejected===1)note(r.reason);
      schedule();
    }catch(e){
      if(e instanceof Capacity){inputs.stopAll();issue(e);return}
      throw e;
    }
  }
  function updateSources(){
    const supports=supported();
    for(const [k,id,detail,action] of keys){
      const curr=inputs.open.get(k);
      $(id).disabled=!supports[k]||!engine;
      set(id,curr?curr.ready?"Stop":"Cancel":action);
      if(!supports[k])set(detail,!isSecureContext?"Requires HTTPS or localhost.":k==="file"?
        "File follow unavailable here. Use Open for a saved recording.":"Unavailable in this browser.");
    }
  }
  async function connect(){
    pause();note("");$("connectIssue").hidden=true;
    updateSources();dialog.showModal();
    try{await getEngine();updateSources()}catch(e){issue(e)}
  }
  function sourceChange(key){
    updateSources();
    const camera=!!usableCamera();
    set("lens",camera?"Camera on":"Camera");
    $("lens").dataset.on=String(camera);
    if(!active())return;
    if(inputs.count&&!refresher)refresher=setInterval(()=>{if(active()&&!playing)schedule()},500);
    if(!inputs.count){clearInterval(refresher);refresher=0;tail=false}
    if(key==="camera"){tail=true;view="lens"}
    if(key&&dialog.open)dialog.close();
    if(key==="location"&&!r.scans.length)view="mapFix";
    if(key==="location"&&source.querySelector('option[value="Location"]'))source.value="Location";
    schedule();
  }
  function begin(k){
    $("connectIssue").hidden=true;
    if(inputs.has(k)){inputs.stop(k);return}
    if(!attached)display(new Recording(engine,"Device capture"),true);
    pause();tail=true;note("");
    inputs.start(k);sourceChange();
  }
  for(const [key,id] of keys)$(id).onclick=()=>begin(key);
  for(const id of ["inputs","devices"])$(id).onclick=connect;
  $("deviceIssue").lastElementChild.onclick=()=>note("");
  $("stop").onclick=()=>{inputs.stopAll();pause();render()};
  $("snap").onclick=()=>{try{inputs.still()}catch(e){issue(e)}};
  $("follow").onclick=()=>{pause();tail=true;render()};
  $("resetField").onclick=async()=>{
    if(!await askDiscard())return;
    display(new Recording(engine,"Device capture"),true);connect();
  };
  function schedule(){
    if(!update)update=requestAnimationFrame(()=>{update=0;if(active())render()});
  }
  function state(observation,age=5000){
    if(!observation)return missing;
    if(observation.sample)return "Sample";
    const key=observation.origin==="stream"?"file":observation.origin;
    const recorded=!latest()||!inputs.has(key)||observation.origin==="file";
    return engine.state(recorded,observation.measured??observation.ms,Date.now(),age);
  }
  function badge(id,v){
    set(id,v);$(id).dataset.state=v;
  }
  function showStatus(){
    const cameraPreview=view==="lens"&&latest()&&usableCamera();
    const reading=view==="mapFix"?at(fixes(),ms):view==="trace"?at(channel(),ms):
      view==="lens"?picked():at(r.scans,ms);
    const stateAge=view==="mapFix"?15000:view==="stack"||view==="scope"?2500:5000;
    const status=state(reading,stateAge);
    let title=status;
    if(cameraPreview)title="Preview";
    else if(!r.size)title=inputs.count?"Waiting":"Ready";
    else if(r.sample||reading?.sample)title="Sample";
    else if(!tail&&inputs.count)title="Reviewing";
    else if(!reading)title="No sample";
    else if(status==="Current")title="Live";
    root.dataset.live=String(title==="Live"||cameraPreview);
    set("feedStatus",title);
    set("feedSource",r.sample&&r.bench?"Loopback · simulated":r.samples&&!r.sample?"Mixed sources":attached?"Device capture":r.name);
    set("summary",count(r.size)+" records   /   "+fmt(r.duration/1000,3)+" s"+
      (inputs.count?"   /   "+inputs.count+" connected":"")+(r.rejected?"   /   "+count(r.rejected)+" rejected":""));
  }


  function camera(){
    const now=latest()&&usableCamera(),frame=picked();
    $("cameraView").hidden=view!=="lens";$("snap").hidden=view!=="lens"||!now;
    $("cameraVideo").hidden=!now||view!=="lens";photo.hidden=!!now||!frame||view!=="lens";
    if(!photo.hidden&&photoRef!==frame){photoRef=frame;photo.src=frame.src}
    $("cameraMessage").hidden=!!(now||frame);
    if(!now&&!frame)set("cameraMessage",usableCamera()?"Return to Latest for the camera preview.":"No still at this time.");
    return now?"Live preview · audio off":frame?"Still   /   "+stamp(frame.ms)+" UTC":"No still";
  }
  function meter(name,value,unit){
    set("meterName",name);set("meterValue",value);set("meterUnit",unit);
  }
  function instrument(scan,fix,reading,has){
    const id=views.indexOf(view),cam=camera();
    set("instrument",titles[id]);set("axes","");
    let desc="",unavailable="";
    history.hidden=view!=="stack";
    solo.hidden=view==="stack"||view==="lens";
    $("noSignal").hidden=true;
    if(!has.length){
      meter("","","");set("instrument","Device capture");
      unavailable=inputs.count?"Waiting for the first observation":"Choose a source to begin";
    }else if(view==="stack"||view==="scope"){
      if(scan?.hits){
        if(view==="stack"){
          if(scanRef!==scan){
            scene=scanHistory(r.scans,scan.ms);
            history.setScene(scene);scanRef=scan;
          }
          const index=scene.ids.indexOf((scene.last-1)*1024+ray,Math.max(0,scene.n-scan.hits));
          history.toggleAttribute("locked",pausedAt===ms);
          history.seek(scene.line.duration+1e-6,pausedAt===ms?index:-1);
          desc=(scene.last-scene.first)+" sweeps   /   "+fmt(scene.line.duration,3)+" s";
          set("axes","XY metres  ·  Z time");
        }else{
          polar(solo,scan,ray,true);
          desc=scan.hits+" returns   /   "+fmt(scan.step*180/Math.PI,3)+"° step";
          set("axes","Sensor frame · m");
        }
        const x=scan.xy[ray*2],y=scan.xy[ray*2+1];
        meter("Range  /  m",fmt(Math.hypot(x,y),3),"Ray "+(ray+1)+"  ·  "+fmt((scan.start+ray*scan.step)*180/Math.PI,2)+"°");
      }else{
        unavailable=scan?"No valid rays in this sweep":"No sweep at this time";
        history.setScene(null);scene=null;scanRef=null;
        if(view==="scope")polar(solo,null,0,true);
        meter("Range",missing,"");
      }
    }else if(view==="mapFix"){
      track(solo,engine,fixes(),ms,true);
      if(!fix?.valid)unavailable="No position fix at this time";
      desc=source.value+"   /   WGS 84";
      set("axes","East · North / m");
      if(fix?.accuracy!=null)meter("Accuracy / m",fmt(fix.accuracy,1),fix.datum);
      else if(fix?.altitude!=null)meter("Altitude / m",fmt(fix.altitude,1),fix.datum);
      else if(fix?.knots!=null)meter("Speed / knots",fmt(fix.knots),fix.receiver);
      else meter("Fix",missing,"");
    }else if(view==="trace"){
      trace(solo,channel(),ms,true);
      desc=topic.value;meter("Reading",reading?valueText(reading.value):missing,reading?.unit||"");
      set("axes","Elapsed seconds");
    }else{
      desc=cam;meter("Stills",r.frames.length,usableCamera()?"Preview on":"");
    }
    set("subtext",desc);set("noSignal",unavailable);$("noSignal").hidden=!unavailable;
  }
  function render(){
    r.order();
    if(latest())ms=r.last;
    if(gridChanged){
      options(source,r.positions);options(topic,r.channels);source.hidden=r.positions.size<2;
      lanes(r,source.value,topic.value);
      scanRef=null;
      gridChanged=false;
    }
    const scan=at(r.scans,ms),fix=at(fixes(),ms),reading=at(channel(),ms);
    const has=views.filter((key,i)=>[r.scans.length,r.scans.length,r.positions.size,r.channels.size,usableCamera()||r.frames.length][i]);
    if(!has.includes(view))view=has[0]||"stack";
    for(const key of views){$(key).disabled=!has.includes(key);$(key).setAttribute("aria-pressed",key===view)}
    if(scan&&!Number.isFinite(scan.xy[ray*2]))ray=Math.max(0,scan.xy.findIndex(Number.isFinite)/2);
    polar($("polar"),scan,ray);
    badge("scanStatus",state(scan,2500));set("packet",scan?.seq??missing);
    set("deviceTime",scan?.deviceUs??missing);set("rayCount",scan?scan.hits+" / "+scan.n:missing);
    set("latitude",fix?.valid?fmt(fix.lat,6)+"°":missing);
    set("longitude",fix?.valid?fmt(fix.lon,6)+"°":missing);
    badge("fixStatus",fix&&!fix.valid?"No fix":state(fix,15000));
    set("fixDetail",!fix?.valid?"WGS 84":fix.accuracy!=null?"± "+fmt(fix.accuracy,1)+" m   /   Device position":
      fix.satellites!=null?fix.satellites+" satellites   /   HDOP "+fix.hdop+"   /   "+fix.receiver:
      fix.receiver+"   /   "+fmt(fix.knots)+" kn");
    track($("track"),engine,fixes(),ms);
    badge("sensorStatus",state(reading));
    set("reading",reading?valueText(reading.value)+" "+reading.unit:missing);
    set("sensorQuality",reading?[reading.quality!=null?"Q "+reading.quality:"",reading.seq?"#"+reading.seq:""].filter(Boolean).join(" · "):"");
    if(!channel().length){set("sensorLo","");set("sensorHi","")}
    trace($("spark"),channel(),ms);
    instrument(scan,fix,reading,has);showStatus();
    set("stamp",r.size?stamp(ms):"—");
    set("zone",r.size?new Date(ms).toISOString().slice(0,10)+" UTC":"UTC");
    $("cursor").style.left=(r.duration?100*(ms-r.first)/r.duration:0)+"%";
    $("follow").hidden=$("stop").hidden=!inputs.count;
    $("follow").setAttribute("aria-pressed",tail);
    if(save.open)updateSave();
    $("roll").disabled=$("repeat").disabled=$("rate").disabled=!r.duration;
    $("earlier").disabled=ms<=r.first;$("later").disabled=ms>=r.last;
    $("save").disabled=!r.size;
    lanesCanvas.setAttribute("aria-valuemin","0");lanesCanvas.setAttribute("aria-valuemax",r.duration);
    lanesCanvas.setAttribute("aria-valuenow",Math.max(0,ms-r.first));
    lanesCanvas.setAttribute("aria-valuetext",r.size?stamp(ms)+" UTC":"No recording");
  }

  function pause(){
    playing=false;firstClock=0;cancelAnimationFrame(ticket);
    $("roll").setAttribute("aria-label","Play");$("roll").title="Play (Space)";
    $("rollIcon").setAttribute("d","M6 4l14 8-14 8z");
  }
  function tick(now){
    if(!active()||!playing)return;
    if(!firstClock)firstClock=now-ms/Number($("rate").value);
    let t=Math.round((now-firstClock)*Number($("rate").value));
    if(t>=r.last){
      if(repeat&&r.duration){t=r.first+(t-r.first)%r.duration;firstClock=0}
      else{pause();t=r.last}
    }
    ms=t;render();if(playing)ticket=requestAnimationFrame(tick);
  }
  function toggle(){
    if(!r?.duration)return;
    if(playing){pause();return}
    if(ms>=r.last)ms=r.first;
    tail=false;pausedAt=-1;playing=true;firstClock=0;
    $("roll").title="Pause (Space)";$("roll").setAttribute("aria-label","Pause");
    $("rollIcon").setAttribute("d","M5 5h5v14H5zm9 0h5v14h-5z");
    ticket=requestAnimationFrame(tick);
  }
  function seek(t,mark=false){
    if(!r?.size||!Number.isFinite(t))return;
    pause();tail=false;ms=Math.round(clamp(t,r.first,r.last));pausedAt=mark?ms:-1;render();
  }
  function step(dir){
    const j=dir<0?after(r.rows,ms-1)-1:after(r.rows,ms);
    if(r.rows[j])seek(r.rows[j].ms);
  }
  $("roll").onclick=toggle;$("earlier").onclick=()=>step(-1);$("later").onclick=()=>step(1);
  $("rate").onchange=()=>{firstClock=0};
  $("repeat").onclick=()=>$("repeat").setAttribute("aria-pressed",repeat=!repeat);
  for(const menu of [source,topic])menu.onchange=()=>{gridChanged=true;render()};
  for(const key of views)$(key).onclick=()=>{
    view=key;if(view==="stack")history.reset();render();
  };
  history.addEventListener("pick",event=>{
    const hit=rayAt(scene,event.detail.index);
    if(hit){ray=hit.ray;seek(hit.scan.ms,true)}
  });
  for(const canvas of [solo,$("polar"),$("track"),$("spark")])canvas.onclick=e=>{
    const picked=canvas.pick?.(e.offsetX,e.offsetY);
    if(!picked)return;
    ray=picked.ray??ray;seek(picked.ms,picked.ray!=null);
  };
  function scrub(e){
    const rect=lanesCanvas.getBoundingClientRect();
    seek(r.first+(e.clientX-rect.left)/rect.width*r.duration);
  }
  lanesCanvas.onpointerdown=e=>{if(!e.button){lanesCanvas.setPointerCapture(e.pointerId);scrub(e)}};
  lanesCanvas.onpointermove=e=>{if(lanesCanvas.hasPointerCapture(e.pointerId))scrub(e)};
  lanesCanvas.onkeydown=e=>{
    const action={ArrowLeft:()=>step(-1),ArrowRight:()=>step(1),Home:()=>seek(r.first),End:()=>seek(r.last)};
    if(Object.hasOwn(action,e.key)){action[e.key]();e.preventDefault()}
  };
  new ResizeObserver(()=>{if(active()){gridChanged=true;schedule()}}).observe(root);
  addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=true}});
  addEventListener("pagehide",()=>{pause();inputs.stopAll()});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){
      pause();
      if(inputs.has("camera")||inputs.has("location")){
        inputs.stop("camera");inputs.stop("location");note("Device access stopped while this tab was hidden.");
      }
    }
  });
  window.addEventListener("studio-motion",()=>{if(StudioUI.reduced)pause()});

  function updateSave(){
    const n=r.size-($("includeCamera").checked?0:r.frames.length)-
      ($("includeFix").checked?0:Array.from(r.positions.values()).reduce((n,rows)=>n+rows.length,0));
    $("includeFix").disabled=!r.positions.size;$("includeCamera").disabled=!r.frames.length;
    $("saveChannel").disabled=!channel().length;$("saveFrame").disabled=!picked();
    $("saveTake").disabled=$("projectTake").disabled=!n;
    set("saveSize",count(n)+" of "+count(r.size)+" records selected. "+count(r.frames.length)+" camera stills available.");
  }
  function exportTake(){
    pause();
    $("includeFix").checked=$("includeCamera").checked=false;
    updateSave();save.showModal();
  }
  $("includeFix").onchange=$("includeCamera").onchange=updateSave;
  function project(){
    if(!r.bench){exportTake();return}
    pause();
    window.open(exampleURL("bench",{...history.view,time:(ms-r.first)/1000}),"_blank","noopener");
  }
  $("projectTake").onclick=()=>{
    const rows=r.lines({frames:$("includeCamera").checked,positions:$("includeFix").checked});
    if(!rows.length)return;
    try{
      sendProject(new File(rows,"recording.ndjson"),{...history.view,ms,source:source.value,topic:topic.value},note);
      save.close();
    }catch(e){set("saveSize",e.message)}
  };
  $("saveTake").onclick=()=>{
    const rows=r.lines({frames:$("includeCamera").checked,positions:$("includeFix").checked});
    if(!rows.length)return;
    download(rows,"application/x-ndjson","field-"+r.first+".ndjson");
    if(rows.length===r.size)dirty=false;
    save.close();
  };
  $("saveChannel").onclick=()=>{
    download(channelCSV(topic.value,channel(),r.sample),"text/csv","channel-"+r.first+".csv");save.close();
  };
  $("saveFrame").onclick=()=>{
    const frame=picked();if(!frame)return;
    download([Uint8Array.from(atob(frame.src.split(",")[1]),c=>c.charCodeAt(0))],"image/jpeg","camera-"+frame.ms+".jpg");
    save.close();
  };
  function snapshot(){
    const scan=at(r.scans,ms);
    return {ready:true,view,playing,attached,following:latest(),sources:inputs.count,time:ms,first:r.first,last:r.last,
      size:r.size,sample:r.sample,rejected:r.rejected,positions:r.positions.size,channels:r.channels.size,scans:r.scans.length,
      frames:r.frames.length,sequence:scan?.seq,deviceUs:scan?.deviceUs,ray,renderer:history.dataset.render,
      status:$("feedStatus").textContent};
  }
  return {active,display,read,askDiscard,release,pause,toggle,connect,exportTake,snapshot,seek,project};
}
