import {clock} from "./network.js";
import {cityLayer} from "./city.js";
import {routeMap} from "./trace.js";
import {plotTraces} from "./chart.js";
import {dataFont,heading,fitText,focus,blue,paper,segment} from "./drawing.js";

// Keep literal identifiers literal in common spreadsheet readers. The JSON
// schedule is the round-trip format and preserves the original strings.
function field(value){
  const s=String(value);
  return '"'+(/^[\s]*[=+@\-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
}

export function stopCSV(run){
  const lines=["route,run,sequence,stop_id,stop_name,arrival,departure,dwell_seconds,distance_from_start_m"];
  for(const [i,{stop,arrival,departure}] of run.calls.entries()){
    const metres=Math.abs(stop.d-run.calls[0].stop.d);
    lines.push([run.line.id,run.id,i+1,stop.id,stop.name,clock(arrival),clock(departure),
      departure-arrival,metres.toFixed(3)].map(field).join(","));
  }
  return lines.join("\r\n")+"\r\n";
}

// Render the pose and chart at publication resolution, independent of the
// viewport and device pixel ratio. Leave the live canvas and its cache alone.
export async function routeImage(net,state,kernel,{blocks=null,software=false}={}){
  const {run,time}=state,w=1800,h=1200,ratio=2;
  const make=()=>document.createElement("canvas");
  const out=make(),ground=make(),paths=make(),plot=make();
  out.width=w*ratio;out.height=h*ratio;
  const base=blocks?cityLayer(ground,blocks,{software}):null;
  const map=routeMap(paths,kernel,{base});
  const c=out.getContext("2d");
  try{
    const height=794;
    c.scale(ratio,ratio);c.textBaseline="middle";
    c.fillStyle="#06090b";c.fillRect(0,0,w,h);
    map.draw(net,state,{ratio,width:w,height});
    if(blocks&&state.mass&&state.diagram<1){
      c.globalAlpha=(1-state.diagram)**2;c.drawImage(ground,0,88,w,height);c.globalAlpha=1;
    }
    c.drawImage(paths,0,88,w,height);
    c.fillStyle="#0c1115";c.fillRect(0,0,w,88);c.fillRect(0,882,w,h-882);
    for(const y of [88,882,1140])segment(c,0,y,w,y,"#3c494e");
    c.fillStyle=paper;c.font=heading(39);
    c.fillText(fitText(c,net.name.toUpperCase(),916),38,43);
    c.textAlign="right";c.font=heading(38);c.fillText(clock(time),w-38,43);
    c.fillStyle=blue;c.font=dataFont(16);
    c.fillText(state.temporal?"VERTICAL AXIS   /   TIME":state.diagram?"DISTANCE DIAGRAM":state.spread?"SCHEMATIC SPACING":"PLAN PROJECTION",w-260,43);
    c.textAlign="left";c.font=heading(22);c.fillStyle=focus;
    c.fillText("ROUTE "+run.line.id,38,916);
    c.fillStyle=paper;c.font=dataFont(15);
    c.fillText(fitText(c,clock(run.first)+"  →  "+run.calls.at(-1).stop.name,1170),330,916);
    plotTraces(plot,net,run,time,w-76,186,ratio);
    c.drawImage(plot,38,943,w-76,186);
    c.fillStyle=blue;c.font=dataFont(14);
    c.fillText(fitText(c,net.source+(blocks&&!blocks.local?"   ·   NYC Open Data":"")+"   /   Scheduled estimates",1260),38,1171);
    c.textAlign="right";c.fillText("BLOODMAGIC   /   INTERCHANGE",w-38,1171);
    const blob=await new Promise(resolve=>out.toBlob(resolve,"image/png"));
    if(!blob)throw Error("The browser could not encode the image.");
    return blob;
  }finally{
    map.close();
    for(const canvas of [out,ground,paths,plot])canvas.width=1;
  }
}
