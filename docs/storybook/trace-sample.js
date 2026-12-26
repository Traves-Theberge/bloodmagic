import "../components/trace/route-trace.js";
import {runLink} from "../web_interchange_studio/run-link.js";

export async function mount(stage,signal){
  const src=new URL("../web_interchange_studio/data/midtown.json",import.meta.url);
  const r=await fetch(src,{signal});
  if(!r.ok)throw Error("The example schedule is unavailable.");
  const data=await r.json();
  if(signal.aborted)return;
  stage.innerHTML=`
    <div class="instrument trace-preview">
      <div class="signal-head">
        <div><div class="channel">MIDTOWN &nbsp; / &nbsp; WEEKDAY SCHEDULE</div><h2>Follow a run</h2></div>
        <a class="ghost-btn" href="../web_interchange_studio/" target="_blank" rel="noopener">Open Interchange ↗</a>
      </div>
      <bm-route-trace aria-label="Midtown schedule"></bm-route-trace>
      <div class="trace-note">
        <span role="status">Drag a marker or select a trace. Playback runs at 30×. Positions are scheduled estimates.</span>
        <div class="trace-links">
          <a class="ghost-btn" href="../route-pair.html" target="_blank" rel="noopener">Try linked clocks ↗</a>
          <button class="ghost-btn" type="button" data-kit>Download starter ↓</button>
        </div>
      </div>
    </div>`;
  const trace=stage.querySelector("bm-route-trace");
  const link=stage.querySelector(".trace-preview a");
  const base=link.href;
  let lastRun,lastTime;
  function update(state){
    const second=Math.floor(state.time);
    if(lastRun===state.run&&lastTime===second)return;
    lastRun=state.run;lastTime=second;
    link.href=runLink(base,"midtown",state);
  }
  const kit=stage.querySelector("[data-kit]"),status=stage.querySelector(".trace-note span");
  kit.onclick=async()=>{
    kit.disabled=true;
    try{
      const {downloadRoutes}=await import("../components/starter.js");
      await downloadRoutes();
      status.textContent="Starter saved. Open README.txt in the ZIP to run the example.";
    }catch{status.textContent="The starter could not load. Try again or open the linked clocks example."}
    finally{kit.disabled=false}
  };
  const release=()=>trace.close();
  signal.addEventListener("abort",release,{once:true});
  if(!await trace.load(data,{time:29340,rate:30})||signal.aborted)return;
  update(trace.snapshot());
  trace.addEventListener("tracechange",e=>update(e.detail),{signal});
  return release;
}
